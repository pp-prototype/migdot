import { useEffect, useRef, useState } from 'react'
import { daysBetween, distance, perWeek, shortfall, weekHours, weeksGiven, weeksNeeded, type Day, type Design } from '../../../supabase/functions/_shared/plan.ts'
import { amountLabel, dateLabel, metricLabel, missingLabel, num, weekLabel } from './format'
import s from './studio.module.css'

const clip = (text: string, size: number) => (text.length > size ? `${text.slice(0, Math.max(1, size - 1))}…` : text)

/**
 * The goal as a staircase, drawn from the answers alone: a step is what one week adds, the cells under it are the week's hours,
 * the upright line is the due day and the top is the target. Whatever does not reach shows as a gap.
 */
export function Drawing({ d, today, small }: { d: Design; today: Day; small?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(small ? 280 : 640)
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const narrow = width < 480
  const height = small ? Math.round(width * .5) : Math.round(Math.min(440, Math.max(236, width * .6)))
  const left = small ? 6 : 12, right = width - (small ? 6 : narrow ? 58 : 84), top = small ? 10 : 40, ground = height - (small ? 14 : 66)
  const need = weeksNeeded(d), given = weeksGiven(d, today), total = distance(d), step = perWeek(d)
  const dueWeeks = given !== null && given >= 1 ? given : null

  // What really happened: one straight line to where it ended. The weeks between were never recorded, so no steps are drawn.
  const v = d.verdict
  const spent = v && d.confirmedAt ? Math.max(1, daysBetween(d.confirmedAt, v.endedAt)) / 7 : 0
  const share = !v ? 0 : v.result === 'done' ? 1
    : v.value !== undefined && d.metric?.kind === 'number' ? Math.min(1, Math.max(0, (v.value - d.metric.from) / (d.metric.to - d.metric.from))) : null

  const weeks = Math.max(dueWeeks ?? need ?? 10, spent)
  const x = (week: number) => left + ((right - left) * week) / weeks
  const y = (amount: number) => ground - (total ? (ground - top) * Math.min(1, amount / total) : 0)
  let stair = ''
  if (step && total && need) {
    stair = `M${left} ${ground}`
    for (let week = 1; week <= Math.min(dueWeeks ?? need, need); week++) stair += `V${y(week * step).toFixed(1)}H${x(week).toFixed(1)}`
  }
  const cells = dueWeeks ?? need ?? 0
  const cell = cells ? x(1) - left : 0
  const missing = shortfall(d, today)
  const reached = total ? total - missing : 0
  const size = narrow ? 13 : 14
  const actual = v?.value !== undefined ? amountLabel(d, v.value) : '실제'
  const beside = x(spent) + 10 + actual.length * size * .85 <= width
  const label = [
    d.title,
    d.metric && metricLabel(d.metric),
    need && `이 속도면 ${need}주`,
    dueWeeks && `기한까지 ${dueWeeks}주`,
    dueWeeks && missing > 0 && `${missingLabel(d, today)} 모자람`,
  ].filter(Boolean).join('. ')

  return <div ref={box} className={s.drawing}>
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`계단 도면: ${label}`} fontSize={size}>
      {!small && <g className={s.grid}>{Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${left + ((right - left) * i) / 10} ${top}V${ground}M${left} ${top + ((ground - top) * i) / 10}H${right}`} />)}</g>}
      {d.metric && <path className={s.target} d={`M${left} ${top}H${right + (small ? 0 : 12)}`} />}
      {!small && d.metric && <text x={left} y={top - 12}>{clip(d.metric.kind === 'number' ? `${d.metric.name} ${num(d.metric.to)}${d.metric.unit}` : d.metric.name, Math.floor((width - 24) / (size * .95)))}</text>}
      {stair && <><path className={s.pencil} d={stair} /><path className={s.ink} d={stair} pathLength={1} /></>}
      <path className={s.ground} d={`M${left - 6} ${ground}H${right + (small ? 0 : 12)}`} />
      {weekHours(d) > 0 && cells > 0 && <g className={s.cells}>{cell > 7
        ? Array.from({ length: cells }, (_, i) => <rect key={i} x={x(i) + 1.5} y={ground + 4} width={cell - 3} height={small ? 5 : 9} />)
        : <rect x={left + 1.5} y={ground + 4} width={x(cells) - left - 3} height={small ? 5 : 9} />}</g>}
      {!small && weekHours(d) > 0 && <text x={left} y={ground + 32}>{weekLabel(d)}</text>}
      {dueWeeks && <path className={s.due} d={`M${x(dueWeeks)} ${top - (small ? 6 : 8)}V${ground + (small ? 8 : 40)}`} />}
      {!small && dueWeeks && d.due && <text x={x(dueWeeks)} y={ground + 57} textAnchor="end">{`${dateLabel(d.due, today)}, ${dueWeeks}주`}</text>}
      {dueWeeks && stair && missing > 0 && !v && <>
        <path className={s.gap} d={`M${x(dueWeeks) + (small ? -3 : 9)} ${y(reached)}V${top}`} />
        {!small && <text className={s.strong} x={width} textAnchor="end" y={Math.max(top + 18, (y(reached) + top) / 2 - 2)}>{missingLabel(d, today)}<tspan x={width} dy={size + 4}>모자람</tspan></text>}
      </>}
      {v && share !== null && total !== null && <g className={s.real}>
        <path d={`M${left} ${ground}L${x(spent)} ${y(total * share)}`} />
        <circle cx={x(spent)} cy={y(total * share)} r={small ? 3 : 5} />
        {!small && <text x={x(spent) + (beside ? 10 : -12)} textAnchor={beside ? 'start' : 'end'} y={y(total * share) + (beside ? 5 : 30)}>{actual}</text>}
      </g>}
    </svg>
  </div>
}
