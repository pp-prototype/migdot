import { useState, type FormEvent } from 'react'
import { Fitting } from './Fitting'
import { randomId } from '../../shared/lib/uuid'
import PhotoEditor from './PhotoEditor'
import { autoRemoveBackground, exportCutout, exportImage, photoURL, readPhoto } from './photo'
import { usePhotoSource } from './photoSource'
import { basicItems } from './basics'
import { sampleCredits, sampleItems } from './samples'
import { categories, colors, defaultPlacement, slots, type Category, type Item, type Outfit, type Profile, type Placement } from './wardrobe'
import s from './wear.module.css'

export default function ItemEditor({ item, category, outfit, profile, onSave, onDelete, onClose }: {
  item?: Item
  category: Category
  outfit: Outfit
  profile: Profile
  onSave: (item: Item) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onClose: () => void
}) {
  const [draft, setDraft] = useState<Item>(item ?? {
    id: randomId(), name: '', category, color: colors[0], fit: '',
    warmth: '', min: null, max: null, photo: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [link, setLink] = useState('')
  const [original, setOriginal] = useState<{ source: ImageData; initial: ImageData }>()
  const [source, setSource] = useState<ImageData>()
  const photoSource = usePhotoSource()
  const originalPlacement = [...sampleItems, ...basicItems].find(sample => (
    sample.id === draft.id && sample.photo === draft.photo && sample.category === draft.category
  ))?.placement ?? defaultPlacement[draft.category]
  const placement = draft.placement ?? originalPlacement
  const previewOutfit = { ...outfit }
  if (item && item.category !== draft.category) delete previewOutfit[item.category]
  previewOutfit[draft.category] = draft
  const controls: { key: keyof Placement; label: string; min: number; max: number }[] = [
    { key: 'x', label: '좌우 위치', min: 25, max: 75 },
    { key: 'y', label: '상하 위치', min: 8, max: 95 },
    { key: 'width', label: '너비', min: 8, max: 95 },
    { key: 'height', label: '높이', min: 3, max: 60 },
  ]
  const credits = item && item.photo === draft.photo && sampleCredits[item.id]
  const ready = Boolean(draft.photo && draft.photoEdited)

  async function loadPhoto(source: string, sourceUrl?: string) {
    setBusy(true)
    setError('')
    try {
      const raw = await readPhoto(source)
      const photo = exportCutout(autoRemoveBackground(raw))
      if (!photo) throw new Error('빈 사진')
      setSource(raw)
      setDraft(current => ({
        ...current, photo, originalPhoto: exportImage(raw), sourceUrl, boardPhoto: undefined, photoEdited: true, placement: undefined,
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
    if (!ready) return setError('옷 사진을 선택해 주세요.')
    if (draft.min !== null && draft.max !== null && draft.min > draft.max) {
      return setError('최저 체감온도는 최고 체감온도 이하여야 합니다.')
    }
    setBusy(true)
    const saved = await onSave({ ...draft, name })
    setBusy(false)
    if (!saved) setError('저장하지 못했어요. 연결이나 저장 공간을 확인한 뒤 다시 시도해 주세요.')
  }

  return <form className={s.form} onSubmit={event => void save(event)}>
    <h2>{item ? '옷 편집' : '옷 추가'}</h2>

    {original ? <>
      <PhotoEditor original={original.source} initial={original.initial} onApply={photo => {
        setDraft(current => ({ ...current, photo, boardPhoto: undefined, photoEdited: true }))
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
    {credits && <p className={s.muted}><a href={credits.page} target="_blank" rel="noreferrer">{credits.author}의 원본 사진</a> · <a href={credits.licenseUrl} target="_blank" rel="noreferrer">{credits.license}</a> · 배경 및 여백 편집</p>}

    <label>옷 이름<input autoFocus required maxLength={60} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
    <div className={s.fields}>
      <label>카테고리<select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value as Category, fit: '', placement: undefined })}>
        {slots.map(slot => <option key={slot} value={slot}>{categories[slot].label}</option>)}
      </select></label>
      <label>핏<select value={draft.fit} disabled={!categories[draft.category].fits.length} onChange={e => setDraft({ ...draft, fit: e.target.value })}>
        <option value="">기본</option>
        {categories[draft.category].fits.map(fit => <option key={fit}>{fit}</option>)}
      </select></label>
    </div>
    <label>상태<select value={draft.status ?? 'owned'} onChange={e => setDraft({ ...draft, status: e.target.value as Item['status'] })}>
      <option value="owned">보유</option>
      <option value="planned">구매 예정</option>
    </select></label>

    <details className={s.more}>
      <summary>더 입력하기 (색상 · 온도 · 마네킹 위치)</summary>
      <div className={s.form}>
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
        {ready && !original && <div className={s.alignment}>
          <div className={s.alignmentStage}><Fitting outfit={previewOutfit} profile={profile} /></div>
          <div className={s.alignmentControls}>
            {controls.map(({ key, label, min, max }) => <label key={key}>
              <span>{label} <span className={s.alignmentValue} aria-hidden="true">{placement[key]}%</span></span>
              <input type="range" aria-label={label} min={min} max={max} step=".5" value={placement[key]}
                onChange={event => setDraft({ ...draft, placement: { ...placement, [key]: event.target.valueAsNumber } })} />
            </label>)}
            <button type="button" onClick={() => setDraft({ ...draft, placement: originalPlacement })}>기본 위치로</button>
          </div>
        </div>}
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
