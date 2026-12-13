import type { Photo } from './photos'
import styles from './galpi.module.css'

/** A row of image-search hits to pick a thumbnail from, plus "no photo". */
export default function PhotoPicker({ photos, chosen, onChoose, loading, error = '' }: { photos: Photo[]; chosen: string; onChoose: (photo: Photo | null) => void; loading: boolean; error?: string }) {
  if (error) return <p className={styles.alert} role="alert">{error}</p>
  if (loading) return <p className={styles.muted}>사진을 찾는 중…</p>
  if (!photos.length) return <p className={styles.muted}>이 장소로 찾은 사진이 없어요</p>
  return <div className={styles.picker} role="radiogroup" aria-label="썸네일 고르기">
    {photos.map((photo, index) => <button key={photo.thumb} type="button" role="radio" aria-checked={chosen === photo.thumb}
      aria-label={`사진 ${index + 1}${photo.site ? ` · ${photo.site}` : ''}`} className={styles.pickerItem} onClick={() => onChoose(photo)}>
      <img src={photo.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} />
    </button>)}
    <button type="button" role="radio" aria-checked={chosen === ''} className={`${styles.pickerItem} ${styles.pickerNone}`} onClick={() => onChoose(null)}>사진 없이</button>
  </div>
}
