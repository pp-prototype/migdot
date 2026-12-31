import { useCallback, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  accountOf, addReview, crtLines, debtTotal, envelopeMonth, envelopes, lastMonth, months, roleNames, savedIn, stageNames,
  type Envelope, type EnvelopeRow, type Program, type Report, type Review as Written,
} from '../../../supabase/functions/_shared/money.ts'
import { Crt, Typed } from './Crt'
import type { Save } from './Desk'
import { dateLabel, money, subject, won } from './format'
import { Line, Rule, Statement } from './Papers'
import c from './crt.module.css'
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

/** What was written when a month closed: why an envelope went over, then what was learned. */
function Said({ review }: { review: Written }) {
  return <>
    {envelopes.filter(e => review.reasons?.[e]).map(e => <p key={e} className={c.said}>{roleNames[e]} 넘은 이유: {review.reasons![e]}</p>)}
    {review.note && <p className={c.said}>알게 된 것: {review.note}</p>}
  </>
}

/**
 * The lines the month closes with: why each envelope that went over did, if the user wants to say, and what was learned.
 * Written once; skipping leaves empty lines, so the month is not typed out again.
 */
function Review({ p, payday, over, busy, save }: { p: Program; payday: string; over: EnvelopeRow[]; busy: boolean; save: Save }) {
  const [note, setNote] = useState('')
  const [why, setWhy] = useState<Partial<Record<Envelope, string>>>({})
  const written = (p.reviews ?? []).find(r => r.payday === payday)
  if (written) return <Said review={written} />
  const reasons = Object.fromEntries(over.flatMap(r => (why[r.envelope]?.trim() ? [[r.envelope, why[r.envelope]!.trim()]] : [])))
  const send = (text: string, given: Partial<Record<Envelope, string>>) =>
    void save(from => addReview(from, { payday, at: Date.now(), note: text, ...(Object.keys(given).length ? { reasons: given } : {}) }))
  const ready = !!note.trim() || Object.keys(reasons).length > 0
  const submit = (e: FormEvent) => { e.preventDefault(); if (ready) send(note.trim(), reasons) }
  return <form className={c.ask} onSubmit={submit}>
    {over.map(r => <label key={r.envelope}>{subject(roleNames[r.envelope])} {won(r.diff)} 넘었습니다. 이유 &gt;
      <input value={why[r.envelope] ?? ''} maxLength={60} autoComplete="off" onChange={e => setWhy({ ...why, [r.envelope]: e.target.value })} /></label>)}
    <label>이번 달 알게 된 것 &gt;<input value={note} maxLength={60} autoComplete="off" onChange={e => setNote(e.target.value)} /></label>
    <div className={c.keys}>
      <button type="submit" className={c.key} disabled={busy || !ready}>남기기</button>
      <button type="button" className={c.key} disabled={busy} onClick={() => send('', {})}>적지 않기</button>
    </div>
  </form>
}

export default function Records({ p, today, busy, save }: { p: Program; today: string; busy: boolean; save: Save }) {
  const [shown, setShown] = useState(6)
  const [typed, setTyped] = useState(false)
  const onDone = useCallback(() => setTyped(true), [])
  const fromPayday = (useLocation().state as { from?: string } | null)?.from === 'payday'
  if (!p.reports.length) return <Crt><h2>기록</h2><p>첫 보고를 하면 여기부터 이어집니다.</p></Crt>
  const month = lastMonth(p, today) ?? months(p).at(-1)!
  // A month a payday closed is typed out the first time it is read.
  const fresh = !!month.payday && !(p.reviews ?? []).some(r => r.payday === month.payday)
  const earlier = months(p).filter(m => m.payday && m.payday !== month.payday).reverse()
  const reports = [...p.reports].reverse()
  const last = reports[0]
  return <Crt>
    <Typed key={month.payday ?? 'now'} lines={crtLines(p, month, today)} animate={fresh} onDone={onDone} />
    {month.payday && (typed || !fresh) && <Review p={p} payday={month.payday} over={envelopeMonth(p, month).filter(r => r.diff > 0 && r.envelope !== 'sink')} busy={busy} save={save} />}
    {fromPayday && <Link className={c.back} to="/meta-wallet">월급날로</Link>}
    {earlier.length > 0 && <details>
      <summary>지난 결산</summary>
      {earlier.map(m => <div key={m.payday}>
        <Rule />
        {crtLines(p, m, today).map((line, i) => <p key={i} className={line.startsWith('─') ? c.rule : undefined}>{line}</p>)}
        {(p.reviews ?? []).filter(r => r.payday === m.payday).map(r => <Said key={r.payday} review={r} />)}
      </div>)}
    </details>}
    <h2>모은 돈과 빚</h2>
    <Chart p={p} role="save" name="모은 돈" now={savedIn(p, last)} pick={r => savedIn(p, r)} />
    {last.debtLeft > 0 && <Chart p={p} role="debt" name="남은 빚" now={debtTotal(p)} pick={r => r.debtLeft} />}
    {p.passes.map(pass => <Line key={pass.stage} name={`${pass.stage}단계 ${stageNames[pass.stage]}`} value={pass.skipped ? '건너뜀' : `${dateLabel(pass.day)} 승인`} />)}
    {p.withdrawals.length > 0 && <><Rule /><h3>인출 신고</h3>{[...p.withdrawals].reverse().map(w => <div key={w.id}><Line name={`${dateLabel(w.day)} ${accountOf(p, w.account).name}`} value={money(w.amount)} /><p className={s.note}>{w.reason}</p></div>)}</>}
    {reports.slice(0, shown).map(r => <div key={r.id} className={s.past}><Statement p={p} r={r} latest={false} /></div>)}
    {reports.length > shown && <button type="button" className={c.key} onClick={() => setShown(shown + 12)}>지난 명세서 더 보기</button>}
  </Crt>
}
