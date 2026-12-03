import { useState, type FormEvent } from 'react'
import { Fitting, ItemPreview } from './Fitting'
import PhotoEditor from './PhotoEditor'
import { photoURL, readPhoto } from './photo'
import { sampleCredits, sampleItems } from './samples'
import { categories, colors, defaultPlacement, slots, type Category, type Item, type Outfit, type Profile, type Placement } from './wardrobe'
import s from './wear.module.css'

export default function ItemEditor({ item, category, outfit, profile, onSave, onDelete, onClose }: {
  item?: Item
  category: Category
  outfit: Outfit
  profile: Profile
  onSave: (item: Item) => boolean
  onDelete: (id: string) => boolean
  onClose: () => void
}) {
  const [draft, setDraft] = useState<Item>(item ?? {
    id: crypto.randomUUID(), name: '', category, color: colors[0], fit: '',
    warmth: '', min: null, max: null, photo: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [link, setLink] = useState(item?.sourceUrl ?? '')
  const [original, setOriginal] = useState<ImageData>()
  const [positionOpen, setPositionOpen] = useState(false)
  const originalPlacement = sampleItems.find(sample => (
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
  const credits = item && sampleCredits[item.id]

  async function openPhoto(file?: File, useSaved = false) {
    const localUrl = file ? URL.createObjectURL(file) : ''
    setBusy(true)
    setError('')
    try {
      const url = photoURL(link)
      const image = await readPhoto(localUrl || (useSaved ? draft.photo : url))
      setOriginal(image)
    } catch {
      setError('사진을 열 수 없어요. HTTPS 이미지 직접 링크를 사용해 주세요. 사이트에서 사진 읽기를 막으면 그 링크의 사진을 내려받아 선택할 수 있어요.')
    } finally {
      if (localUrl) URL.revokeObjectURL(localUrl)
      setBusy(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const name = draft.name.trim()
    if (!name) return setError('옷 이름을 입력해 주세요.')
    if (!draft.photo || !draft.photoEdited || !draft.sourceUrl) return setError('사진의 배경을 편집한 뒤 적용해 주세요.')
    try {
      if (photoURL(link) !== draft.sourceUrl) return setError('변경한 링크의 사진을 불러와 적용해 주세요.')
    } catch {
      return setError('HTTPS 이미지 링크를 입력해 주세요.')
    }
    if (draft.min !== null && draft.max !== null && draft.min > draft.max) {
      return setError('최저 체감온도는 최고 체감온도 이하여야 합니다.')
    }
    if (!onSave({ ...draft, name })) setError('저장 공간이 부족합니다. 사진을 제거한 뒤 다시 시도해 주세요.')
  }

  return <form className={s.form} onSubmit={save}>
    <h2>{item ? '옷 편집' : '옷 추가'}</h2>
    <label>이미지 직접 링크<input type="url" value={link} disabled={busy || Boolean(original)} onChange={e => setLink(e.target.value)} placeholder="https://…/photo.jpg" /></label>
    <div className={s.actions}>
      <button type="button" disabled={busy || !!original || !link.trim()} onClick={() => void openPhoto()}>{busy ? '불러오는 중…' : '링크 사진 불러오기'}</button>
      {draft.photo && draft.sourceUrl && <button type="button" disabled={busy || !!original || link !== draft.sourceUrl} onClick={() => void openPhoto(undefined, true)}>저장한 사진 다시 편집</button>}
    </div>
    {(!original && (!draft.photoEdited || error)) && <label>링크에서 내려받은 사진 선택
      <input type="file" accept="image/*" disabled={busy || !link.trim()} onChange={e => {
        const file = e.target.files?.[0]
        if (file) void openPhoto(file)
      }} />
    </label>}
    {original ? <><PhotoEditor key={link} original={original} onApply={photo => {
      const sourceUrl = photoURL(link)
      setDraft(current => ({
        ...current, sourceUrl, photo, boardPhoto: undefined, photoEdited: true,
        placement: current.sourceUrl === sourceUrl ? current.placement : undefined,
      }))
      setOriginal(undefined)
      setError('')
    }} /><button type="button" onClick={() => setOriginal(undefined)}>배경 편집 닫기</button></> : draft.photo && <div className={s.photoField}><ItemPreview item={draft} /></div>}
    {credits && <p><a href={credits.page} target="_blank" rel="noreferrer">{credits.author}의 원본 사진</a> · <a href={credits.licenseUrl} target="_blank" rel="noreferrer">{credits.license}</a> · 배경 및 여백 편집</p>}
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
    {draft.photoEdited && !original && <>
      <button type="button" aria-expanded={positionOpen} onClick={() => setPositionOpen(!positionOpen)}>마네킹에서 위치 맞추기</button>
      {positionOpen && <div className={s.alignment}>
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
    </>}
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
    {error && <p role="alert">{error}</p>}
    {deleting && <p>옷장에서 삭제할까요? 지난 착장에는 당시의 옷 이름과 색상이 남아요.</p>}
    <div className={s.actions}>
      {item && <button type="button" onClick={() => {
        if (deleting) {
          if (!onDelete(item.id)) setError('삭제를 저장하지 못했습니다.')
        } else setDeleting(true)
      }}>{deleting ? '삭제 확인' : '삭제'}</button>}
      <button type="button" onClick={onClose}>닫기</button>
      <button className={s.primary} disabled={busy || deleting || Boolean(original)} type="submit">저장</button>
    </div>
  </form>
}
