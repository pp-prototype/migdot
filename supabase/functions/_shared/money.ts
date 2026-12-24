/*
 * Meta Wallet: the money program's rules, shared by the app (src/modules/meta-wallet/) and the push sender.
 * No imports: the Edge Function (Deno), Vite and the Playwright tests (Node) all load this file.
 * Rules: docs/development/meta-wallet/design.md, chapter 2.
 */

/** pay: salary, keeps only fixed costs. live: essentials and play money. debt: repayments. save: emergency fund and savings. */
export type Role = 'pay' | 'save' | 'live' | 'debt'
export type Balances = Record<Role, number>
/** null: nobody has set that account up yet. */
export type Planned = Record<Role, number | null>
/** `dom`: day of the month it leaves the account; short months use their last day. */
export type Fixed = { id: string; name: string; amount: number; dom: number }
export type Debt = { id: string; name: string; balance: number; rate: number; min: number; dom: number }
export type Goal = { save: number; saveMonths: number; debtMonths: number }
/** `closing` ends a week and is judged; the others only refresh the balances. */
export type Report = {
  id: string; at: number; day: string; closing: boolean; balances: Balances; planned: Planned | null
  /** Salary that came in since the report before; measured weeks only. */
  income: number
  over: number
  /** Taken from a locked account without a word. */
  missing: { role: Role; amount: number }[]
  reason: string
  debtLeft: number
}
export type Transfer = { id: string; at: number; payday: string; income: number; amounts: Balances; extraDebt: number; play: number }
export type Withdrawal = { id: string; at: number; day: string; role: Role; amount: number; reason: string; refillOn: string }
export type Stage = 0 | 1 | 2 | 3 | 4 | 5
export type Pass = { stage: Stage; day: string; at: number; skipped: boolean }
export type ChoiceKind = 'period' | 'amount' | 'living' | 'stop'
export type Program = {
  version: 1
  openedAt: string
  names: Record<Role, string>
  payday: number
  income: number
  /** 1 Monday … 7 Sunday. */
  reportDay: number
  fixed: Fixed[]
  debts: Debt[]
  /** Weekly money that must be spent, and weekly play money. play is null until the verdict. */
  essential: number
  play: number | null
  goal: Goal
  stage: Stage
  passes: Pass[]
  choice: { kind: ChoiceKind; day: string } | null
  reports: Report[]
  transfers: Transfer[]
  withdrawals: Withdrawal[]
  /** Transfers made when the last raise was turned down or taken. */
  raiseAsked: number
}

export const roles: Role[] = ['pay', 'save', 'live', 'debt']
export const lockedRoles: Role[] = ['save', 'pay', 'debt']
export const stageNames: Record<Stage, string> = { 0: '측정', 1: '고정비 떼기', 2: '놀 돈', 3: '빚 정리', 4: '비상금', 5: '저축 올리기' }
export const MONTH = 30.4
export const MEASURE_DAYS = 28
export const HIGH_RATE = 10

const DAY_MS = 86_400_000
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: string, n: number) => new Date(ms(day) + n * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((ms(to) - ms(from)) / DAY_MS)
const weekdayOf = (day: string) => ((new Date(ms(day)).getUTCDay() + 6) % 7) + 1
const total = (list: number[]) => list.reduce((sum, n) => sum + n, 0)
const down = (n: number, unit: number) => Math.floor(n / unit) * unit

/* ---- calendar ---- */

const onMonth = (year: number, month: number, dom: number) => {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return new Date(Date.UTC(year, month, Math.min(dom, last))).toISOString().slice(0, 10)
}
/** Dates of a monthly day in (from, to]. */
export function datesOf(dom: number, from: string, to: string): string[] {
  const start = new Date(ms(from))
  const found: string[] = []
  for (let i = 0; ; i++) {
    const day = onMonth(start.getUTCFullYear(), start.getUTCMonth() + i, dom)
    if (day > to) return found
    if (day > from) found.push(day)
  }
}
export const nextPayday = (p: Program, day: string) => datesOf(p.payday, day, addDays(day, 62))[0]
export const lastPayday = (p: Program, day: string) => datesOf(p.payday, addDays(day, -62), day).at(-1)!
const dueSum = (items: { dom: number; cost: number }[], from: string, to: string) => total(items.map(i => i.cost * datesOf(i.dom, from, to).length))
const fixedCosts = (p: Program) => p.fixed.map(f => ({ dom: f.dom, cost: f.amount }))
const liveDebts = (p: Program) => p.debts.filter(d => d.balance > 0)
const debtCosts = (p: Program) => liveDebts(p).map(d => ({ dom: d.dom, cost: Math.min(d.min, d.balance) }))

export const fixedTotal = (p: Program) => total(p.fixed.map(f => f.amount))
export const debtTotal = (p: Program) => total(p.debts.map(d => d.balance))
export const minTotal = (p: Program) => total(debtCosts(p).map(d => d.cost))
export const sumOf = (b: Balances) => total(roles.map(r => b[r]))

/* ---- weeks ---- */

export const lastReport = (p: Program) => p.reports.at(-1) ?? null
export const closings = (p: Program) => p.reports.filter(r => r.closing)
export const lastClosing = (p: Program) => closings(p).at(-1) ?? null
/** The day the next report is asked for: the chosen weekday, at least four days after the last one. */
export function dueDay(p: Program): string {
  const last = lastClosing(p)
  if (!last) return p.openedAt
  const from = addDays(last.day, 4)
  return addDays(from, (p.reportDay - weekdayOf(from) + 7) % 7)
}
/** Whole weeks that went by without a report. A few days late is still that week. */
export const missedWeeks = (p: Program, today: string) => (lastClosing(p) ? Math.max(0, Math.floor(daysBetween(dueDay(p), today) / 7)) : 0)
export const weekNumber = (p: Program, day: string) => Math.floor(daysBetween(p.openedAt, day) / 7) + 1

/* ---- measuring and the verdict ---- */

/** Paydays since the first report whose salary was not written down yet. */
export function salaryDue(p: Program, today: string): boolean {
  const first = p.reports[0]
  return p.stage === 0 && !!first && datesOf(p.payday, first.day, today).length > p.reports.filter(r => r.income > 0).length
}
export function measureState(p: Program, today: string) {
  const list = closings(p)
  const span = list.length ? daysBetween(list[0].day, list.at(-1)!.day) : 0
  return { reports: list.length, span, ready: p.stage === 0 && span >= MEASURE_DAYS && list.length >= 4, left: Math.max(0, MEASURE_DAYS - (list.length ? daysBetween(list[0].day, today) : 0)) }
}

export type Verdict = {
  /** What the dream asks for each month, and what is really left each month before repaying or saving. */
  need: number; surplus: number; gap: number
  living: number; essential: number; play: number
  leaked: boolean
  period: { months: number } | null
  amount: { save: number } | null
  cut: { play: number } | null
  /** Nothing is left at all: the dream waits and play money covers the deficit. */
  stop: { play: number } | null
  advice: ChoiceKind
  deadline: string
}
export const needOf = (goal: Goal, debt: number) => (goal.save ? goal.save / goal.saveMonths : 0) + (debt ? debt / goal.debtMonths : 0)

export function verdictOf(p: Program): Verdict {
  const list = closings(p)
  const first = list[0], last = list.at(-1)!
  const days = daysBetween(first.day, last.day)
  const income = total(p.reports.filter(r => r.at > first.at).map(r => r.income))
  const out = sumOf(first.balances) + income - sumOf(last.balances)
  const spent = Math.max(0, out - dueSum(fixedCosts(p), first.day, last.day) - dueSum(debtCosts(p), first.day, last.day))
  const week = spent / days * 7
  // A plan without any play money is not kept: at least a tenth of the living money stays play money.
  const play = down(Math.max(week - p.essential, week * 0.1), 1000)
  const essential = Math.round(week - play)
  const month = (weekly: number) => weekly * MONTH / 7
  const living = down(month(week), 1000)
  const surplus = down(p.income - fixedTotal(p) - month(week), 1000)
  const debt = debtTotal(p)
  const need = Math.round(needOf(p.goal, debt) / 1000) * 1000
  const gap = need - surplus
  const save = down(surplus * p.goal.saveMonths - debt, 10_000)
  const cutWeek = Math.ceil(gap * 7 / MONTH / 1000) * 1000
  const period = surplus > 0 ? { months: Math.ceil((p.goal.save + debt) / surplus) } : null
  const amount = surplus > 0 && save > 0 ? { save } : null
  const cut = cutWeek <= play ? { play: play - cutWeek } : null
  const stop = period || cut ? null : { play: Math.max(0, play - Math.ceil(-surplus * 7 / MONTH / 1000) * 1000) }
  const leaked = p.reports.some(r => r.balances.pay < dueSum(fixedCosts(p), r.day, addDays(nextPayday(p, r.day), -1)))
  return { need, surplus, gap, living, essential, play, leaked, period, amount, cut, stop, advice: period ? 'period' : cut ? 'living' : 'stop', deadline: addDays(last.day, 7) }
}

export function choose(p: Program, kind: ChoiceKind, today: string, now: number): Program {
  const v = verdictOf(p)
  const debt = debtTotal(p)
  let goal = p.goal
  let play = v.play
  if (kind === 'period' && v.period && v.gap > 0) goal = { ...goal, saveMonths: v.period.months, debtMonths: v.period.months }
  // One surplus pays for both: the debt takes the same months as the savings.
  if (kind === 'amount' && v.amount) goal = { save: Math.min(goal.save, v.amount.save), saveMonths: goal.saveMonths, debtMonths: debt ? goal.saveMonths : goal.debtMonths }
  if (kind === 'living' && v.cut && v.gap > 0) play = v.cut.play
  if (kind === 'stop' && v.stop) play = v.stop.play
  const passes: Pass[] = [{ stage: 0, day: today, at: now, skipped: false }]
  const skip = !v.leaked || !p.fixed.length
  if (skip) passes.push({ stage: 1, day: today, at: now, skipped: true })
  return { ...p, goal, essential: v.essential, play, choice: { kind, day: today }, stage: skip ? 2 : 1, passes }
}

/* ---- the plan ---- */

export const monthlyTarget = (p: Program) => Math.round(needOf(p.goal, debtTotal(p)) / 1000) * 1000
/** Play money for the week after the last closing report: what went over is taken off once. */
export const playNow = (p: Program) => Math.max(0, (p.play ?? 0) - (lastClosing(p)?.over ?? 0))
export const monthlyLiving = (p: Program) => Math.round((p.essential + (p.play ?? 0)) * MONTH / 7)
/** The small emergency fund that comes before any debt: two weeks of living. */
export const bufferGoal = (p: Program) => Math.round(((p.essential + (p.play ?? 0)) * 2) / 1000) * 1000
export const emergencyGoal = (p: Program) => Math.round((fixedTotal(p) + monthlyLiving(p)) / 1000) * 1000

const inflow = (p: Program, role: Role, since: number) => total(p.transfers.filter(t => t.at > since).map(t => t.amounts[role]))
const taken = (p: Program, role: Role, since: number) => total(p.withdrawals.filter(w => w.role === role && w.at > since).map(w => w.amount))
const reportedAway = (p: Program, role: Role, since: number) => taken(p, role, Math.max(since, p.transfers.at(-1)?.at ?? 0))

/** What each account should hold today; null before the verdict. Locked accounts are only known once a payday was set up. */
export function plannedBalances(p: Program, today: string): Planned | null {
  const last = lastClosing(p)
  if (p.play === null || !last) return null
  const days = daysBetween(last.day, today)
  const allowed = (p.essential + p.play) * days / 7 - (p.play - playNow(p)) * Math.min(1, days / 7)
  const until = addDays(nextPayday(p, today), -1)
  const seen = lastReport(p)!
  return {
    live: Math.max(0, Math.round((last.balances.live + inflow(p, 'live', last.at) - allowed) / 100) * 100),
    save: seen.balances.save + inflow(p, 'save', seen.at) - taken(p, 'save', seen.at),
    pay: p.transfers.length ? Math.max(0, dueSum(fixedCosts(p), today, until) - reportedAway(p, 'pay', 0)) : null,
    debt: p.transfers.length ? Math.max(0, dueSum(debtCosts(p), today, until) - reportedAway(p, 'debt', 0)) : null,
  }
}
/** Play money left this week, by the balances last seen. */
export function playLeft(p: Program): number {
  const last = lastClosing(p), seen = lastReport(p)
  if (!last || !seen || p.play === null) return 0
  const spent = last.balances.live + total(p.transfers.filter(t => t.at > last.at && t.at < seen.at).map(t => t.amounts.live)) - seen.balances.live
  return Math.max(0, Math.round((playNow(p) - Math.max(0, spent - p.essential * Math.min(7, daysBetween(last.day, seen.day)) / 7)) / 100) * 100)
}
export function dailyMoney(p: Program, today: string) {
  const seen = lastReport(p)
  const days = daysBetween(today, nextPayday(p, today))
  const live = seen ? seen.balances.live + inflow(p, 'live', seen.at) : 0
  return { days, amount: down(live / days, 100) }
}

/** Saving and repaying this month: what the last payday set aside, less what went over or was taken out. */
export function savingSpeed(p: Program): number {
  const t = p.transfers.at(-1)
  const since = t?.at ?? p.passes[0]?.at ?? 0
  const planned = t ? t.amounts.save + t.amounts.debt : p.income - fixedTotal(p) - monthlyLiving(p)
  const over = total(closings(p).filter(r => r.at > since).map(r => r.over + total(r.missing.map(m => m.amount))))
  return planned - over - total(p.withdrawals.filter(w => w.at > since).map(w => w.amount))
}

/* ---- reports ---- */

export type ReportInput = { id: string; at: number; day: string; balances: Balances; income: number }
export function addReport(p: Program, input: ReportInput): Program {
  const planned = plannedBalances(p, input.day)
  const closing = !p.reports.length || input.day >= dueDay(p)
  const over = closing && planned ? Math.max(0, planned.live! - input.balances.live) : 0
  const missing = planned ? lockedRoles.map(role => ({ role, amount: (planned[role] ?? 0) - input.balances[role] })).filter(m => m.amount > 0) : []
  // Coins and interest are not worth a question.
  const report: Report = { ...input, closing, planned, over: over < 1000 ? 0 : over, missing: missing.filter(m => m.amount >= 1000), reason: '', debtLeft: debtTotal(p) }
  return advance({ ...p, reports: [...p.reports, report] }, input.day, input.at)
}
/** Takes back a report made today, with the stage it earned, as long as nothing followed it. */
export function undoReport(p: Program, today: string): Program | null {
  const last = lastReport(p)
  if (!last || last.day !== today || p.reports.length < 2) return null
  if ([...p.transfers, ...p.withdrawals].some(e => e.at > last.at) || (p.passes.at(-1)?.at ?? 0) > last.at) return null
  const passes = p.passes.filter(pass => pass.at !== last.at)
  const undone = p.passes.find(pass => pass.at === last.at)
  return { ...p, reports: p.reports.slice(0, -1), passes, stage: undone ? undone.stage : p.stage }
}
export const needsReason = (r: Report) => !r.reason && (r.over > 0 || r.missing.length > 0)
export const explain = (p: Program, id: string, reason: string): Program => ({ ...p, reports: p.reports.map(r => (r.id === id ? { ...r, reason } : r)) })

/* ---- payday ---- */

/** The latest payday since the program started that has no transfers yet. */
export function pendingPayday(p: Program, today: string): string | null {
  if (!p.choice) return null
  const day = lastPayday(p, today)
  if (day < p.choice.day || p.transfers.some(t => t.payday === day)) return null
  // Choosing on payday itself: a salary already written down in the last measured report is not set aside twice.
  return day > p.choice.day || salaryDue({ ...p, stage: 0 }, day) ? day : null
}
export type Order = { payday: string; income: number; amounts: Balances; extraDebt: number; play: number; refill: number; short: number; days: number; cut: boolean; saveFor: 'buffer' | 'emergency' | 'savings' }
/** The trainer's transfers: fixed costs, living, minimum repayments, then the stage's own task. */
export function transferOrder(p: Program, payday: string, change: { income?: number; play?: number } = {}): Order {
  const income = change.income ?? p.income
  const wanted = change.play ?? p.play ?? 0
  const days = daysBetween(payday, nextPayday(p, payday))
  const min = minTotal(p)
  const since = p.transfers.at(-1)?.at ?? 0
  const back = (role: Role) => taken(p, role, since)
  const pay = fixedTotal(p) + back('pay')
  const must = pay + min + back('debt')
  const live = (play: number) => Math.round((p.essential + play) * days / 7 / 100) * 100
  let play = wanted
  // Play money gives way first when the salary does not reach.
  if (income - must < live(play)) play = Math.max(0, Math.min(play, down((income - must) * 7 / days - p.essential, 1000)))
  const rest = income - must - live(play)
  let left = Math.max(0, rest)
  const saved = lastReport(p)?.balances.save ?? 0
  const debts = Math.max(0, debtTotal(p) - min)
  const buffer = Math.max(0, bufferGoal({ ...p, play }) - saved)
  let save = Math.min(left, Math.max(buffer, back('save')))
  left -= save
  let extraDebt = 0
  if (p.stage <= 3) extraDebt = Math.min(left, debts)
  else if (p.stage === 5 && debts) {
    const forDebt = debtTotal(p) / p.goal.debtMonths, forSave = p.goal.save / p.goal.saveMonths
    extraDebt = Math.min(debts, down(left * forDebt / (forDebt + forSave || 1), 1000))
  }
  left -= extraDebt
  save += left
  return { payday, income, amounts: { pay, live: live(play), debt: min + back('debt') + extraDebt, save }, extraDebt, play, refill: total(lockedRoles.map(back)), short: Math.max(0, -rest), days, cut: play < wanted, saveFor: buffer > 0 ? 'buffer' : saved < emergencyGoal(p) ? 'emergency' : 'savings' }
}
/** Debts by the trainer's order: the highest rate first. */
export const debtOrder = (p: Program) => [...liveDebts(p)].sort((a, b) => b.rate - a.rate || a.balance - b.balance)

export function confirmTransfer(p: Program, order: Order, id: string, at: number, today: string): Program {
  // Interest is part of a payment; the rest lowers the debt. The balance can be corrected in the settings.
  let extra = order.extraDebt
  const extras = new Map<string, number>()
  for (const debt of debtOrder(p)) {
    const room = Math.max(0, debt.balance - debt.min)
    extras.set(debt.id, Math.min(extra, room))
    extra -= Math.min(extra, room)
  }
  const debts = p.debts.map(d => {
    const paid = Math.min(d.min, d.balance) + (extras.get(d.id) ?? 0)
    return d.balance > 0 ? { ...d, balance: Math.max(0, Math.round(d.balance * (1 + d.rate / 1200) - paid)) } : d
  })
  const transfer: Transfer = { id, at, payday: order.payday, income: order.income, amounts: order.amounts, extraDebt: order.extraDebt, play: order.play }
  return advance({ ...p, debts, play: order.play, transfers: [...p.transfers, transfer] }, today, at)
}

/** After three paydays in the last stage: a tenth more savings, taken from play money. */
export function raiseOffer(p: Program): number | null {
  if (p.stage !== 5 || p.play === null || p.transfers.length - p.raiseAsked < 3) return null
  const t = p.transfers.at(-1)!
  const weekly = Math.round((t.amounts.save + t.amounts.debt) * 0.1 * 7 / MONTH / 1000) * 1000
  return weekly >= 1000 && weekly <= p.play / 2 ? p.play - weekly : null
}

/* ---- withdrawals ---- */

export function withdraw(p: Program, input: { id: string; at: number; day: string; role: Role; amount: number; reason: string }): Program {
  return { ...p, withdrawals: [...p.withdrawals, { ...input, refillOn: nextPayday(p, input.day) }] }
}

/* ---- stages ---- */

const stageAt = (p: Program) => p.passes.at(-1)?.at ?? 0
/** Weeks in a row without going over, since the stage began. */
export function keptWeeks(p: Program): number {
  let n = 0
  for (const r of closings(p).filter(c => c.at > stageAt(p)).reverse()) { if (r.over) break; n++ }
  return n
}
const payKept = (r: Report) => !r.missing.some(m => m.role === 'pay')
function stagePassed(p: Program, today: string): boolean {
  const since = stageAt(p)
  if (p.stage === 1) return p.transfers.some(t => {
    const end = nextPayday(p, t.payday)
    const weeks = closings(p).filter(r => r.at > t.at && r.day < end)
    return t.at > since && today >= end && weeks.length >= 3 && weeks.every(payKept)
      && !p.withdrawals.some(w => w.role === 'pay' && w.at > t.at && w.day < end)
  })
  if (p.stage === 2) return keptWeeks(p) >= 4
  const saved = lastReport(p)?.balances.save ?? 0
  if (p.stage === 3) return saved >= bufferGoal(p) && p.transfers.filter(t => t.at > since).length >= 3 && !p.debts.some(d => d.balance > 0 && d.rate >= HIGH_RATE)
  if (p.stage === 4) return saved >= emergencyGoal(p)
  return false
}
/** Moves on when the stage is passed; a stage with nothing to do is skipped. One stage at most is earned at a time. */
function advance(p: Program, day: string, at: number): Program {
  if (p.stage === 0 || p.stage === 5 || !stagePassed(p, day)) return p
  const next: Program = { ...p, stage: (p.stage + 1) as Stage, passes: [...p.passes, { stage: p.stage, day, at, skipped: false }] }
  if (next.stage === 3 && !liveDebts(next).length) return { ...next, stage: 4, passes: [...next.passes, { stage: 3, day, at, skipped: true }] }
  return next
}

const won = new Intl.NumberFormat('ko-KR')
export const money = (n: number) => `${won.format(n)}원`
/** How far the stage has come, for the statement's last line. */
export function stageProgress(p: Program, today: string): string {
  if (p.stage === 0) { const m = measureState(p, today); return m.left ? `${m.left}일 남음` : `보고 ${m.reports}번` }
  if (p.stage === 1) {
    const t = p.transfers.at(-1)
    return t && t.at > stageAt(p) ? `${Number(nextPayday(p, t.payday).slice(5, 7))}월 ${Number(nextPayday(p, t.payday).slice(8))}일까지` : '월급날부터 셈'
  }
  if (p.stage === 2) return `4주 중 ${Math.min(4, keptWeeks(p))}주`
  const saved = lastReport(p)?.balances.save ?? 0
  if (p.stage === 3) {
    const gap = bufferGoal(p) - saved
    return gap > 0 ? `비상금 ${money(gap)} 남음` : `빚 ${money(debtTotal(p))} 남음`
  }
  return p.stage === 4 ? `${money(Math.max(0, emergencyGoal(p) - saved))} 남음` : '계속'
}

export function readProgram(workspace: unknown): Program | null {
  const program = (workspace as { program?: Program } | null)?.program
  return program?.version === 1 && Array.isArray(program.reports) && Array.isArray(program.transfers) ? program : null
}

/* ---- notices ---- */

/** After this many missed weeks the last call goes out, and then none. */
export const REPORT_CALLS = 3
export function moneyNotice(kind: 'wallet-report' | 'wallet-payday', p: Program | null, today: string): { title: string; body: string } | null {
  if (!p) return null
  if (kind === 'wallet-payday') {
    if (pendingPayday(p, today) !== today) return null
    const order = transferOrder(p, today)
    return { title: '월급날입니다. 이체하세요', body: `${p.names.live} ${money(order.amounts.live)}, ${p.names.debt} ${money(order.amounts.debt)}, ${p.names.save} ${money(order.amounts.save)}.` }
  }
  const late = lastClosing(p) ? daysBetween(dueDay(p), today) : -1
  if (late < 0 || late % 7) return null
  const weeks = late / 7
  if (weeks > REPORT_CALLS) return null
  if (weeks === REPORT_CALLS) return { title: '더는 부르지 않습니다', body: `${weeks}주 치 보고가 없습니다. 돌아오면 한 번의 보고로 이어집니다.` }
  return weeks ? { title: `${weeks}주 치 보고가 없습니다`, body: '지금 보고하세요. 카드 네 장이면 끝납니다.' } : { title: '보고하는 날입니다', body: '통장 네 개의 잔액을 찍고 긁으세요.' }
}
