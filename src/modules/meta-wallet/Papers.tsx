import type { ReactNode } from 'react'
import {
  bufferGoal, debtOrder, missedWeeks, monthlyTarget, needsReason, savingSpeed, stageNames, stageProgress, sumOf, verdictOf, weekNumber,
  type Order, type Pass, type Program, type Report, type Role, type Transfer, type Withdrawal,
} from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money, monthsLabel, signed, won } from './format'
import s from './terminal.module.css'

export type Ply = 'white' | 'yellow' | 'pink'
/** White: statements and orders. Yellow: verdicts. Pink: withdrawals. Ink is black only: going over is never printed in red. */
export function Paper({ ply = 'white', label, children }: { ply?: Ply; label: string; children: ReactNode }) {
  return <section className={s.paper} data-ply={ply} aria-label={label}>{children}</section>
}
export const Rule = () => <hr className={s.rule} />
export const Line = ({ name, value }: { name: ReactNode; value: ReactNode }) => <div className={s.line}><span>{name}</span><b>{value}</b></div>
const Row = ({ cells, loud }: { cells: [ReactNode, ReactNode, ReactNode]; loud?: boolean }) => <div className={s.row} data-loud={loud || undefined}>{cells.map((cell, i) => <span key={i}>{cell}</span>)}</div>
const Head = ({ title, left, right }: { title: string; left?: string; right?: string }) => <><h3>{title}</h3>{left && <div className={s.line}><span>{left}</span><span>{right}</span></div>}<Rule /></>

const order: Role[] = ['pay', 'save', 'live', 'debt']

/** Printed while the cards go through: one row per swipe. */
export function StatementHead({ p, day }: { p: Program; day: string }) {
  const measuring = p.play === null
  return <><Head title="주간 명세서" left={dateLabel(day)} right={`${weekNumber(p, day)}주째`} /><Row cells={['통장', '잔액', !p.reports.some(r => r.day < day) ? '' : measuring ? '지난번보다' : '계획보다']} /></>
}
export function BalanceRow({ p, role, amount, against }: { p: Program; role: Role; amount: number; against: number | null }) {
  const diff = against === null ? null : amount - against
  return <Row cells={[p.names[role], won(amount), diff === null ? '' : signed(diff)]} loud={p.play !== null && diff !== null && diff <= -1000} />
}

export function Statement({ p, r, latest }: { p: Program; r: Report; latest: boolean }) {
  const at = p.reports.indexOf(r)
  const before = p.reports[at - 1]
  const out = before ? sumOf(before.balances) + r.income - sumOf(r.balances) : 0
  // Weeks without a report are printed once, on the report that came back.
  const blank = before && r.closing ? missedWeeks({ ...p, reports: p.reports.slice(0, at) }, r.day) : 0
  const speed = savingSpeed(p), target = monthlyTarget(p)
  return <>
    <StatementHead p={r.planned ? p : { ...p, play: null }} day={r.day} />
    {order.map(role => <BalanceRow key={role} p={r.planned ? p : { ...p, play: null }} role={role} amount={r.balances[role]} against={r.planned ? r.planned[role] : before?.balances[role] ?? null} />)}
    <Rule />
    {blank > 0 && <Line name="보고 없던 주" value={`${blank}주`} />}
    {!r.planned && before && <Line name="그사이 나간 돈" value={money(Math.max(0, out))} />}
    {(r.over > 0 || r.missing.length > 0) && <div className={s.inverse}>
      {r.over > 0 && <p>놀 돈 {money(r.over)} 초과.{p.play !== null && latest && <><br />이번 주 놀 돈은 {money(Math.max(0, p.play - r.over))}입니다.</>}</p>}
      {r.missing.map(m => <p key={m.role}>{p.names[m.role]} 통장이 신고 없이 {money(m.amount)} 줄었습니다.</p>)}
    </div>}
    {r.reason && <Line name="이유" value={r.reason} />}
    {latest && p.play !== null && <>
      {(r.over > 0 || r.missing.length > 0) && <Rule />}
      <div className={s.line}><span>이번 달 저축 속도</span><span>목표 {won(target)}</span></div>
      <p className={s.figure}>{money(speed)}</p>
      <div className={s.gauge} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, target ? speed / target * 100 : 100))}%` }} /></div>
    </>}
    {latest && !needsReason(r) && <Line name={`${p.stage}단계 ${stageNames[p.stage]}`} value={stageProgress(p, r.day)} />}
  </>
}

export function VerdictPaper({ p }: { p: Program }) {
  const v = verdictOf(p)
  return <>
    <Head title="측정 판정서" />
    <Line name="꿈이 요구하는 돈" value={`월 ${won(v.need)}`} />
    <Line name="잰 여유" value={`월 ${won(v.surplus)}`} />
    <p className={s.note}>월급 {won(p.income)}에서 고정비와 생활비 {won(v.living)}을 뺀 돈입니다.</p>
    <Rule />
    <div className={s.line}><span>{v.gap > 0 ? '모자란 돈' : '남는 돈'}</span><span>매달</span></div>
    <p className={s.figure}>{money(Math.abs(v.gap))}</p>
    {v.gap > 0 && <><Rule />
      <Line name="1 기간을 늘린다" value={v.period ? monthsLabel(v.period.months) : '불가능'} />
      <Line name="2 모을 돈을 줄인다" value={v.amount ? `${won(v.amount.save / 10_000)}만 원` : '불가능'} />
      <Line name="3 놀 돈을 줄인다" value={v.cut ? `한 주 ${won(v.cut.play)}` : '불가능'} />
      {!v.cut && <p className={s.note}>놀 돈을 다 줄여도(한 주 {won(v.play)}) 모자랍니다.</p>}
      {v.stop && <div className={s.inverse}>남는 돈이 없습니다. 꿈은 미루고 나가는 돈부터 막습니다. 놀 돈은 한 주 {money(v.stop.play)}입니다.</div>}
    </>}
  </>
}

const saveFor = { buffer: '비상금', emergency: '비상금', savings: '저축' }
export function OrderPaper({ p, o }: { p: Program; o: Order }) {
  const target = o.extraDebt > 0 ? debtOrder(p)[0] : null
  return <>
    <Head title="이체 지시서" left={dateLabel(o.payday)} right={`월급 ${won(o.income)}`} />
    <Row cells={[`${p.names.pay}에 남기기`, won(o.amounts.pay), '고정비']} />
    <Row cells={[p.names.live, won(o.amounts.live), `${o.days}일 치`]} />
    <Row cells={[p.names.debt, won(o.amounts.debt), '납부']} />
    <Row cells={[p.names.save, won(o.amounts.save), o.amounts.save ? saveFor[o.saveFor] : '']} />
    <Rule />
    {target && <><Line name="바로 더 갚을 돈" value={money(o.extraDebt)} /><p className={s.note}>{target.name}부터 갚습니다. 금리가 연 {target.rate}%로 가장 높습니다.</p></>}
    {o.refill > 0 && <Line name="신고한 돈 채우기" value={money(o.refill)} />}
    {o.cut && <p className={s.note}>월급이 모자라 놀 돈을 한 주 {money(o.play)}으로 줄였습니다.</p>}
    {o.short > 0 && <p className={s.note}>그래도 {money(o.short)}이 모자랍니다. 고정비와 납부액을 먼저 채우세요.</p>}
    <Line name="한 주 놀 돈" value={money(o.play)} />
    <div className={s.inverse}>다음 월급날까지 놀 돈은 바꿀 수 없습니다.</div>
  </>
}
/** An order once it was carried out: the same slip, kept as the latest paper. */
export function DonePaper({ p, t }: { p: Program; t: Transfer }) {
  return <>
    <Head title="이체 확인서" left={dateLabel(t.payday)} right={`월급 ${won(t.income)}`} />
    {order.map(role => <Line key={role} name={role === 'pay' ? `${p.names.pay}에 남김` : p.names[role]} value={won(t.amounts[role])} />)}
    <Rule />
    <Line name="한 주 놀 돈" value={money(t.play)} />
  </>
}

export function PassPaper({ p, pass }: { p: Program; pass: Pass }) {
  const kept = p.reports.filter(r => r.closing && r.at <= pass.at).slice(-4)
  const skipped = p.passes.find(other => other.skipped && other.at === pass.at)
  const task: Record<number, string> = {
    1: `월급 통장에는 고정비만 남깁니다.`, 2: `한 주 놀 돈은 ${money(p.play ?? 0)}입니다. 4주를 지키세요.`,
    3: `비상금 ${money(bufferGoal(p))}부터 채우고, 금리가 높은 빚부터 갚습니다.`, 4: '한 달 치 생활비와 고정비를 저축 통장에 채웁니다.', 5: '이제 저축을 올립니다. 끝은 없습니다.',
  }
  return <>
    <Head title="단계 판정서" />
    {kept.map(r => <Line key={r.id} name={dateLabel(r.day)} value={pass.stage === 2 ? '지킴' : '보고함'} />)}
    <div className={s.approval}><p>{pass.stage}단계 {stageNames[pass.stage]}</p><strong>승인</strong></div>
    <div className={`${s.inverse} ${s.after}`}>
      {skipped && <p>{skipped.stage === 3 ? '빚이 없어 3단계는 건너뜁니다.' : '고정비가 새지 않아 1단계는 건너뜁니다.'}</p>}
      <p>{p.stage}단계 {stageNames[p.stage]}. {task[p.stage]}</p>
    </div>
  </>
}

export function WithdrawalPaper({ p, w }: { p: Program; w: Withdrawal }) {
  return <>
    <Head title="인출 신고서" left={dateLabel(w.day)} right="접수" />
    <Line name="통장" value={p.names[w.role]} /><Line name="금액" value={money(w.amount)} /><Line name="사유" value={w.reason} />
    <Rule />
    <div className={s.inverse}>접수했습니다. {dateLabel(w.refillOn)} 월급에서 다시 채웁니다.</div>
  </>
}
