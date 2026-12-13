import { useState, type FormEvent } from 'react'
import { randomId } from '../../shared/lib/uuid'
import { Fitting } from './Fitting'
import { useFrame, wornPhoto } from './frame'
import { fitDiff } from './fit'
import FrameEditor from './FrameEditor'
import PhotoEditor from './PhotoEditor'
import { autoRemoveBackground, dominantColor, exportCutout, exportImage, photoURL, readPhoto } from './photo'
import { usePhotoSource } from './photoSource'
import { sampleCredits } from './samples'
import { categories, colors, dateAtLocation, measureLabels, measuresOf, priorities, slots, type Category, type Item, type Measure, type Outfit, type Priority, type Profile } from './wardrobe'
import { shopLink } from './wishlist'
import s from './wear.module.css'

export default function ItemEditor({ item, category, status = 'owned', outfit, profile, referenceOf, onSave, onDelete, onClose }: {
  item?: Item
  category: Category
  /** For a new item: 'planned' adds it to the wishlist. */
  status?: Item['status']
  outfit: Outfit
  profile: Profile
  /** The category's reference item for size comparison, if one is set. */
  referenceOf: (category: Category) => Item | undefined
  /** `reference`: make this item its category's reference. */
  onSave: (item: Item, reference: boolean) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onClose: () => void
}) {
  const [draft, setDraft] = useState<Item>(item ?? {
    id: randomId(), name: '', category, color: colors[0], fit: '',
    warmth: '', min: null, max: null, photo: '', status,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [link, setLink] = useState('')
  const [original, setOriginal] = useState<{ source: ImageData; initial: ImageData }>()
  const [source, setSource] = useState<ImageData>()
  const photoSource = usePhotoSource()
  const reference = referenceOf(draft.category)
  const [asReference, setAsReference] = useState(Boolean(item && reference?.id === item.id))
  const comparison = reference && reference.id !== draft.id ? fitDiff(draft, reference) : undefined
  const wornSrc = draft.photo ? photoSource(wornPhoto(draft)) : undefined
  const frame = useFrame(draft, wornSrc)
  const setMeasure = (key: Measure, value: number) => {
    const measure = { ...draft.measure, [key]: Number.isFinite(value) && value > 0 ? value : undefined }
    setDraft({ ...draft, measure })
  }
  const previewOutfit = { ...outfit }
  if (item && item.category !== draft.category) delete previewOutfit[item.category]
  previewOutfit[draft.category] = draft
  const credits = item && item.photo === draft.photo && sampleCredits[item.id]
  const ready = Boolean(draft.photo && draft.photoEdited)

  async function loadPhoto(source: string, sourceUrl?: string) {
    setBusy(true)
    setError('')
    try {
      const raw = await readPhoto(source)
      const cut = autoRemoveBackground(raw)
      const photo = exportCutout(cut)
      if (!photo) throw new Error('빈 사진')
      setSource(raw)
      setDraft(current => ({
        ...current, photo, originalPhoto: exportImage(raw), sourceUrl, boardPhoto: undefined, photoEdited: true, frame: undefined,
        color: dominantColor(cut) ?? current.color,
      }))
      setOriginal(undefined)
      setLink('')
      return true
    } catch {
      return false
    } finally {
      setBusy(false)
    }
  }

  async function chooseFile(file: File) {
    const url = URL.createObjectURL(file)
    if (!await loadPhoto(url)) setError('이 사진을 열 수 없어요. JPG, PNG, WEBP 사진을 선택해 주세요.')
    URL.revokeObjectURL(url)
  }

  async function chooseLink() {
    let url: string
    try {
      url = photoURL(link)
    } catch {
      return setError('https://로 시작하는 이미지 주소를 입력해 주세요.')
    }
    if (!await loadPhoto(url, url)) {
      setError('이 사이트는 사진을 직접 읽지 못하게 막아 두었어요. 사진을 기기에 저장한 뒤 "사진 선택"으로 올려 주세요.')
    }
  }

  async function editBackground() {
    setBusy(true)
    setError('')
    try {
      // Start from the kept original when there is one, so a bad cut can be redone from the full photo.
      const kept = source ?? (draft.originalPhoto ? await readPhoto(photoSource(draft.originalPhoto) ?? '') : undefined)
      setOriginal(kept ? { source: kept, initial: autoRemoveBackground(kept) }
        : await readPhoto(photoSource(draft.photo) ?? '').then(image => ({ source: image, initial: image })))
    } catch {
      setError('사진을 편집용으로 열지 못했어요. 사진을 다시 선택해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) return setError('옷 이름을 입력해 주세요.')
    const wish = draft.status === 'planned'
    // A wish can be kept from just a link; it needs a photo only to be tried on.
    if (!ready && !wish) return setError('옷 사진을 선택해 주세요.')
    const link = draft.shopUrl?.trim() ? shopLink(draft.shopUrl) : ''
    if (link === undefined) return setError('상품 링크는 https://로 시작하는 주소로 입력해 주세요.')
    if ([draft.price, draft.purchasePrice].some(value => value != null && (!Number.isFinite(value) || value < 0))) {
      return setError('가격은 0원 이상으로 입력해 주세요.')
    }
    if (draft.min !== null && draft.max !== null && draft.min > draft.max) {
      return setError('최저 체감온도는 최고 체감온도 이하여야 합니다.')
    }
    setBusy(true)
    const today = dateAtLocation(new Date())
    const bought = item?.status === 'planned' && !wish && !draft.purchasedAt
    const saved = await onSave({
      ...draft, name, shopUrl: link || undefined, memo: draft.memo?.trim() || undefined,
      addedAt: draft.addedAt ?? (wish ? today : undefined),
      ...bought ? { purchasedAt: today, purchasePrice: draft.price ?? null } : {},
    }, asReference)
    setBusy(false)
    if (!saved) setError('저장하지 못했어요. 연결이나 저장 공간을 확인한 뒤 다시 시도해 주세요.')
  }

  return <form className={s.form} onSubmit={event => void save(event)}>
    <h2>{item ? '옷 편집' : '옷 추가'}</h2>

    {original ? <>
      <PhotoEditor original={original.source} initial={original.initial} onApply={photo => {
        setDraft(current => ({ ...current, photo, boardPhoto: undefined, photoEdited: true, frame: undefined }))
        setOriginal(undefined)
      }} />
      <button type="button" onClick={() => setOriginal(undefined)}>배경 편집 취소</button>
    </> : <div className={s.photoPicker}>
      {ready ? <div className={s.itemImage}><img src={photoSource(draft.boardPhoto ?? draft.photo)} alt="선택한 사진" /></div>
        : <div className={`${s.itemImage} ${s.photoEmpty}`}><span>옷 사진을 선택해 주세요</span></div>}
      <div className={s.photoActions}>
        <label className={s.upload} data-busy={busy}>
          {busy ? '불러오는 중…' : ready ? '사진 바꾸기' : '사진 선택'}
          <input className={s.visuallyHidden} type="file" accept="image/*" aria-label="사진 선택" disabled={busy} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void chooseFile(file)
          }} />
        </label>
        {ready && <button type="button" disabled={busy} onClick={() => void editBackground()}>배경 다듬기</button>}
        <details className={s.linkImport}>
          <summary>이미지 주소로 가져오기</summary>
          <div className={s.linkRow}>
            <input type="url" aria-label="이미지 주소" value={link} disabled={busy} onChange={event => setLink(event.target.value)} placeholder="https://…/photo.jpg" />
            <button type="button" disabled={busy || !link.trim()} onClick={() => void chooseLink()}>가져오기</button>
          </div>
        </details>
      </div>
    </div>}
    {ready && !original && wornSrc && frame && <details className={s.more} open={!item}>
      <summary>마네킹에 맞추기 (자동으로 맞췄어요)</summary>
      <div className={s.alignment}>
        <FrameEditor src={wornSrc} category={draft.category} frame={frame}
          onChange={next => setDraft(current => ({ ...current, frame: next }))}
          onReset={() => setDraft(current => ({ ...current, frame: undefined }))} />
        <div className={s.alignmentStage}><Fitting outfit={previewOutfit} profile={profile} /></div>
      </div>
    </details>}
    {credits && <p className={s.muted}><a href={credits.page} target="_blank" rel="noreferrer">{credits.author}의 원본 사진</a> · <a href={credits.licenseUrl} target="_blank" rel="noreferrer">{credits.license}</a> · 배경 및 여백 편집</p>}

    <label>옷 이름<input autoFocus required maxLength={60} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
    <div className={s.fields}>
      <label>카테고리<select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value as Category, fit: '', frame: undefined, measure: undefined })}>
        {slots.map(slot => <option key={slot} value={slot}>{categories[slot].label}</option>)}
      </select></label>
      <label>핏<select value={draft.fit} disabled={!categories[draft.category].fits.length} onChange={e => setDraft({ ...draft, fit: e.target.value })}>
        <option value="">기본</option>
        {categories[draft.category].fits.map(fit => <option key={fit}>{fit}</option>)}
      </select></label>
    </div>
    <label>상태<select value={draft.status ?? 'owned'} onChange={e => setDraft({ ...draft, status: e.target.value as Item['status'] })}>
      <option value="owned">보유</option>
      <option value="planned">위시리스트 (구매 예정)</option>
    </select></label>
    {draft.status === 'planned' && <fieldset className={s.wishFields}>
      <legend>위시 정보</legend>
      <label>상품 링크<input type="url" inputMode="url" placeholder="https://…" value={draft.shopUrl ?? ''}
        onChange={e => setDraft({ ...draft, shopUrl: e.target.value })} /></label>
      <div className={s.fields}>
        <label>가격(원)<input type="number" min="0" step="100" inputMode="numeric" value={draft.price ?? ''}
          onChange={e => setDraft({ ...draft, price: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
        <label>우선순위<select value={draft.priority ?? 'normal'} onChange={e => setDraft({ ...draft, priority: e.target.value as Priority })}>
          {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <label>메모<input maxLength={120} placeholder="사이즈, 색상 옵션 등" value={draft.memo ?? ''}
        onChange={e => setDraft({ ...draft, memo: e.target.value })} /></label>
      {!ready && <p className={s.muted}>사진 없이도 담을 수 있어요. 입혀 보려면 사진을 올려 주세요.</p>}
    </fieldset>}
    {draft.status !== 'planned' && draft.purchasedAt && <div className={s.fields}>
      <label>구매일<input type="date" value={draft.purchasedAt} onChange={e => setDraft({ ...draft, purchasedAt: e.target.value || undefined })} /></label>
      <label>구매 가격(원)<input type="number" min="0" step="100" inputMode="numeric" value={draft.purchasePrice ?? ''}
        onChange={e => setDraft({ ...draft, purchasePrice: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
    </div>}

    <details className={s.more}>
      <summary>더 입력하기 (사이즈 · 색상 · 온도)</summary>
      <div className={s.form}>
        {measuresOf(draft.category).length > 0 && <fieldset className={s.measures}>
          <legend>사이즈 (cm, 사이즈표 실측)</legend>
          {measuresOf(draft.category).map(key => <label key={key}>{measureLabels[key]}
            <input type="number" min="1" max="200" step=".5" inputMode="decimal"
              value={draft.measure?.[key] ?? ''} onChange={e => setMeasure(key, e.target.valueAsNumber)} /></label>)}
          {comparison && <p className={s.comparison} role="status">{reference!.name} 대비 {comparison}</p>}
          {!reference && <p className={s.muted}>잘 맞는 옷 하나를 기준으로 정하면, 다른 옷의 사이즈를 그 옷과 비교해 보여 줘요.</p>}
          <label className={s.check}><input type="checkbox" checked={asReference} onChange={e => setAsReference(e.target.checked)} />
            이 옷을 {categories[draft.category].label} 기준 옷으로 쓰기</label>
        </fieldset>}
        <div className={s.palette}>
          <label>대표 색상<input type="color" value={draft.color} onChange={e => setDraft({ ...draft, color: e.target.value })} /></label>
          {colors.map(color => <button key={color} type="button" style={{ background: color }} aria-label={color} aria-pressed={draft.color === color} onClick={() => setDraft({ ...draft, color })} />)}
        </div>
        <label>예상 온도감<select value={draft.warmth} onChange={e => setDraft({ ...draft, warmth: e.target.value })}>
          <option value="">선택 안 함</option><option>시원함</option><option>보통</option><option>따뜻함</option>
        </select></label>
        <div className={s.fields}>
          <label>최저 체감온도 °C<input type="number" value={draft.min ?? ''} onChange={e => setDraft({ ...draft, min: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
          <label>최고 체감온도 °C<input type="number" value={draft.max ?? ''} onChange={e => setDraft({ ...draft, max: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
        </div>
      </div>
    </details>

    {error && <p role="alert">{error}</p>}
    {deleting && <p>옷장에서 삭제할까요? 지난 착장에는 당시의 옷 이름과 색상이 남아요.</p>}
    <div className={s.actions}>
      {item && <button type="button" onClick={() => {
        if (deleting) {
          void onDelete(item.id).then(done => { if (!done) setError('삭제를 저장하지 못했습니다.') })
        } else setDeleting(true)
      }}>{deleting ? '삭제 확인' : '삭제'}</button>}
      <button type="button" onClick={onClose}>닫기</button>
      <button className={s.primary} disabled={busy || deleting || Boolean(original)} type="submit">저장</button>
    </div>
  </form>
}
