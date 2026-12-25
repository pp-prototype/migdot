import { useEffect, useRef, useState, type FormEvent } from 'react'
import { preparePhoto, type PreparedPhoto } from '../../shared/lib/prepare-photo'
import { randomId } from '../../shared/lib/uuid'
import { MAX_NOTE_PHOTOS, noteHasContent, RecordChanged, type LearningRecords, type NotePhoto, type NoteRecord, type TopicRecord } from './records'
import { clipboardImages, decodeImage, encodeCover, thumbnailUrl, type Crop } from './thumbnail'
import CoverPreview from './CoverPreview'
import styles from './cloud.module.css'

export type Draft =
  | { kind: 'topic'; id: string; record?: TopicRecord }
  | { kind: 'note'; id: string; topic: string; record?: NoteRecord }

/** A photo on the note being edited: stored already, or picked here and uploaded on save. */
type EditorPhoto = NotePhoto & { key: string; prepared?: PreparedPhoto }

const storedPhotos = (photos: NotePhoto[] = []): EditorPhoto[] => photos.map(photo => ({ ...photo, key: photo.path ?? 'row' }))
const pathsOf = (photos: NotePhoto[]) => photos.flatMap(photo => photo.path ?? [])

export default function RecordEditor({ records, draft, pastedImages, cancel, done }: {
  records: LearningRecords
  draft: Draft
  /** Images pasted on the board, which open the editor with them attached. */
  pastedImages?: File[]
  cancel: () => void
  done: (message: string, newTopic?: string, deleted?: boolean) => void
}) {
  const note = draft.kind === 'note'
  const [title, setTitle] = useState(draft.kind === 'note' ? draft.record?.title ?? '' : draft.record?.name ?? '')
  const [body, setBody] = useState(draft.kind === 'note' ? draft.record?.body ?? '' : draft.record?.description ?? '')
  const [tag, setTag] = useState(draft.kind === 'note' ? draft.record?.tag ?? '' : '')
  const [image, setImage] = useState<string | null | undefined>()
  const [cover, setCover] = useState<ImageBitmap | null>(null)
  const [crop, setCrop] = useState<Crop | null>(null)
  const [savedImage, setSavedImage] = useState(draft.kind === 'topic' ? draft.record?.thumbnail_jpeg : undefined)
  const visibleImage = image === undefined ? savedImage : image
  const [savedPhotos, setSavedPhotos] = useState(() => storedPhotos(draft.kind === 'note' ? draft.record?.photos : []))
  const [photos, setPhotos] = useState(savedPhotos)
  const photosChanged = photos.map(photo => photo.key).join() !== savedPhotos.map(photo => photo.key).join()
  /** Every file this editor has seen or uploaded; the ones the note ends up not using are deleted. */
  const files = useRef(new Set(pathsOf(savedPhotos)))
  const uploaded = useRef(false)
  const previews = useRef<string[]>([])
  const imageLabel = note ? '사진' : '썸네일'
  const [processingImage, setProcessingImage] = useState(false)
  const [imageError, setImageError] = useState('')
  const [version, setVersion] = useState(draft.record?.version)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState<RecordChanged | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const busy = useRef(false)
  const active = useRef(false)
  const label = note ? '포스트잇' : '주제'
  const originalTitle = draft.kind === 'note' ? draft.record?.title : draft.record?.name
  const originalBody = draft.kind === 'note' ? draft.record?.body : draft.record?.description
  const originalTag = draft.kind === 'note' ? draft.record?.tag : undefined
  const dirty = title !== (originalTitle ?? '') || body !== (originalBody ?? '')
    || tag !== (originalTag ?? '') || photosChanged || Boolean(cover) || (image !== undefined && image !== savedImage)

  function requestClose() {
    if (busy.current) return
    if ((!dirty && !processingImage) || window.confirm('저장하지 않은 변경 내용이 사라집니다. 편집을 닫을까요?')) {
      if (uploaded.current) dropUnusedPhotos()
      cancel()
    }
  }

  /** Best effort: a file left behind costs a little space, a failed cleanup must not look like a failed save. */
  function dropUnusedPhotos() {
    void records.dropPhotos(draft.id, [...files.current]).catch(() => {})
  }

  useEffect(() => {
    if (!dirty && !processingImage) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, processingImage])

  useEffect(() => {
    const node = dialog.current
    const trigger = document.activeElement
    active.current = true
    node?.showModal()
    return () => {
      active.current = false
      node?.close()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])

  useEffect(() => () => cover?.close(), [cover])

  useEffect(() => () => previews.current.forEach(url => URL.revokeObjectURL(url)), [])

  const pastedOnBoard = useRef(pastedImages)
  useEffect(() => {
    const pasted = pastedOnBoard.current
    pastedOnBoard.current = undefined
    if (pasted) void selectImages(pasted)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the images the board was given
  }, [])

  async function run(action: () => Promise<void>, onSuccess: () => void) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await action()
      if (active.current) onSuccess()
    } catch (failure) {
      if (!active.current) return
      if (failure instanceof RecordChanged) {
        setConflict(failure)
        setConfirmDelete(false)
      } else setError('요청을 완료하지 못했습니다. 입력을 유지했습니다. 연결 상태를 확인하고 다시 시도해 주세요.')
    } finally {
      busy.current = false
      if (active.current) setPending(false)
    }
  }

  async function selectImages(picked: File[]) {
    if (!picked.length) return
    if (note) return addPhotos(picked)
    setProcessingImage(true)
    setImageError('')
    try {
      const bitmap = await decodeImage(picked[0])
      if (active.current) {
        setCover(bitmap)
        setCrop(null)
      } else bitmap.close()
    } catch {
      if (active.current) setImageError('이미지를 불러올 수 없습니다. 10 MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.')
    } finally {
      if (active.current) setProcessingImage(false)
    }
  }

  async function addPhotos(picked: File[]) {
    const room = Math.max(0, MAX_NOTE_PHOTOS - photos.length)
    const problems = picked.length > room ? [`사진은 한 장에 ${MAX_NOTE_PHOTOS}장까지라 ${picked.length - room}장은 빼 두었습니다.`] : []
    setProcessingImage(true)
    setImageError('')
    for (const file of picked.slice(0, room)) {
      try {
        const prepared = await preparePhoto(file, { jpegFallback: true, longEdge: 1280, maxBytes: 300 * 1024 })
        if (!active.current) return
        const url = URL.createObjectURL(prepared.blob)
        previews.current.push(url)
        setPhotos(current => [...current, { key: randomId(), path: null, url, prepared }])
      } catch (failure) {
        problems.push(`${file.name}: ${failure instanceof Error ? failure.message : '사진을 읽지 못했습니다.'}`)
      }
    }
    if (!active.current) return
    setImageError(problems.join('\n'))
    setProcessingImage(false)
  }

  /** Uploads the new photos, keeping each path so that a retry does not send the file again. */
  async function uploadPhotos() {
    const ready: EditorPhoto[] = []
    for (const photo of photos) {
      if (!photo.prepared || photo.path) {
        ready.push(photo)
        continue
      }
      const path = await records.addPhoto(photo.prepared)
      files.current.add(path)
      uploaded.current = true
      ready.push({ ...photo, path })
      if (active.current) setPhotos(current => current.map(item => (item.key === photo.key ? { ...item, path } : item)))
    }
    return ready
  }

  /** Puts this editor's additions and removals onto the photos another device saved meanwhile. */
  function mergePhotos(latest: NotePhoto[]) {
    const stored = storedPhotos(latest)
    const removed = savedPhotos.filter(photo => !photos.some(item => item.key === photo.key)).map(photo => photo.key)
    const added = photos.filter(photo => photo.prepared && !stored.some(item => item.path !== null && item.path === photo.path))
    for (const path of pathsOf(stored)) files.current.add(path)
    setSavedPhotos(stored)
    setPhotos([...stored.filter(photo => !removed.includes(photo.key)), ...added])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (conflict || confirmDelete || processingImage) return
    if (note ? !noteHasContent({ title, body }, photos.length) : !title.trim()) {
      setError(note ? '제목, 내용, 사진 중 하나는 있어야 합니다.' : '주제 이름을 입력해 주세요.')
      return
    }
    if (photos.length > MAX_NOTE_PHOTOS) {
      setError(`사진은 포스트잇 한 장에 ${MAX_NOTE_PHOTOS}장까지입니다. ${photos.length - MAX_NOTE_PHOTOS}장을 제거해 주세요.`)
      return
    }
    let thumbnail = image
    if (cover) {
      try {
        thumbnail = encodeCover(cover, crop)
      } catch {
        setImageError('썸네일을 압축할 수 없습니다. 다른 사진을 선택해 주세요.')
        return
      }
    }
    if (draft.kind === 'note') {
      const { id, topic } = draft
      void run(async () => {
        const ready = photosChanged ? await uploadPhotos() : null
        // The photo kept inside the row has no path and no file of its own.
        const rowPhotoRemoved = savedPhotos.some(photo => photo.key === 'row') && !photos.some(photo => photo.key === 'row')
        await records.saveRecord({ id, version, topic, fields: {
          title: title.trim(), body: body.trim(), tag: tag.trim(),
          ...(ready && { photo_paths: pathsOf(ready) }),
          ...(rowPhotoRemoved && { photo_jpeg: null }),
        } })
        if (ready || uploaded.current) dropUnusedPhotos()
      }, () => done('저장했습니다.'))
      return
    }
    const fields = { name: title.trim(), description: body.trim(), ...(thumbnail !== undefined && { thumbnail_jpeg: thumbnail }) }
    void run(
      () => records.saveRecord({ id: draft.id, version, fields }),
      () => done('저장했습니다.', !draft.record ? draft.id : undefined),
    )
  }

  function deleteRecord() {
    if (draft.kind !== 'note' || !draft.record || version === undefined) return
    const record = { ...draft.record, version }
    void run(async () => {
      await records.removeNote(record)
      dropUnusedPhotos()
    }, () => done('포스트잇을 삭제했습니다.', undefined, true))
  }

  // A capture comes first: on top of the form, with a shorter text box, so 저장 stays in view.
  const photoFirst = note && Boolean(photos.length || processingImage)
  const photoField = <div className={styles.thumbnailField}>
    <label>{imageLabel} (선택{note && `, ${MAX_NOTE_PHOTOS}장까지`})
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple={note} disabled={pending || processingImage || (note && photos.length >= MAX_NOTE_PHOTOS)} onChange={event => {
        const picked = [...(event.currentTarget.files ?? [])]
        event.currentTarget.value = ''
        void selectImages(picked)
      }} />
    </label>
    <p className={styles.pasteHint}>캡처한 이미지는 이 창에서 Ctrl+V로 바로 붙일 수 있습니다.</p>
    {photos.length > 0 && <ul className={styles.photoList} aria-label="등록할 사진">
      {photos.map((photo, index) => <li key={photo.key}>
        <img src={photo.url} alt={`등록할 사진 ${index + 1} 미리보기`} />
        <button type="button" aria-label={`사진 ${index + 1} 제거`} disabled={pending || processingImage} onClick={() => {
          setPhotos(current => current.filter(item => item.key !== photo.key))
          setImageError('')
        }}>제거</button>
      </li>)}
    </ul>}
    {cover
      ? <CoverPreview image={cover} crop={crop} onCrop={setCrop} disabled={pending || processingImage} />
      : visibleImage && <img src={thumbnailUrl(visibleImage)} alt="등록할 썸네일 미리보기" />}
    {(cover || visibleImage) && <button type="button" disabled={pending || processingImage} onClick={() => {
      setCover(null)
      setImage(null)
      setImageError('')
    }}>썸네일 제거</button>}
    {processingImage && <p role="status">이미지를 준비하는 중입니다.</p>}
    {imageError && <p role="alert" className={styles.body}>{imageError}</p>}
  </div>
  const latest = conflict?.latest
  const latestImage = latest && 'name' in latest ? latest.thumbnail_jpeg : undefined
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="learning-editor-title" onCancel={event => {
    event.preventDefault()
    requestClose()
  }}>
    <h2 id="learning-editor-title">{label} {draft.record ? '수정' : '작성'}</h2>
    <form onSubmit={submit} onPaste={event => {
      const picked = clipboardImages(event.clipboardData)
      if (!picked.length || pending || processingImage) return
      event.preventDefault()
      void selectImages(picked)
    }}>
      {photoFirst && photoField}
      <label>{note ? '제목 (선택)' : '이름'}<input required={!note} maxLength={note ? 120 : 100} value={title} onChange={event => setTitle(event.target.value)} disabled={pending} /></label>
      <label>{note ? '내용 (선택)' : '설명 (선택)'}<textarea maxLength={note ? 10000 : 500} rows={photoFirst ? 3 : note ? 7 : 3} value={body} onChange={event => setBody(event.target.value)} disabled={pending} /></label>
      {note && <label>태그 (선택)<input maxLength={40} value={tag} onChange={event => setTag(event.target.value)} disabled={pending} /></label>}
      {!photoFirst && photoField}
      {error && <p role="alert">{error}</p>}
      {conflict && <div className={styles.feedback}>
        <p role="alert">{latest ? '다른 기기에서 수정한 내용이 있습니다. 현재 저장된 내용을 확인해 주세요.' : '이 기록을 다시 불러올 수 없습니다. 입력한 내용은 이 화면에서 확인할 수 있습니다.'}</p>
        {latest && <>
          <strong>{'title' in latest ? latest.title : latest.name}</strong>
          <p className={styles.body}>{'body' in latest ? latest.body : latest.description}</p>
          {'tag' in latest && latest.tag && <p>#{latest.tag}</p>}
          {latestImage && <img className={styles.thumbnail} src={thumbnailUrl(latestImage)} alt="현재 저장된 썸네일" />}
          {'photos' in latest && latest.photos.map((photo, index) => <img key={photo.path ?? 'row'} className={styles.photoPreview} src={photo.url} alt={`현재 저장된 사진 ${index + 1}`} />)}
          <button type="button" onClick={() => {
            if ('photos' in latest) mergePhotos(latest.photos)
            else setSavedImage(latestImage ?? null)
            setVersion(latest.version)
            setConflict(null)
          }}>내 입력을 유지하고 계속</button>
        </>}
      </div>}
      {confirmDelete ? <div className={styles.feedback}>
        <p>이 포스트잇을 삭제할까요?</p>
        <div className={styles.actions}>
          <button type="button" disabled={pending} onClick={() => setConfirmDelete(false)}>돌아가기</button>
          <button type="button" className={styles.danger} disabled={pending} onClick={deleteRecord}>{pending ? '삭제 중…' : '삭제 확인'}</button>
        </div>
      </div> : <div className={styles.actions}>
        {note && draft.record && <button type="button" className={styles.danger} disabled={pending || Boolean(conflict)} onClick={() => setConfirmDelete(true)}>삭제</button>}
        <button type="button" disabled={pending} onClick={requestClose}>닫기</button>
        <button type="submit" className={styles.primary} disabled={pending || processingImage || Boolean(conflict)}>{pending ? '저장 중…' : '저장'}</button>
      </div>}
    </form>
  </dialog>
}
