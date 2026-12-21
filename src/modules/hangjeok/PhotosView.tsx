import { useRef, useState } from 'react'
import { formatDay, isDay, type VoyagePhoto } from './model'
import { NOTE_LIMIT, photoRoom, photosOf, slidePhotos, updatePhoto, type PhotoPatch } from './photos'
import { useHangjeok } from './store'
import VoyageStamp from './VoyageStamp'
import styles from './hangjeok.module.css'
import p from './photos.module.css'

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic'

/** 항해 사진: upload, fix the date or note, choose what the 선교 slideshow plays, and remove. Newest first. */
export default function PhotosView() {
  const { ws, busy, photos } = useHangjeok()
  const input = useRef<HTMLInputElement>(null)
  const list = [...photosOf(ws)].reverse()
  const room = photoRoom(ws)
  const working = busy || !!photos.progress

  return <div className={styles.stack}>
    <section className={styles.section} aria-labelledby="photos-head">
      <div className={styles.sectionHead}>
        <h2 id="photos-head">항해 사진</h2>
        <span className={styles.meta}>{list.length}장 · 슬라이드 {slidePhotos(ws).length}장</span>
      </div>
      <p className={styles.muted}>노력이 만든 장면을 남겨 두세요. 사진마다 그날의 항해 일수와 기항지를 도장으로 찍어 선교에서 차례로 보여 줍니다. 체중은 찍지 않습니다.</p>
      <div className={styles.row}>
        <button type="button" className={styles.primary} disabled={working || room === 0} onClick={() => input.current?.click()}>사진 올리기</button>
        <span className={styles.meta}>{room === 0 ? '더 올릴 자리가 없습니다. 지난 사진을 정리해 주세요.' : 'JPG · PNG · WebP · 위치 정보는 지우고 촬영일만 남깁니다'}</span>
      </div>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden aria-label="항해 사진 고르기"
        onChange={event => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          void photos.add(files)
        }} />
    </section>

    {list.length
      ? <ul className={p.grid} aria-label="올린 항해 사진">{list.map(photo => <PhotoCard key={photo.id} photo={photo} />)}</ul>
      : <p className={styles.muted}>아직 올린 사진이 없습니다. 처음 맞은 옷, 오른 산, 차린 식사처럼 달라진 순간을 올려 보세요.</p>}
  </div>
}

function PhotoCard({ photo }: { photo: VoyagePhoto }) {
  const { ws, save, busy, today, photos } = useHangjeok()
  const [note, setNote] = useState(photo.note)
  const [confirming, setConfirming] = useState(false)
  const url = photos.urls[photo.path]
  const label = `${formatDay(photo.takenAt)} 사진`
  const change = (patch: PhotoPatch) => save(updatePhoto(ws, photo.id, patch))
  const saveNote = async () => {
    if (note.trim() === photo.note) return
    if (!(await change({ note }))) setNote(photo.note)
  }

  return <li className={p.card}>
    <figure className={p.frame}>
      {url ? <img src={url} alt={photo.note || label} loading="lazy" /> : <span className={styles.srOnly}>사진을 불러오는 중</span>}
      {!photo.onSlide && <span className={p.off}>슬라이드에서 뺌</span>}
      <VoyageStamp ws={ws} day={photo.takenAt} size="small" />
    </figure>
    <div className={p.cardFields}>
      <label className={styles.field}><span>촬영일</span>
        <input type="date" value={photo.takenAt} max={today} disabled={busy}
          onChange={event => { if (isDay(event.target.value) && event.target.value !== photo.takenAt) void change({ takenAt: event.target.value }) }} />
      </label>
      <label className={styles.field}><span>한 줄 메모 (선택)</span>
        <input type="text" value={note} maxLength={NOTE_LIMIT} placeholder="예: 작년 바지가 잠겼다" disabled={busy}
          onChange={event => setNote(event.target.value)} onBlur={() => void saveNote()}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={photo.onSlide} disabled={busy} onChange={event => void change({ onSlide: event.target.checked })} />
        선교 슬라이드에 띄우기
      </label>
      {confirming
        ? <div className={styles.row} role="group" aria-label={`${label} 지우기 확인`}>
          <span className={styles.meta}>사진 파일까지 지웁니다.</span>
          <button type="button" className={styles.primary} disabled={busy} onClick={() => void photos.remove(photo.id)}>지우기</button>
          <button type="button" className={styles.quiet} onClick={() => setConfirming(false)}>취소</button>
        </div>
        : <div className={styles.row}><button type="button" className={styles.quiet} disabled={busy} onClick={() => setConfirming(true)}>사진 지우기</button></div>}
    </div>
  </li>
}
