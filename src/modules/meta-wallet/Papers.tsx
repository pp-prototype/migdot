import type { ReactNode } from 'react'
import {
  accountOf, bufferGoal, cardTotal, debtOrder, guideOf, missedWeeks, playBasis, playFormula, needOf, openAccounts, debtTotal, requiredOf, roleNames, roles, savingOf, monthlyLiving, monthlyTarget, needsReason, savingSpeed, stageNames, stageProgress, sumOf, verdictOf, weekNumber,
  type Balances, type Formula, type Order, type Pass, type Program, type Report, type Transfer, type Withdrawal,
} from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money, monthsLabel, playRule, signed, won } from './format'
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

/** Closed accounts too: past statements still hold them. */
const inOrder = (p: Program, r: Report) => roles.flatMap(role => p.accounts.filter(a => a.role === role && a.id in r.balances))

/** Printed while the cards go through: one row per swipe. */
export function StatementHead({ p, day }: { p: Program; day: string }) {
  return <><Head title="주간 명세서" left={dateLabel(day)} right={`${weekNumber(p, day)}주째`} /><Row cells={['통장', '잔액', p.reports.some(r => r.day < day) ? '계획보다' : '']} /></>
}
/** `against` null: nothing to compare with. `checked` false: passed as planned, not looked at. */
export function BalanceRow({ p, id, amount, against, checked = true }: { p: Program; id: string; amount: number; against: number | null; checked?: boolean }) {
  const diff = against === null ? null : amount - against
  return <Row cells={[accountOf(p, id).name, won(amount), !checked ? '계획대로' : diff === null ? '' : signed(diff)]} loud={!!p.choice && checked && diff !== null && diff <= -1000} />
}

export function Statement({ p, r, latest }: { p: Program; r: Report; latest: boolean }) {
  const at = p.reports.indexOf(r)
  const before = p.reports[at - 1]
  const judged = !!p.choice && r.at > p.passes[0].at
  const between = p.transfers.filter(t => before && t.at > before.at && t.at < r.at)
  const out = before ? sumOf(before.balances) + between.reduce((sum, t) => sum + t.income - sumOf(t.extras), 0) - sumOf(r.balances) : 0
  // Weeks without a report are printed once, on the report that came back.
  const blank = before && r.closing ? missedWeeks({ ...p, reports: p.reports.slice(0, at) }, r.day) : 0
  const speed = savingSpeed(p), target = monthlyTarget(p)
  return <>
    <StatementHead p={p} day={r.day} />
    {inOrder(p, r).map(a => <BalanceRow key={a.id} p={judged ? p : { ...p, choice: null }} id={a.id} amount={r.balances[a.id]} against={before ? r.planned[a.id] ?? null : null} checked={r.checked.includes(a.id)} />)}
    <Rule />
    {blank > 0 && <Line name="보고 없던 주" value={`${blank}주`} />}
    {!judged && before && <Line name="그사이 나간 돈" value={money(Math.max(0, out))} />}
    {(r.over > 0 || r.missing.length > 0) && <div className={s.inverse}>
      {r.over > 0 && <p>놀 돈 {money(r.over)} 초과.{latest && <><br />이번 주 놀 돈은 {money(Math.max(0, p.play - r.over))}입니다.</>}</p>}
      {r.missing.map(m => <p key={m.account}>{accountOf(p, m.account).name} 통장이 신고 없이 {money(m.amount)} 줄었습니다.</p>)}
    </div>}
    {cardTotal(r) > 0 && <Line name="카드로 쓴 생활비" value={money(cardTotal(r))} />}
    {r.reason && <Line name="이유" value={r.reason} />}
    {latest && p.choice && <>
      {(r.over > 0 || r.missing.length > 0) && <Rule />}
      <div className={s.line}><span>이번 달 저축 속도</span><span>목표 {won(target)}</span></div>
      <p className={s.figure}>{money(speed)}</p>
      <div className={s.gauge} aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, target ? speed / target * 100 : 100))}%` }} /></div>
    </>}
    {latest && !needsReason(r) && <Line name={`${p.stage}단계 ${stageNames[p.stage]}`} value={stageProgress(p, r.day)} />}
  </>
}

/* ---- the split ---- */

const saveFor = { buffer: '작은 비상금', emergency: '비상금', savings: '저축' }
const minus = (n: number) => (n ? `−${won(n)}` : '0')
/**
 * Where play money comes from: the salary, less what is fixed and the envelopes that must be spent; play money is taken from what is left and the rest is saved.
 * Fixed money is the monthly payments only: repaying more is a choice, on its own line. `rule`: the play money line's name, saying where the amount came from.
 * `week`: the week's play money. `payday`: the amounts are one payday's, so play money is that payday's share and the week follows on its own line.
 */
function FormulaLines({ f, week, rule, payday }: { f: Formula; week: number; rule: string; payday: boolean }) {
  return <div className={s.formula}>
    <Line name="월급" value={won(f.income)} />
    <Line name="정해진 돈(고정비·회비·상환)" value={minus(f.fixed + f.dues + f.debt)} />
    <Line name="식비 · 데이트비 · 모아쓰기" value={minus(f.food + f.date + f.sink)} />
    <Line name={f.left < 0 ? '모자란 돈' : '남는 돈'} value={won(Math.abs(f.left))} />
    {f.extra > 0 && <Line name="더 갚을 돈" value={minus(f.extra)} />}
    {payday ? <><Line name={`${rule} · 이번 월급날 몫`} value={won(f.play)} /><Line name="한 주" value={won(week)} /></>
      : <Line name={rule} value={`${won(f.play)} → 한 주 ${won(week)}`} />}
    {f.refill > 0 && <Line name="신고한 돈 채우기" value={minus(f.refill)} />}
    {f.other > 0 && <Line name="내 배분의 나머지" value={minus(f.other)} />}
    <Line name="저축" value={won(f.save)} />
  </div>
}
/** Which debt the extra repayment goes to, and why. */
function FirstDebt({ p, o }: { p: Program; o: Order }) {
  const target = o.extraDebt > 0 ? debtOrder(p).find(d => o.extras[d.account]) : undefined
  return target ? <p className={s.note}>더 갚을 돈은 {target.name}부터 갚습니다. 금리가 연 {target.rate}%입니다.</p> : null
}
/** The first day's answer: how much to live on, how much to save, and why. By an average month's order, so the lines add up to the salary. */
export function GuidePaper({ p, o }: { p: Program; o: Order }) {
  const g = guideOf(p), f = playFormula(p, o)
  return <>
    <Head title="배분표" left="한 달" right={`월급 ${won(p.income)}`} />
    <FormulaLines f={f} week={o.play} rule={playRule(playBasis(p, o.play))} payday={false} />
    <FirstDebt p={p} o={o} />
    <Rule />
    {g.short > 0 && <><div className={s.line}><span>모자란 돈</span><span>매달</span></div><p className={s.figure}>{money(g.short)}</p></>}
    <div className={s.inverse}>{g.short ? '꼭 나가는 돈이 월급보다 많습니다. 고정비부터 줄이세요.' : <>한 주 놀 돈은 {money(o.play)}입니다. 4주 뒤 실제 생활에 맞춰 고칩니다.</>}</div>
  </>
}
/** The user's own amounts beside the trainer's. Differences are facts; nothing is refused. */
export function SplitPaper({ p, own, guide }: { p: Program; own: Balances; guide: Balances }) {
  const need = requiredOf(p)
  const lacking = openAccounts(p).filter(a => (own[a.id] ?? 0) < need[a.id])
  const saving = savingOf(p, own) - savingOf(p, guide)
  return <>
    <Head title="내 배분" left="한 달" right={`월급 ${won(p.income)}`} />
    <Row cells={['통장', '내 배분', '권장보다']} />
    {openAccounts(p).map(a => <Row key={a.id} cells={[a.name, won(own[a.id] ?? 0), signed((own[a.id] ?? 0) - (guide[a.id] ?? 0))]} />)}
    <Rule />
    <Line name="저축과 상환" value={saving ? `권장보다 ${signed(saving)}` : '권장과 같음'} />
    {lacking.length > 0 && <div className={s.inverse}>{lacking.map(a => <p key={a.id}>{a.name}: {a.role === 'food' || a.role === 'date' || a.role === 'sink' ? `${roleNames[a.role]} 예산` : a.role === 'debt' ? '납부액' : '고정비'}보다 {money(need[a.id] - (own[a.id] ?? 0))} 모자랍니다.</p>)}</div>}
  </>
}
export function DreamLines({ p, amounts }: { p: Program; amounts: Balances }) {
  const need = Math.round(needOf(p.goal, debtTotal(p)) / 1000) * 1000, have = savingOf(p, amounts)
  return <><Rule />
    <Line name="꿈이 요구하는 돈" value={`월 ${won(need)}`} /><Line name="이 배분의 저축과 상환" value={`월 ${won(have)}`} />
    <Line name={need > have ? '모자란 돈' : '남는 돈'} value={`월 ${won(Math.abs(need - have))}`} />
    {need > have && <p className={s.note}>지금 고치지 않습니다. 4주를 재고 판정합니다.</p>}
  </>
}

export function VerdictPaper({ p }: { p: Program }) {
  const v = verdictOf(p)
  return <>
    <Head title="측정 판정서" />
    <Line name="꿈이 요구하는 돈" value={`월 ${won(v.need)}`} />
    <Line name="잰 여유" value={`월 ${won(v.surplus)}`} />
    <p className={s.note}>월급 {won(p.income)}에서 고정비, 모임, 생활비를 뺀 돈입니다.</p>
    <Rule />
    <Line name="첫날 정한 생활비" value={`월 ${won(Math.round(monthlyLiving(p) / 1000) * 1000)}`} />
    <Line name="실제로 쓴 생활비" value={`월 ${won(v.living)}`} />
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

/** `changed`: play money was changed on this payday. */
export function OrderPaper({ p, o, changed = false }: { p: Program; o: Order; changed?: boolean }) {
  const firstSave = openAccounts(p).find(a => a.role === 'save')!.id
  const f = playFormula(p, o)
  return <>
    <Head title="이체 지시서" left={dateLabel(o.payday)} right={`월급 ${won(o.income)}`} />
    {openAccounts(p).map(a => <Row key={a.id} cells={[a.id === p.salaryAccount ? `${a.name}에 남기기` : a.name, won(o.amounts[a.id]),
      a.role === 'food' || a.role === 'date' || a.role === 'sink' ? `${o.days}일 치` : !o.amounts[a.id] ? '' : a.id === firstSave ? saveFor[o.saveFor] : roleNames[a.role]]} />)}
    <Rule />
    <FormulaLines f={f} week={o.play} rule={o.cut ? '놀 돈' : playRule(playBasis({ ...p, split: o.split }, o.play, changed))} payday />
    <FirstDebt p={p} o={o} />
    <Rule />
    {o.split.mode === 'own' && <p className={s.note}>내 배분대로입니다.{o.income !== p.income && ' 달라진 월급은 저축에서 먼저 맞췄습니다.'}</p>}
    {o.refill > f.refill && <p className={s.note}>저축 가운데 {money(o.refill - f.refill)}은 신고한 돈을 다시 채우는 몫입니다.</p>}
    {o.cut && <p className={s.note}>월급이 모자라 놀 돈을 한 주 {money(o.play)}으로 줄였습니다.</p>}
    {o.short > 0 && <p className={s.note}>그래도 {money(o.short)}이 모자랍니다. 고정비와 납부액을 먼저 채우세요.</p>}
    <div className={s.inverse}>다음 월급날까지 놀 돈은 바꿀 수 없습니다.</div>
  </>
}
/** An order once it was carried out: the same slip, kept as the latest paper. */
export function DonePaper({ p, t }: { p: Program; t: Transfer }) {
  return <>
    <Head title="이체 확인서" left={dateLabel(t.payday)} right={`월급 ${won(t.income)}`} />
    {roles.flatMap(role => p.accounts.filter(a => a.role === role && a.id in t.amounts)).map(a => <Line key={a.id} name={a.id === p.salaryAccount ? `${a.name}에 남김` : a.name} value={won(t.amounts[a.id])} />)}
    <Rule />
    <Line name="한 주 놀 돈" value={money(t.play)} />
  </>
}

export function PassPaper({ p, pass }: { p: Program; pass: Pass }) {
  const kept = p.reports.filter(r => r.closing && r.at <= pass.at).slice(-4)
  const skipped = p.passes.find(other => other.skipped && other.at === pass.at)
  const task: Record<number, string> = {
    1: '고정비 통장에서는 고정비만 나갑니다.', 2: `한 주 놀 돈은 ${money(p.play)}입니다. 4주를 지키세요.`,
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
    <Line name="통장" value={accountOf(p, w.account).name} /><Line name="금액" value={money(w.amount)} /><Line name="사유" value={w.reason} />
    <Rule />
    <div className={s.inverse}>접수했습니다. {dateLabel(w.refillOn)} 월급에서 다시 채웁니다.</div>
  </>
}
