import { useState } from 'react'
import { accountOf, debtTotal, savedIn, stageNames, type Program, type Report } from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money } from './format'
import { Line, Paper, Rule, Statement } from './Papers'
import s from './terminal.module.css'

const W = 560, H = 110
/** One line over every report, on its own scale, with a mark where a stage was passed. */
function Chart({ p, role, name, now, pick }: { p: Program; role: 'save' | 'debt'; name: string; now: number; pick: (r: Report) => number }) {
  const from = Date.parse(p.reports[0].day), span = Date.parse(p.reports.at(-1)!.day) - from
  const x = (day: string) => (span ? Math.max(0, Math.min(1, (Date.parse(day) - from) / span)) * W : 0)
  const top = Math.max(1, ...p.reports.map(pick))
  const points = p.reports.map(r => `${x(r.day)},${H - pick(r) / top * (H - 8)}`).join(' ')
  const side = (at: number) => (at > W - 40 ? 'end' : at < 40 ? 'start' : 'middle')
  return <>
    <div className={s.legend} data-role={role}>{name} <b>{money(now)}</b></div>
    {span > 0 && <svg className={s.chart} data-role={role} viewBox={`0 0 ${W} ${H + 26}`} role="img" aria-label={`${name} 흐름, 지금 ${money(now)}`}>
      <path className={s.axis} d={`M0 ${H}H${W}`} />
      {p.passes.filter(pass => !pass.skipped).map(pass => <g key={pass.stage}><path className={s.mark} d={`M${x(pass.day)} 0V${H}`} /><text x={x(pass.day)} y={H + 21} textAnchor={side(x(pass.day))}>{pass.stage}단계</text></g>)}
      <polyline points={points} />
    </svg>}
  </>
}

export default function Records({ p }: { p: Program }) {
  const [shown, setShown] = useState(6)
  if (!p.reports.length) return <div className={s.sheet}><Paper label="기록"><h2>기록</h2><Rule /><p>첫 보고를 하면 여기부터 이어집니다.</p></Paper></div>
  const reports = [...p.reports].reverse()
  const last = reports[0]
  return <div className={s.sheet}><Paper label="기록">
    <h2>기록</h2><Rule />
    <Chart p={p} role="save" name="모은 돈" now={savedIn(p, last)} pick={r => savedIn(p, r)} />
    {last.debtLeft > 0 && <Chart p={p} role="debt" name="남은 빚" now={debtTotal(p)} pick={r => r.debtLeft} />}
    {p.passes.map(pass => <Line key={pass.stage} name={`${pass.stage}단계 ${stageNames[pass.stage]}`} value={pass.skipped ? '건너뜀' : `${dateLabel(pass.day)} 승인`} />)}
    {p.withdrawals.length > 0 && <><Rule /><h3>인출 신고</h3>{[...p.withdrawals].reverse().map(w => <div key={w.id}><Line name={`${dateLabel(w.day)} ${accountOf(p, w.account).name}`} value={money(w.amount)} /><p className={s.note}>{w.reason}</p></div>)}</>}
    {reports.slice(0, shown).map(r => <div key={r.id} className={s.past}><Statement p={p} r={r} latest={false} /></div>)}
    {reports.length > shown && <button type="button" className={s.plain} onClick={() => setShown(shown + 12)}>지난 명세서 더 보기</button>}
  </Paper></div>
}
