import { useState } from 'react'
import { Icon } from '../../shared/Icon'
import { shiftDay } from './data'
import { clock, dayLabel, mondayOf, ruling, spell, tally, weekOf, type Duty, type Week } from './shift'
import { Ruling } from './Seal'
import s from './duty.module.css'

const short = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`

/** The weekly attendance verdict. */
export default function Records({ duty }: { duty: Duty }) {
  const current = mondayOf(duty.today)
  const weeks = Array.from({ length: 8 }, (_, i) => weekOf(duty, shiftDay(current, (i - 7) * 7)))
  const [monday, setMonday] = useState(current)
  const week = weeks.find(w => w.monday === monday)!
  const verdict = ruling(week)
  const sunday = shiftDay(monday, 6)
  const days = duty.shifts.filter(x => x.day >= monday && x.day <= sunday).reverse()
  const blocks = duty.blocks.filter(b => b.day >= monday && b.day <= sunday).reverse()
  const cancelled = duty.charges.filter(c => c.day >= monday && c.day <= sunday && c.status === 'cancelled')
  return <section className={`${s.sheet} ${s.weekly}`} aria-label="주간 근태 판결">
    <header className={s.head}><h2>주간 판결</h2>
      <div className={s.weekNav}><button type="button" aria-label="이전 주" disabled={monday <= weeks[0].monday} onClick={() => setMonday(shiftDay(monday, -7))}><Icon name="chevronLeft" /></button><p>{short(monday)} ~ {short(sunday)}</p><button type="button" aria-label="다음 주" disabled={monday >= current} onClick={() => setMonday(shiftDay(monday, 7))}><Icon name="chevronRight" /></button></div>
    </header>
    <div className={s.ruled}>{week.days && monday !== current ? <Ruling label={verdict.head} /> : <p className={s.pending}>{week.days ? '심리 중' : verdict.head}</p>}<div>{verdict.lines.map(line => <p key={line}>{line}</p>)}</div></div>
    <dl className={s.facts}>
      <div><dt>출근과 퇴근</dt><dd>{week.kept}<small> / {week.days}일</small></dd></div>
      <div><dt>마감 집행</dt><dd>{week.sealed}<small> / {week.total}건</small></dd></div>
      <div><dt>유예 안 복귀</dt><dd>{week.within}<small> / {week.parks}번</small></dd></div>
      <div><dt>시작 선고</dt><dd>{week.sittings}<small>번</small></dd></div>
    </dl>
    <Return weeks={weeks} />
    <h3 className={s.section}>날마다</h3>
    {days.length ? <ul className={s.days}>{days.map(x => { const t = tally(duty.charges.filter(c => c.day === x.day)); return <li key={x.day}><strong>{dayLabel(x.day)}</strong><span>{clock(x.clock_in)} ~ {x.late ? '퇴근 누락' : x.clock_out ? clock(x.clock_out) : '근무 중'}</span><span>집행 {t.sealed} / {t.total}</span></li> })}</ul> : <p className={s.none}>출근 기록이 없다.</p>}
    {cancelled.length > 0 && <><h3 className={s.section}>사유 있는 취소</h3><ul className={s.days}>{cancelled.map(c => <li key={c.id}><strong>{c.title}</strong><span>{c.cancel_reason}</span></li>)}</ul></>}
    {blocks.length > 0 && <><h3 className={s.section}>막힌 자리</h3><ul className={s.days}>{blocks.map(b => <li key={b.id}><strong>{b.state}</strong><span>{b.remedy}</span><span>{b.parked_minutes === null ? '바로 복귀' : b.left_open ? '복귀 없이 퇴근' : b.returned_at ? `유예 ${b.parked_minutes}분, 복귀 ${Math.round((Date.parse(b.returned_at) - Date.parse(b.created_at)) / 60000)}분` : '유예 중'}</span></li>)}</ul></>}
  </section>
}

/** Average minutes until coming back, week by week. One series, so no legend; the table below carries every value. */
function Return({ weeks }: { weeks: Week[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const points = weeks.map((week, i) => ({ week, i })).filter(p => p.week.actual !== null)
  if (points.length < 2) return <><h3 className={s.section}>돌아오는 데 걸린 시간</h3><p className={s.none}>유예에서 돌아온 기록이 두 주 쌓이면 선이 그어진다.</p></>
  const W = 640, H = 170, left = 58, right = 92, top = 16, bottom = 28
  const max = Math.max(30, Math.ceil(Math.max(...points.map(p => p.week.actual!)) / 30) * 30)
  const x = (i: number) => left + (i / (weeks.length - 1)) * (W - left - right)
  const y = (v: number) => top + (1 - v / max) * (H - top - bottom)
  const first = points[0], last = points.at(-1)!
  const shown = hover === null ? null : points.find(p => p.i === hover) ?? null
  return <>
    <h3 className={s.section}>돌아오는 데 걸린 시간 <span>주 평균 {spell(first.week.actual!)} → {spell(last.week.actual!)}</span></h3>
    <div className={s.chart}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`복귀 시간 주 평균, ${spell(first.week.actual!)}에서 ${spell(last.week.actual!)}`} onPointerLeave={() => setHover(null)}>
        {[0, max / 2, max].map(v => <g key={v}><line x1={left} x2={W - right} y1={y(v)} y2={y(v)} className={s.gridline} /><text x={left - 8} y={y(v) + 4} textAnchor="end">{v}분</text></g>)}
        {weeks.map((week, i) => i % 2 === 1 && <text key={week.monday} x={x(i)} y={H - 6} textAnchor="middle">{short(week.monday)}</text>)}
        <polyline className={s.line} points={points.map(p => `${x(p.i)},${y(p.week.actual!)}`).join(' ')} />
        {shown && <line className={s.cross} x1={x(shown.i)} x2={x(shown.i)} y1={top} y2={H - bottom} />}
        {points.map(p => <circle key={p.i} className={s.dot} cx={x(p.i)} cy={y(p.week.actual!)} r={4.5} />)}
        <text className={s.lastLabel} x={x(last.i) + 11} y={y(last.week.actual!) + 5}>{spell(last.week.actual!)}</text>
        {weeks.map((week, i) => <rect key={week.monday} x={x(i) - 34} y={0} width={68} height={H} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />)}
      </svg>
      {shown && <p className={s.tip} style={{ left: `${x(shown.i) / W * 100}%` }}>{short(shown.week.monday)} 주: 복귀 {spell(shown.week.actual!)}, 약속 {spell(shown.week.promised!)}</p>}
    </div>
    <details className={s.table}><summary>표로 보기</summary><table><thead><tr><th>주</th><th>약속한 유예</th><th>실제 복귀</th><th>횟수</th></tr></thead><tbody>{points.map(p => <tr key={p.i}><td>{short(p.week.monday)}</td><td>{spell(p.week.promised!)}</td><td>{spell(p.week.actual!)}</td><td>{p.week.parks}번</td></tr>)}</tbody></table></details>
  </>
}
