import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { daysBetween, formatDay, addDays, kg, type Day, type PortCriteria, type Workspace } from './model'
import { averageLine, dailyValues } from './trend'
import styles from './hangjeok.module.css'

const PAD = { left: 48, right: 14, top: 14, bottom: 28 }
/* One accent per chart: brass marks the tracked line. The teal (the illustration's wake) is water, not a series. */
const wake = '#a8741f'
const sea = '#0b6773'
const fixColor = '#8a97ab'
const grid = '#0f1b2d'
const axisInk = '#687389'

type Props = {
  ws: Workspace
  from: Day
  to: Day
  height?: number
  /** False hides every number (axis, tooltip) when the user turned weight display off. */
  showValues: boolean
  showPoints: boolean
  band?: PortCriteria | null
  label: string
}

/**
 * 항적도: measured days are dots (실측), the 7-day average is a solid line (추측항법),
 * the current port's range is a shaded band (the user's own plan, not a prediction or a medical range).
 */
export default function WakeChart({ ws, from, to, height = 260, showValues, showPoints, band, label }: Props) {
  const [hover, setHover] = useState<Day | null>(null)
  const depth = useId()
  // The drawing follows the box's real width so labels stay 11px on a phone and on a desktop.
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(720)
  const values = dailyValues(ws.measurements)
  const fixes = [...values].filter(([day]) => day >= from && day <= to)
  const line = averageLine(values, from, to)
  const avgs = line.flatMap(p => (p.avg === null ? [] : [p.avg]))
  const data = [...fixes.map(([, v]) => v), ...avgs]
  const drawn = data.length > 0
  useEffect(() => {
    const node = box.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))))
    observer.observe(node)
    return () => observer.disconnect()
  }, [drawn])
  if (!data.length) return <p className={`${styles.sheet} ${styles.muted}`}>이 기간에는 측정이 없습니다. 측정 기록에서 체중을 적으면 항적이 그려집니다.</p>

  let lo = Math.min(...data)
  let hi = Math.max(...data)
  const bandLo = band?.avgMin ?? null
  const bandHi = band?.avgMax ?? null
  const hasBand = bandLo !== null || bandHi !== null
  // The band joins the scale only when it is near the data; a far target would flatten the wake into a line.
  const bandNear = hasBand && (bandHi ?? bandLo!) >= lo - 3 && (bandLo ?? bandHi!) <= hi + 3
  if (bandNear) { if (bandLo !== null) lo = Math.min(lo, bandLo); if (bandHi !== null) hi = Math.max(hi, bandHi) }
  const step = hi - lo > 8 ? 2 : hi - lo > 3 ? 1 : 0.5
  lo = Math.floor((lo - 0.3) / step) * step
  hi = Math.ceil((hi + 0.3) / step) * step
  const span = Math.max(1, daysBetween(from, to))
  const x = (day: Day) => PAD.left + (daysBetween(from, day) / span) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (height - PAD.top - PAD.bottom)
  const ticks: number[] = []
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10)
  // About one date label per 130px so labels never run into each other on a phone.
  const dateTicks = (W < 480 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map(f => addDays(from, Math.round(f * span)))

  // The wake breaks where there is not enough data; each unbroken run gets its own line and water beneath it.
  const runs: { day: Day; avg: number }[][] = []
  for (const p of line) {
    if (p.avg === null) { if (runs.at(-1)?.length) runs.push([]); continue }
    if (!runs.length) runs.push([])
    runs.at(-1)!.push({ day: p.day, avg: p.avg })
  }
  const floor = height - PAD.bottom
  const lines = runs.filter(r => r.length).map(r => r.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.avg).toFixed(1)}`).join(''))
  const waters = runs.filter(r => r.length > 1).map(r => `${r.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.avg).toFixed(1)}`).join('')}L${x(r.at(-1)!.day).toFixed(1)} ${floor}L${x(r[0].day).toFixed(1)} ${floor}Z`)

  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    const index = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * span)
    setHover(addDays(from, Math.min(span, Math.max(0, index))))
  }
  const hoverFix = hover ? values.get(hover) : undefined
  const hoverAvg = hover ? line.find(p => p.day === hover)?.avg ?? null : null

  return <div className={`${styles.section} ${styles.chartCard}`}>
    <ul className={styles.legend}>
      {showPoints && <li><svg viewBox="0 0 24 12" aria-hidden="true"><circle cx="12" cy="6" r="4" fill={fixColor} /></svg>실측 (하루 대표값)</li>}
      <li><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M1 6h22" stroke={wake} strokeWidth="2.5" strokeLinecap="round" /></svg>추측항법 (7일 평균, 측정 3일 이상)</li>
      {bandNear && <li><svg viewBox="0 0 24 12" aria-hidden="true"><rect x="1" y="2" width="22" height="8" fill={sea} fillOpacity=".1" stroke={sea} strokeOpacity=".6" strokeDasharray="3 2" /></svg>기항지 범위 (내가 정한 계획)</li>}
    </ul>
    <div className={styles.chart} ref={box}>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
        <defs><linearGradient id={depth} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sea} stopOpacity=".16" /><stop offset="1" stopColor={sea} stopOpacity="0" /></linearGradient></defs>
        {ticks.map(t => <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={grid} strokeOpacity=".06" />
          {showValues && <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={axisInk} fontFamily="ui-monospace, monospace">{t.toFixed(step < 1 ? 1 : 0)}</text>}
        </g>)}
        {dateTicks.map((d, i) => <text key={d} x={x(d)} y={height - 8} textAnchor={i === 0 ? 'start' : i === dateTicks.length - 1 ? 'end' : 'middle'} fontSize="11" fill={axisInk}>{formatDay(d)}</text>)}
        {bandNear && <rect x={PAD.left} width={W - PAD.left - PAD.right} y={y(bandHi ?? hi)} height={Math.max(2, y(bandLo ?? lo) - y(bandHi ?? hi))} fill={sea} fillOpacity=".08" />}
        {bandNear && bandHi !== null && <line x1={PAD.left} x2={W - PAD.right} y1={y(bandHi)} y2={y(bandHi)} stroke={sea} strokeOpacity=".55" strokeDasharray="4 4" />}
        {bandNear && bandLo !== null && <line x1={PAD.left} x2={W - PAD.right} y1={y(bandLo)} y2={y(bandLo)} stroke={sea} strokeOpacity=".55" strokeDasharray="4 4" />}
        {hover && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={height - PAD.bottom} stroke={grid} strokeOpacity=".25" />}
        {waters.map(d => <path key={d} d={d} fill={`url(#${depth})`} />)}
        {lines.map(d => <path key={d} d={d} fill="none" stroke={wake} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
        {showPoints && fixes.map(([day, v]) => <circle key={day} cx={x(day)} cy={y(v)} r={day === hover ? 5.5 : 4} fill={fixColor} stroke="#ffffff" strokeWidth="2" />)}
        <rect x={PAD.left} y={PAD.top} width={W - PAD.left - PAD.right} height={height - PAD.top - PAD.bottom} fill="transparent"
          onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover && <div className={styles.tooltip} style={{ left: `${(x(hover) / W) * 100}%`, top: `${((hoverFix !== undefined ? y(hoverFix) : hoverAvg !== null ? y(hoverAvg) : PAD.top + 20) / height) * 100}%` }}>
        <div>{formatDay(hover)}</div>
        <div>실측 <b>{hoverFix === undefined ? '측정 없음' : showValues ? kg(hoverFix) : '측정함'}</b></div>
        <div>7일 평균 <b>{hoverAvg === null ? '판단 유보' : showValues ? kg(hoverAvg) : '—'}</b></div>
      </div>}
    </div>
    {hasBand && !bandNear && <p className={styles.meta}>기항지 범위는 지금 항적과 멀어 그래프에 그리지 않았습니다.</p>}
  </div>
}
