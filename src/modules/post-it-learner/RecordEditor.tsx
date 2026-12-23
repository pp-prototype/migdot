import { useEffect, useRef, useState, type FormEvent } from 'react'
import { noteHasContent, RecordChanged, type LearningRecords, type NoteRecord, type TopicRecord } from './records'
import { clipboardImage, decodeImage, encodeCover, preparePhoto, thumbnailUrl, type Crop } from './thumbnail'
import CoverPreview from './CoverPreview'
import styles from './cloud.module.css'

export type Draft =
  | { kind: 'topic'; id: string; record?: TopicRecord }
  | { kind: 'note'; id: string; topic: string; record?: NoteRecord }

export default function RecordEditor({ records, draft, pastedImage, cancel, done }: {
  records: LearningRecords
  draft: Draft
  /** An image pasted on the board, which opens the editor with it attached. */
  pastedImage?: File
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
  const [savedImage, setSavedImage] = useState(draft.kind === 'topic' ? draft.record?.thumbnail_jpeg : draft.record?.photo_jpeg)
  const visibleImage = image === undefined ? savedImage : image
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
    || tag !== (originalTag ?? '') || Boolean(cover) || (image !== undefined && image !== savedImage)

  function requestClose() {
    if (busy.current) return
    if ((!dirty && !processingImage) || window.confirm('저장하지 않은 변경 내용이 사라집니다. 편집을 닫을까요?')) cancel()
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

  const pastedOnBoard = useRef(pastedImage)
  useEffect(() => {
    const file = pastedOnBoard.current
    pastedOnBoard.current = undefined
    if (file) void selectImage(file)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the image the board was given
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

  async function selectImage(file: File) {
    setProcessingImage(true)
    setImageError('')
    try {
      if (note) {
        const jpeg = await preparePhoto(file)
        if (active.current) setImage(jpeg)
      } else {
        const bitmap = await decodeImage(file)
        if (active.current) {
          setCover(bitmap)
          setCrop(null)
        } else bitmap.close()
      }
    } catch {
      if (active.current) setImageError('이미지를 불러올 수 없습니다. 10 MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.')
    } finally {
      if (active.current) setProcessingImage(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (conflict || confirmDelete || processingImage) return
    if (note ? !noteHasContent({ title, body, photo_jpeg: image === undefined ? savedImage : image }) : !title.trim()) {
      setError(note ? '제목, 내용, 사진 중 하나는 있어야 합니다.' : '주제 이름을 입력해 주세요.')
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
    const fields = note
      ? { title: title.trim(), body: body.trim(), tag: tag.trim(), ...(image !== undefined && { photo_jpeg: image }) }
      : { name: title.trim(), description: body.trim(), ...(thumbnail !== undefined && { thumbnail_jpeg: thumbnail }) }
    const topic = draft.kind === 'note' ? draft.topic : undefined
    void run(
      () => records.saveRecord({ id: draft.id, version, topic, fields }),
      () => done('저장했습니다.', !note && !draft.record ? draft.id : undefined),
    )
  }

  function deleteRecord() {
    if (draft.kind !== 'note' || !draft.record || version === undefined) return
    const record = { ...draft.record, version }
    void run(() => records.removeNote(record), () => done('포스트잇을 삭제했습니다.', undefined, true))
  }

  // A capture comes first: on top of the form, with a shorter text box, so 저장 stays in view.
  const photoFirst = note && Boolean(visibleImage || cover || processingImage)
  const photoField = <div className={styles.thumbnailField}>
    <label>{imageLabel} (선택)
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending || processingImage} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void selectImage(file)
      }} />
    </label>
    <p className={styles.pasteHint}>캡처한 이미지는 이 창에서 Ctrl+V로 바로 붙일 수 있습니다.</p>
    {cover
      ? <CoverPreview image={cover} crop={crop} onCrop={setCrop} disabled={pending || processingImage} />
      : visibleImage && <img src={thumbnailUrl(visibleImage)} className={note ? styles.photoPreview : undefined} alt={`등록할 ${imageLabel} 미리보기`} />}
    {(cover || visibleImage) && <button type="button" disabled={pending || processingImage} onClick={() => {
      setCover(null)
      setImage(null)
      setImageError('')
    }}>{imageLabel} 제거</button>}
    {processingImage && <p role="status">이미지를 준비하는 중입니다.</p>}
    {imageError && <p role="alert">{imageError}</p>}
  </div>
  const latest = conflict?.latest
  const latestImage = latest && ('name' in latest ? latest.thumbnail_jpeg : latest.photo_jpeg)
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="learning-editor-title" onCancel={event => {
    event.preventDefault()
    requestClose()
  }}>
    <h2 id="learning-editor-title">{label} {draft.record ? '수정' : '작성'}</h2>
    <form onSubmit={submit} onPaste={event => {
      const file = clipboardImage(event.clipboardData)
      if (!file || pending || processingImage) return
      event.preventDefault()
      void selectImage(file)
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
          {latestImage && <img className={note ? styles.photoPreview : styles.thumbnail} src={thumbnailUrl(latestImage)} alt={`현재 저장된 ${imageLabel}`} />}
          <button type="button" onClick={() => {
            setSavedImage(latestImage ?? null)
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
