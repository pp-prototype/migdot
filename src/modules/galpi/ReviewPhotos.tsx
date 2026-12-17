import { useRef, useState } from 'react'
import { Icon } from '../../shared/Icon'
import { LIMITS, type ReviewPhoto } from './model'
import { preparePhoto } from '../../shared/lib/prepare-photo'
import { useGalpi } from './store'
import { usePhotoUrls } from './usePhotoUrls'
import styles from './galpi.module.css'

/** Photos on one review. The author can add (up to ten) and remove them; everyone else just sees them. */
export default function ReviewPhotos({ reviewId, label, editable }: { reviewId: string; label: string; editable: boolean }) {
  const { backend, current, data, reload } = useGalpi()
  const photos = data.reviewPhotos.filter(photo => photo.reviewId === reviewId).sort((a, b) => a.position - b.position)
  const urls = usePhotoUrls(backend, photos.map(photo => photo.path))
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [viewing, setViewing] = useState<ReviewPhoto | null>(null)
  const room = LIMITS.reviewPhotos - photos.length

  async function upload(files: File[]) {
    setMessage('')
    const picked = files.slice(0, room)
    try {
      for (const [index, file] of picked.entries()) {
        setBusy(`${index + 1}/${picked.length}장 올리는 중…`)
        await backend.addReviewPhoto(current.id, reviewId, await preparePhoto(file), photos.length + index)
      }
      if (files.length > picked.length) setMessage(`사진은 10장까지라 ${files.length - picked.length}장은 빼고 올렸어요`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '사진을 올리지 못했어요')
    } finally {
      setBusy('')
      await reload()
    }
  }
  async function remove(photo: ReviewPhoto) {
    setBusy('지우는 중…')
    setMessage('')
    try {
      await backend.deleteReviewPhoto(photo)
      setViewing(null)
      await reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '사진을 지우지 못했어요')
    } finally {
      setBusy('')
    }
  }

  if (!photos.length && !editable) return null
  return <div className={styles.reviewPhotos}>
    {photos.length > 0 && <ul className={styles.photoGrid} aria-label={`${label} 사진`}>
      {photos.map((photo, index) => <li key={photo.id}>
        <button type="button" className={styles.photoCell} aria-label={`${label} 사진 ${index + 1} 크게 보기`} onClick={() => setViewing(photo)}>
          {urls[photo.path] ? <img src={urls[photo.path]} alt="" loading="lazy" /> : <span className={styles.photoLoading} />}
        </button>
      </li>)}
    </ul>}
    {editable && <div className={styles.reviewActions}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple hidden aria-label={`${label} 사진 고르기`}
        onChange={event => { const files = [...(event.target.files ?? [])]; event.target.value = ''; if (files.length) void upload(files) }} />
      <button type="button" className={styles.linkButton} disabled={Boolean(busy) || room <= 0} onClick={() => input.current?.click()}>
        <Icon name="plus" />{room <= 0 ? '사진 10장을 다 올렸어요' : `사진 올리기 (${photos.length}/10)`}</button>
      {busy && <span className={styles.status} role="status">{busy}</span>}
    </div>}
    {message && <p className={styles.alert} role="alert">{message}</p>}
    {viewing && <div className={styles.viewer} role="dialog" aria-modal="true" aria-label={`${label} 사진`} onClick={() => setViewing(null)}
      onKeyDown={event => { if (event.key === 'Escape') setViewing(null) }}>
      <figure onClick={event => event.stopPropagation()}>
        {urls[viewing.path] && <img src={urls[viewing.path]} alt="" width={viewing.width} height={viewing.height} />}
        <figcaption>
          <button type="button" className={styles.secondary} autoFocus onClick={() => setViewing(null)}><Icon name="close" />닫기</button>
          {editable && viewing.createdBy === backend.userId && <button type="button" className={styles.danger} disabled={Boolean(busy)} onClick={() => void remove(viewing)}><Icon name="trash" />이 사진 지우기</button>}
        </figcaption>
      </figure>
    </div>}
  </div>
}
