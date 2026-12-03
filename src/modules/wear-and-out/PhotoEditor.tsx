import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { exportCutout, removeBackground } from './photo'
import s from './wear.module.css'

export default function PhotoEditor({ original, onApply }: {
  original: ImageData
  onApply: (cutout: string) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [tolerance, setTolerance] = useState(26)
  const [radius, setRadius] = useState(16)
  const [restore, setRestore] = useState(false)
  const [error, setError] = useState('')
  const point = useRef<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    ref.current?.getContext('2d')?.putImageData(original, 0, 0)
  }, [original])

  function paint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    const x = (event.clientX - rect.left) * canvas.width / rect.width
    const y = (event.clientY - rect.top) * canvas.height / rect.height
    const previous = point.current ?? { x, y }
    const ctx = canvas.getContext('2d')!
    const left = Math.max(0, Math.floor(Math.min(x, previous.x) - radius))
    const top = Math.max(0, Math.floor(Math.min(y, previous.y) - radius))
    const right = Math.min(canvas.width, Math.ceil(Math.max(x, previous.x) + radius))
    const bottom = Math.min(canvas.height, Math.ceil(Math.max(y, previous.y) + radius))
    if (left >= right || top >= bottom) return
    const patch = ctx.getImageData(left, top, right - left, bottom - top)
    const stroke = new Path2D()
    stroke.moveTo(previous.x, previous.y)
    stroke.lineTo(x + .01, y)
    ctx.lineWidth = radius * 2
    ctx.lineCap = 'round'
    for (let row = 0; row < patch.height; row++) {
      for (let col = 0; col < patch.width; col++) {
        const px = left + col
        const py = top + row
        if (!ctx.isPointInStroke(stroke, px, py)) continue
        const offset = (row * patch.width + col) * 4
        const source = (py * original.width + px) * 4
        if (restore) patch.data.set(original.data.subarray(source, source + 4), offset)
        else patch.data[offset + 3] = 0
      }
    }
    ctx.putImageData(patch, left, top)
    point.current = { x, y }
  }

  return <fieldset className={s.photoEditor}>
    <legend>배경 편집</legend>
    <p>단색 배경은 가장자리부터 제거할 수 있어요. 남은 배경이나 아우터의 안감을 브러시로 지워 주세요.</p>
    <canvas ref={ref} width={original.width} height={original.height} aria-label="배경 편집 미리보기"
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        paint(event)
      }}
      onPointerMove={event => { if (point.current) paint(event) }}
      onLostPointerCapture={() => { point.current = null }} />
    <label>배경색 허용 범위 <input type="range" min="4" max="100" value={tolerance} onChange={e => setTolerance(e.target.valueAsNumber)} /></label>
    <div className={s.actions}>
      <button type="button" onClick={() => ref.current?.getContext('2d')?.putImageData(removeBackground(original, tolerance), 0, 0)}>배경 자동 제거</button>
      <button type="button" onClick={() => ref.current?.getContext('2d')?.putImageData(original, 0, 0)}>원본으로</button>
    </div>
    <label>브러시 크기 <input type="range" min="3" max="65" value={radius} onChange={e => setRadius(e.target.valueAsNumber)} /></label>
    <div className={s.actions}>
      <button type="button" aria-pressed={!restore} onClick={() => setRestore(false)}>지우개</button>
      <button type="button" aria-pressed={restore} onClick={() => setRestore(true)}>복원 브러시</button>
      <button type="button" onClick={() => {
        const canvas = ref.current!
        const cutout = exportCutout(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height))
        if (cutout) onApply(cutout)
        else setError('사진이 모두 지워졌어요. 원본을 복원하거나 브러시로 옷을 되살려 주세요.')
      }}>편집 사진 적용</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </fieldset>
}
