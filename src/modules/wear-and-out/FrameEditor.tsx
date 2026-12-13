import { useRef, type PointerEvent } from 'react'
import { guides } from './figure'
import type { Category, Frame } from './wardrobe'
import s from './wear.module.css'

/**
 * The category's guide frame with the photo on it. The photo starts where `autoFrame` put it;
 * dragging moves it and the size slider scales it, so the marks meet the shoulders, waist or sole.
 */
export default function FrameEditor({ src, category, frame, onChange, onReset }: {
  src: string
  category: Category
  frame: Frame
  onChange: (frame: Frame) => void
  onReset: () => void
}) {
  const guide = guides[category]
  const drag = useRef<{ x: number; y: number; frame: Frame } | null>(null)
  const tall = frame.scale * frame.aspect / guide.aspect
  const height = 100 * guide.aspect

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    const rect = event.currentTarget.getBoundingClientRect()
    const start = drag.current
    onChange({ ...start.frame, x: start.frame.x + (event.clientX - start.x) / rect.width, y: start.frame.y + (event.clientY - start.y) / rect.height })
  }

  return <div className={s.frameEditor}>
    <div className={s.frameStage} style={{ aspectRatio: `1 / ${guide.aspect}` }} role="group" aria-label="가이드 맞추기"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, y: event.clientY, frame }
      }}
      onPointerMove={move}
      onLostPointerCapture={() => { drag.current = null }}>
      <img src={src} alt="가이드에 맞춘 사진" draggable={false} style={{
        left: `${(frame.x - frame.scale / 2) * 100}%`, top: `${(frame.y - tall / 2) * 100}%`, width: `${frame.scale * 100}%`,
      }} />
      <svg viewBox={`0 0 100 ${height}`} aria-hidden="true">
        {guide.lines.map(y => <line key={y} x1="0" x2="100" y1={y * height} y2={y * height} />)}
        {guide.marks.map(([x, y]) => <circle key={`${x}-${y}`} cx={x * 100} cy={y * height} r="2.2" />)}
      </svg>
    </div>
    <p className={s.muted}>{guide.hint} 사진을 끌어서 옮길 수 있어요.</p>
    <label>크기<input type="range" min=".2" max="2.5" step=".01" value={frame.scale}
      onChange={event => {
        // Scale about the photo's centre, which stays where it is.
        onChange({ ...frame, scale: event.target.valueAsNumber })
      }} /></label>
    <button type="button" onClick={onReset}>자동으로 맞추기</button>
  </div>
}
