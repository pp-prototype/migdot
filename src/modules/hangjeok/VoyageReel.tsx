import { useEffect, useState, type FocusEvent } from 'react'
import { Link } from 'react-router-dom'
import type { VoyagePhoto, Workspace } from './model'
import { slidePhotos } from './photos'
import { useHangjeok } from './store'
import VoyageStamp from './VoyageStamp'
import p from './photos.module.css'

const SLIDE_MS = 7000

/**
 * The voyage in photos, oldest first, on a loop at the top of 선교. Each photo drifts slowly and gets its stamp pressed on.
 * Hovering or focusing it holds the current photo; the pause button stops it until played again.
 */
export default function VoyageReel() {
  const { ws, photos } = useHangjeok()
  const slides = slidePhotos(ws)
  const count = slides.length
  const [view, setView] = useState({ index: 0, from: -1, turn: 0 })
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const index = count ? view.index % count : 0
  const playing = count > 1 && !paused && !held

  // Each turn mounts a fresh slide, so it fades in and drifts from the start even when the same photo comes round again.
  const step = (by: number) => setView(v => ({ index: (v.index % count + by + count) % count, from: v.index % count, turn: v.turn + 1 }))
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setView(v => ({ index: (v.index % count + 1) % count, from: v.index % count, turn: v.turn + 1 })), SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [playing, view, count])

  if (!count) return <section className={p.empty} aria-label="항해 사진">
    <strong>{ws.photos?.length ? '슬라이드에 띄운 사진이 없습니다' : '아직 항해 사진이 없습니다'}</strong>
    <p>노력이 만든 장면을 사진으로 남기면 그날의 항해 일수와 기항지를 도장으로 찍어 여기서 보여 줍니다.</p>
    <Link to="/hangjeok/photos">{ws.photos?.length ? '항해 사진에서 고르기' : '첫 사진 올리기'}</Link>
  </section>

  const current = slides[index]
  const leaving = view.from >= 0 && view.from < count ? slides[view.from] : undefined
  const release = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false)
  }

  return <section className={p.reel} aria-roledescription="carousel" aria-label="항해 사진"
    onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={release}>
    <div className={p.viewport} aria-live={playing ? 'off' : 'polite'}>
      {leaving && <Slide key={view.turn - 1} ws={ws} photo={leaving} url={photos.urls[leaving.path]} drift={view.from} hidden />}
      <Slide key={view.turn} ws={ws} photo={current} url={photos.urls[current.path]} drift={index} label={`${count}장 중 ${index + 1}번째`} />
    </div>
    <div className={p.controls}>
      {count > 1 && <>
        <button type="button" aria-label="이전 사진" onClick={() => step(-1)}><Chevron flip /></button>
        <button type="button" aria-label={paused ? '슬라이드 재생' : '슬라이드 멈춤'} aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? <PlayGlyph /> : <PauseGlyph />}</button>
        <button type="button" aria-label="다음 사진" onClick={() => step(1)}><Chevron /></button>
      </>}
      <span className={p.counter} aria-hidden="true">{index + 1} / {count}</span>
      <Link to="/hangjeok/photos">사진 관리</Link>
    </div>
  </section>

}

function Slide({ ws, photo, url, drift, hidden, label }: { ws: Workspace; photo: VoyagePhoto; url?: string; drift: number; hidden?: boolean; label?: string }) {
  return <figure className={p.slide} data-drift={drift % 4} aria-hidden={hidden || undefined} aria-roledescription={hidden ? undefined : 'slide'} aria-label={label}>
    {url && <img src={url} alt={photo.note || '항해 사진'} />}
    <figcaption className={p.caption}>
      <VoyageStamp ws={ws} day={photo.takenAt} />
      {photo.note && <p className={p.note}>{photo.note}</p>}
    </figcaption>
  </figure>
}

const glyph = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const Chevron = ({ flip }: { flip?: boolean }) => <svg {...glyph}><path d={flip ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
const PauseGlyph = () => <svg {...glyph}><path d="M9 5v14M15 5v14" /></svg>
const PlayGlyph = () => <svg {...glyph}><path d="M8 5l11 7-11 7z" /></svg>
