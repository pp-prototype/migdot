/*
 * Meta Wallet: the money program's rules, shared by the app (src/modules/meta-wallet/) and the push sender.
 * No imports: the Edge Function (Deno), Vite and the Playwright tests (Node) all load this file.
 * Rules: docs/development/meta-wallet/design.md, chapter 2.
 */

/**
 * fixed: bills and dues. The envelopes: food, date, play money, sink (saved up to be spent). save: emergency fund and savings. debt: repayments.
 */
export type Role = 'fixed' | 'food' | 'date' | 'play' | 'sink' | 'save' | 'debt'
export type Envelope = 'food' | 'date' | 'play' | 'sink'
export const envelopes: Envelope[] = ['food', 'date', 'play', 'sink']
/** One bank account, one job. There is one 'food' account, at most one of each other envelope, and as many of the others as needed. A closed one keeps its past. */
export type Account = { id: string; name: string; role: Role; closed?: boolean }
/** By account id. */
export type Balances = Record<string, number>
/** null: nothing is known about that account yet. */
export type Planned = Record<string, number | null>
/** `dom`: day of the month it leaves; short months use their last day. `dues`: a club's dues, neither debt nor savings; they leave the salary account. */
export type Bill = { id: string; name: string; amount: number; dom: number; account: string; dues?: true }
/** A credit card, paid from `account` on `dom`. */
export type Card = { id: string; name: string; account: string; dom: number }
/** Money moved between accounts in a week. `from` null: it was not moved (interest, a refund). */
export type Move = { from: string | null; to: string; amount: number }
export type Debt = { id: string; name: string; balance: number; rate: number; min: number; dom: number; account: string }
export type Goal = { save: number; saveMonths: number; debtMonths: number }
/** 'own': the user's own amounts per account are the plan, used as they are. */
export type Split = { mode: 'guide' | 'own'; amounts: Balances }
/** `closing` ends a week and is judged; the others only refresh the balances. */
export type Report = {
  id: string; at: number; day: string; closing: boolean; balances: Balances; planned: Planned
  /** Accounts really looked at; the others were passed "as planned". */
  checked: string[]
  full: boolean
  over: number
  /** Taken from a locked account without a word. */
  missing: { account: string; amount: number }[]
  reason: string
  debtLeft: number
  /** Envelope money paid by credit card that week. Kept as a fact; the card bill is judged when it leaves an account. */
  card?: Partial<Record<Envelope, number>>
  spent?: Partial<Record<Envelope, number>>
  moves?: Move[]
  cardBills?: { card: string; amount: number }[]
}
/** `extras`: repaid on top at once, by account. `playSet`: that payday changed the weekly play money. */
export type Transfer = { id: string; at: number; payday: string; income: number; amounts: Balances; extras: Balances; play: number; playSet?: true }
export type Withdrawal = { id: string; at: number; day: string; account: string; amount: number; reason: string; refillOn: string }
export type Stage = 0 | 1 | 2 | 3 | 4 | 5
export type Pass = { stage: Stage; day: string; at: number; skipped: boolean }
/** 'keep': the user's own split stays after the verdict. */
export type ChoiceKind = 'period' | 'amount' | 'living' | 'stop' | 'keep'
export type Program = {
  version: 3
  openedAt: string
  accounts: Account[]
  /** Where the salary arrives. */
  salaryAccount: string
  payday: number
  income: number
  /** 1 Monday … 7 Sunday. */
  reportDay: number
  bills: Bill[]
  debts: Debt[]
  /** Monthly budgets of the envelopes that must be spent, and weekly play money. */
  budgets: { food: number; date: number; sink: number }
  play: number
  cards: Card[]
  split: Split
  goal: Goal
  stage: Stage
  passes: Pass[]
  /** Made after measuring; until then nothing is judged. */
  choice: { kind: ChoiceKind; day: string } | null
  reports: Report[]
  transfers: Transfer[]
  withdrawals: Withdrawal[]
  /** Transfers made when the last raise was turned down or taken. */
  raiseAsked: number
  /** One line written after reading a month's summary, by the payday that closed it. */
  reviews?: Review[]
  /** One-time questions already put: an unset date or sink budget, a missing play account. Skipping counts as an answer. */
  asked?: Partial<Record<Asked, true>>
}
export type Asked = 'date' | 'sink' | 'play'
export type Review = {
  payday: string; at: number; note: string
  /** Why an envelope went over its budget that month, in the user's words. */
  reasons?: Partial<Record<Envelope, string>>
}

export const roles: Role[] = ['food', 'date', 'play', 'sink', 'fixed', 'debt', 'save']
export const roleNames: Record<Role, string> = { fixed: '고정비', food: '식비', date: '데이트비', play: '놀 돈', sink: '모아쓰기', save: '저축', debt: '상환' }
export const stageNames: Record<Stage, string> = { 0: '측정', 1: '고정비 떼기', 2: '놀 돈', 3: '빚 정리', 4: '비상금', 5: '저축 올리기' }
export const MONTH = 30.4
export const MEASURE_DAYS = 28
export const HIGH_RATE = 10
/** The guide's first play money: a tenth of the salary, to be corrected by measuring. */
export const PLAY_SHARE = 0.1
/** The weekly amount kept for a monthly one. Not rounded, so turning it back into a month gives the same thousands. */
export const weeklyOf = (monthly: number) => Math.round(monthly * 7 / MONTH)
/** The weekly money that must be spent: food and dates. */
export const essentialWeek = (p: Pick<Program, 'budgets'>) => weeklyOf(p.budgets.food + p.budgets.date)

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

/* ---- accounts ---- */

export const openAccounts = (p: Pick<Program, 'accounts'>) => roles.flatMap(role => p.accounts.filter(a => a.role === role && !a.closed))
export const accountsOf = (p: Pick<Program, 'accounts'>, role: Role) => p.accounts.filter(a => a.role === role && !a.closed)
export const accountOf = (p: Pick<Program, 'accounts'>, id: string) => p.accounts.find(a => a.id === id)!
/** The open account of an envelope; there is at most one, and always one for food. */
export const envelopeId = (p: Pick<Program, 'accounts'>, e: Envelope) => accountsOf(p, e)[0]?.id ?? null
const foodId = (p: Pick<Program, 'accounts'>) => envelopeId(p, 'food')!
export const playId = (p: Pick<Program, 'accounts'>) => envelopeId(p, 'play')
/**
 * The accounts play money is judged on. With a play account, that account alone.
 * Without one (as after moving from version 2), food and dates together with the essentials taken off, so moving money between them is not going over.
 */
export const spendIds = (p: Pick<Program, 'accounts'>) => {
  const play = playId(p), date = envelopeId(p, 'date')
  return play ? [play] : date ? [foodId(p), date] : [foodId(p)]
}
/** Where living money is spent from, for the day's money. */
const livingIds = (p: Program) => openAccounts(p).filter(a => a.role === 'food' || a.role === 'date' || a.role === 'play').map(a => a.id)
const isSpend = (role: Role) => (envelopes as Role[]).includes(role)
const roleOf = (p: Pick<Program, 'accounts'>, id: string) => p.accounts.find(a => a.id === id)?.role
export const billsOf = (p: Pick<Program, 'bills'>, kind: 'fixed' | 'dues') => p.bills.filter(b => (kind === 'dues') === !!b.dues)

const liveDebts = (p: Pick<Program, 'debts'>) => p.debts.filter(d => d.balance > 0)
const minOf = (d: Debt) => Math.min(d.min, d.balance)
const costs = (p: Program, account?: string) => [
  ...p.bills.filter(b => !account || b.account === account).map(b => ({ dom: b.dom, cost: b.amount })),
  ...liveDebts(p).filter(d => !account || d.account === account).map(d => ({ dom: d.dom, cost: minOf(d) })),
]
const billTotal = (p: Pick<Program, 'bills'>, kind: 'fixed' | 'dues') => total(billsOf(p, kind).map(b => b.amount))
export const fixedTotal = (p: Pick<Program, 'bills'>) => billTotal(p, 'fixed')
export const duesTotal = (p: Pick<Program, 'bills'>) => billTotal(p, 'dues')
export const debtTotal = (p: Pick<Program, 'debts'>) => total(p.debts.map(d => d.balance))
export const sumOf = (b: Balances) => total(Object.values(b))
/** Everything paid by card in one report. */
export const cardTotal = (r: Report) => total(envelopes.map(e => r.card?.[e] ?? 0))
/** Everything in the savings accounts, by one report. */
export const savedIn = (p: Program, r: Report | null) => (r ? total(p.accounts.filter(a => a.role === 'save').map(a => r.balances[a.id] ?? 0)) : 0)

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

export function measureState(p: Program, today: string) {
  const list = closings(p)
  const span = list.length ? daysBetween(list[0].day, list.at(-1)!.day) : 0
  return { reports: list.length, span, ready: p.stage === 0 && span >= MEASURE_DAYS && list.length >= 4 && list.at(-1)!.full && !pendingPayday(p, today), left: Math.max(0, MEASURE_DAYS - (list.length ? daysBetween(list[0].day, today) : 0)) }
}
/** Salary that is inside the last measured balances but not the first. A payday nobody confirmed still counts once it has passed. */
function measuredIncome(p: Program, first: Report, last: Report) {
  return total(datesOf(p.payday, first.day, last.day).map(day => {
    const t = p.transfers.find(item => item.payday === day)
    if (t) return t.at > first.at && t.at < last.at ? t.income : 0
    return day < last.day ? p.income : 0
  }))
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
  const out = sumOf(first.balances) + measuredIncome(p, first, last) - sumOf(last.balances)
  const extra = total(p.transfers.filter(t => t.at > first.at && t.at < last.at).map(t => sumOf(t.extras)))
  const spent = Math.max(0, out - dueSum(costs(p), first.day, last.day) - extra)
  const week = spent / days * 7
  // A plan without any play money is not kept: at least a tenth of the living money stays play money.
  const play = down(Math.max(week - essentialWeek(p), week * 0.1), 1000)
  const essential = Math.round(week - play)
  const month = (weekly: number) => weekly * MONTH / 7
  const living = down(month(week), 1000)
  const surplus = down(p.income - fixedTotal(p) - duesTotal(p) - month(week), 1000)
  const debt = debtTotal(p)
  const need = Math.round(needOf(p.goal, debt) / 1000) * 1000
  const gap = need - surplus
  const save = down(surplus * p.goal.saveMonths - debt, 10_000)
  const cutWeek = Math.ceil(gap * 7 / MONTH / 1000) * 1000
  const period = surplus > 0 ? { months: Math.ceil((p.goal.save + debt) / surplus) } : null
  const amount = surplus > 0 && save > 0 ? { save } : null
  const cut = cutWeek <= play ? { play: play - cutWeek } : null
  const stop = period || cut ? null : { play: Math.max(0, play - Math.ceil(-surplus * 7 / MONTH / 1000) * 1000) }
  const leaked = p.reports.some(r => accountsOf(p, 'fixed').some(a => r.checked.includes(a.id) && r.balances[a.id] < dueSum(costs(p, a.id), r.day, addDays(nextPayday(p, r.day), -1))))
  return { need, surplus, gap, living, essential, play, leaked, period, amount, cut, stop, advice: p.split.mode === 'own' ? 'keep' : period ? 'period' : cut ? 'living' : 'stop', deadline: addDays(last.day, 7) }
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
  if (kind === 'keep') play = p.play
  const passes: Pass[] = [{ stage: 0, day: today, at: now, skipped: false }]
  const skip = !v.leaked || !billsOf(p, 'fixed').length
  if (skip) passes.push({ stage: 1, day: today, at: now, skipped: true })
  // The verdict sets play money only; the budgets stay the user's.
  return { ...p, goal, play, split: kind === 'keep' ? p.split : { ...p.split, mode: 'guide' }, choice: { kind, day: today }, stage: skip ? 2 : 1, passes }
}

/* ---- the plan ---- */

export const monthlyTarget = (p: Program) => Math.round(needOf(p.goal, debtTotal(p)) / 1000) * 1000
/** Play money for the week after the last closing report: what went over is taken off once. */
export const playNow = (p: Program) => Math.max(0, p.play - (lastClosing(p)?.over ?? 0))
export const monthlyLiving = (p: Program) => Math.round((essentialWeek(p) + p.play) * MONTH / 7)
/** The small emergency fund that comes before any debt: two weeks of living. */
export const bufferGoal = (p: Program) => Math.round(((essentialWeek(p) + p.play) * 2) / 1000) * 1000
export const emergencyGoal = (p: Program) => Math.round((fixedTotal(p) + duesTotal(p) + monthlyLiving(p)) / 1000) * 1000

const inflow = (p: Program, id: string, since: number) => total(p.transfers.filter(t => t.at > since).map(t => (t.amounts[id] ?? 0) - (t.extras[id] ?? 0)))
const taken = (p: Program, id: string, since: number) => total(p.withdrawals.filter(w => w.account === id && w.at > since).map(w => w.amount))

type CardBills = { card: string; amount: number }[]
/** Card bills that left this account: a bill paid from a locked account is not a withdrawal nobody can explain. */
const billedFrom = (p: Program, id: string, bills: CardBills) => total(bills.filter(b => p.cards.find(c => c.id === b.card)?.account === id).map(b => b.amount))
/** Money moved into this account less what was moved out of it. */
const movedBy = (id: string, moves: Move[]) => total(moves.map(m => (m.to === id ? m.amount : 0) - (m.from === id ? m.amount : 0)))
/**
 * What a locked account holds if nothing unplanned happened since it was last seen.
 * `bills`, `moves`: the card bills paid from it and the money moved in or out of it in the report being made.
 */
export function expected(p: Program, id: string, today: string, bills: CardBills = [], moves: Move[] = []): number | null {
  const seen = lastReport(p)
  if (!seen || !(id in seen.balances)) return null
  return Math.max(0, seen.balances[id] + inflow(p, id, seen.at) - taken(p, id, seen.at) - dueSum(costs(p, id), seen.day, today) - billedFrom(p, id, bills) + movedBy(id, moves))
}
/** Cards whose payment day passed since the last report and whose bill has not been written down yet; `guess` is what the card spent, when there is only one card. */
export function cardBillsDue(p: Program, today: string): { card: Card; guess: number }[] {
  const seen = lastReport(p)
  if (!seen) return []
  return p.cards.flatMap(card => {
    const day = datesOf(card.dom, seen.day, today).at(-1)
    // The window starts at the last report: once the bill is written down in a report, its payment day is behind that report and never asked again.
    if (!day) return []
    const before = datesOf(card.dom, addDays(day, -62), addDays(day, -1)).at(-1) ?? ''
    const guess = p.cards.length === 1 ? total(p.reports.filter(r => r.day > before && r.day <= today).map(cardTotal)) : 0
    return [{ card, guess }]
  })
}
/** Without a play account (R6): what food and dates should hold today together, the essentials and play money taken off. */
function pooledPlanned(p: Program, today: string): number | null {
  const last = lastClosing(p)
  if (!last || !(spendIds(p)[0] in last.balances)) return null
  const days = daysBetween(last.day, today)
  const allowed = (essentialWeek(p) + p.play) * days / 7 - (p.play - playNow(p)) * Math.min(1, days / 7)
  return Math.max(0, Math.round((total(spendIds(p).map(id => (last.balances[id] ?? 0) + inflow(p, id, last.at))) - allowed) / 100) * 100)
}
/** With a play account: what one envelope should hold today at its budget's pace. The sink is not spent at a pace, so it keeps what it holds. */
function envelopePlanned(p: Program, a: Account, today: string): number | null {
  const last = lastClosing(p)
  if (!last || !(a.id in last.balances)) return null
  const days = daysBetween(last.day, today)
  const allowed = a.role === 'play' ? p.play * days / 7 - (p.play - playNow(p)) * Math.min(1, days / 7)
    : a.role === 'food' || a.role === 'date' ? weeklyOf(p.budgets[a.role]) * days / 7 : 0
  return Math.max(0, Math.round((last.balances[a.id] + inflow(p, a.id, last.at) - allowed) / 100) * 100)
}
/** What each account should hold today. Bills may leave a day late, so a dated account is only asked for what is still to be paid. */
export function plannedBalances(p: Program, today: string, bills: CardBills = [], moves: Move[] = []): Planned {
  const until = addDays(nextPayday(p, today), -1)
  return Object.fromEntries(openAccounts(p).map(a => {
    if (isSpend(a.role)) return [a.id, playId(p) ? envelopePlanned(p, a, today) : a.id === spendIds(p)[0] ? pooledPlanned(p, today) : null]
    const e = expected(p, a.id, today, bills, moves)
    return [a.id, e === null || a.role === 'save' ? e : Math.min(e, dueSum(costs(p, a.id), today, until))]
  }))
}
/** Accounts that must be looked at this time: the envelopes always, all of them at the start, after a payday and when measuring ends. */
export function mustType(p: Program, today: string): string[] {
  const last = lastReport(p)
  const fullAt = [...p.reports].reverse().find(r => r.full)?.at ?? 0
  const all = !last || (p.transfers.at(-1)?.at ?? 0) > fullAt || (p.stage === 0 && daysBetween(p.reports[0].day, today) >= MEASURE_DAYS)
  return openAccounts(p).filter(a => all || isSpend(a.role) || !(a.id in last.balances)).map(a => a.id)
}
/** Play money spent since the last closing report, by the play account's own reports. */
const playSpentSince = (p: Program, last: Report) => total(p.reports.filter(r => r.at > last.at).map(r => r.spent?.play ?? 0))
/** Play money left this week, by the balances last seen. */
export function playLeft(p: Program): number {
  const last = lastClosing(p), seen = lastReport(p)
  if (!last || !seen) return 0
  if (playId(p)) return Math.max(0, Math.round((playNow(p) - playSpentSince(p, last)) / 100) * 100)
  const spent = total(spendIds(p).map(id => (last.balances[id] ?? 0) + total(p.transfers.filter(t => t.at > last.at && t.at < seen.at).map(t => t.amounts[id] ?? 0)) - (seen.balances[id] ?? 0)))
  return Math.max(0, Math.round((playNow(p) - Math.max(0, spent - essentialWeek(p) * Math.min(7, daysBetween(last.day, seen.day)) / 7)) / 100) * 100)
}
export type Pace = { envelope: Envelope; account: string; left: number; days: number; daily: number }
/**
 * Envelope money paid by card in the reports since the last one that wrote down a card bill (that one included): the envelope owes it
 * until the bill leaves, whichever account it leaves from. Without a card on file no bill is ever written down, so nothing is held back.
 */
function owedByCard(p: Program, e: Envelope): number {
  if (!p.cards.length) return 0
  let from = 0
  p.reports.forEach((r, i) => { if (r.cardBills?.length) from = i })
  return total(p.reports.slice(from).map(r => r.card?.[e] ?? 0))
}
/**
 * Each envelope's money by the last report, with what was transferred in since and less what its card still owes, spread over the days to the next payday.
 * Play money is the week's: what is left of it until the next report.
 */
export function envelopePace(p: Program, today: string): Pace[] {
  const seen = lastReport(p)
  const toPayday = daysBetween(today, nextPayday(p, today))
  const toReport = Math.max(1, daysBetween(today, dueDay(p)))
  return envelopes.flatMap(envelope => {
    const account = envelopeId(p, envelope)
    if (!account) return []
    const play = envelope === 'play'
    const left = play ? playLeft(p) : seen ? Math.max(0, (seen.balances[account] ?? 0) + inflow(p, account, seen.at) - owedByCard(p, envelope)) : 0
    const days = play ? toReport : toPayday
    return [{ envelope, account, left, days, daily: down(left / days, 100) }]
  })
}
export function dailyMoney(p: Program, today: string) {
  const seen = lastReport(p)
  const days = daysBetween(today, nextPayday(p, today))
  const live = seen ? total(livingIds(p).map(id => (seen.balances[id] ?? 0) + inflow(p, id, seen.at))) : 0
  return { days, amount: down(live / days, 100) }
}

/** The part of a split that saves or repays. */
export const savingOf = (p: Program, amounts: Balances) => total(openAccounts(p).filter(a => a.role === 'save' || a.role === 'debt').map(a => amounts[a.id] ?? 0))
/** Saving and repaying this month: what the last payday set aside, less what went over or was taken out. */
export function savingSpeed(p: Program): number {
  const t = p.transfers.at(-1)
  const since = t?.at ?? p.passes[0]?.at ?? 0
  const planned = savingOf(p, t ? t.amounts : monthlyOrder(p).amounts)
  const over = total(closings(p).filter(r => r.at > since).map(r => r.over + total(r.missing.map(m => m.amount))))
  return planned - over - total(p.withdrawals.filter(w => w.at > since).map(w => w.amount))
}

/* ---- reports ---- */

/**
 * `typed`: the balances really looked at; the rest is taken as planned. `card`: envelope money paid by card that week.
 * `moves`: where money that rose in an envelope came from (see risenBy). `cardBills`: card bills that left an account since the last report.
 */
export type ReportInput = {
  id: string; at: number; day: string; typed: Balances
  card?: Partial<Record<Envelope, number>>; moves?: Move[]; cardBills?: { card: string; amount: number }[]
}
/** Envelope accounts holding at least 1000원 more than the last report and the transfers since leave room for: the report asks where it came from. */
export function risenBy(p: Program, typed: Balances, day: string, bills: CardBills = []): { account: string; amount: number }[] {
  return envelopes.flatMap(e => {
    const id = envelopeId(p, e)
    const was = id !== null && id in typed ? expected(p, id, day, bills) : null
    return id !== null && was !== null && typed[id] - was >= 1000 ? [{ account: id, amount: typed[id] - was }] : []
  })
}
/**
 * What each envelope spent since the last report: what it held, what came in and what is left.
 * Money moved between accounts, card bills and the bills and dues that leave an envelope account (when the salary arrives there) are not spending;
 * envelope money paid by card is. An envelope first seen now has nothing to measure.
 */
function spentOf(p: Program, balances: Balances, input: ReportInput): Partial<Record<Envelope, number>> | undefined {
  const seen = lastReport(p)
  if (!seen) return undefined
  return Object.fromEntries(envelopes.flatMap(e => {
    const id = envelopeId(p, e)
    if (id === null || !(id in seen.balances)) return []
    const out = billedFrom(p, id, input.cardBills ?? []) + dueSum(costs(p, id), seen.day, input.day)
    return [[e, Math.max(0, seen.balances[id] + inflow(p, id, seen.at) - balances[id] + movedBy(id, input.moves ?? []) - out + (input.card?.[e] ?? 0))]]
  }))
}
export function addReport(p: Program, input: ReportInput): Program {
  const { typed, card, moves, cardBills, ...entry } = input
  const planned = plannedBalances(p, input.day, cardBills, moves)
  const open = openAccounts(p)
  const balances = Object.fromEntries(open.map(a => [a.id, typed[a.id] ?? expected(p, a.id, input.day, cardBills, moves) ?? 0]))
  const closing = !p.reports.length || input.day >= dueDay(p)
  const spent = spentOf(p, balances, input)
  const last = lastClosing(p)
  // Four measured weeks are not judged: whoever is punished while measuring does not live as usual.
  // A play account is judged on its own, one week's play money however many weeks were missed (as R6). Without one, R6's pool.
  const judged = !closing || !p.choice ? 0
    : !playId(p) ? Math.max(0, (pooledPlanned(p, input.day) ?? 0) - total(spendIds(p).map(id => balances[id])))
    : !last ? 0 : Math.max(0, Math.round((playSpentSince(p, last) + (spent?.play ?? 0) - playNow(p) * Math.min(1, daysBetween(last.day, input.day) / 7)) / 100) * 100)
  const missing = p.choice ? open.filter(a => !isSpend(a.role)).map(a => ({ account: a.id, amount: (planned[a.id] ?? 0) - balances[a.id] })) : []
  // Coins and interest are not worth a question.
  const report: Report = {
    ...entry, closing, planned, balances, checked: open.filter(a => a.id in typed).map(a => a.id), full: open.every(a => a.id in typed),
    over: judged < 1000 ? 0 : judged, missing: missing.filter(m => m.amount >= 1000), reason: '', debtLeft: debtTotal(p),
    ...(card && envelopes.some(e => card[e]) ? { card } : {}), ...(spent ? { spent } : {}),
    ...(moves?.length ? { moves } : {}), ...(cardBills?.length ? { cardBills } : {}),
  }
  // Money taken from a locked account goes through a withdrawal: written down with the report, refilled next payday, never asked about.
  const out: Balances = {}
  for (const m of moves ?? []) if (m.from !== null && !isSpend(roleOf(p, m.from) ?? 'food')) out[m.from] = (out[m.from] ?? 0) + m.amount
  const withdrawals: Withdrawal[] = Object.entries(out).map(([account, amount]) => ({ id: `${input.id}:${account}`, at: input.at, day: input.day, account, amount, reason: MOVED, refillOn: nextPayday(p, input.day) }))
  return advance({ ...p, reports: [...p.reports, report], withdrawals: [...p.withdrawals, ...withdrawals] }, input.day, input.at)
}
/** The reason a withdrawal made by moving money from a locked account into an envelope is written down with. */
export const MOVED = '봉투로 옮김'
/** Takes back a report made today, with the stage it earned, as long as nothing followed it. */
export function undoReport(p: Program, today: string): Program | null {
  const last = lastReport(p)
  if (!last || last.day !== today || p.reports.length < 2) return null
  if ([...p.transfers, ...p.withdrawals].some(e => e.at > last.at) || (p.passes.at(-1)?.at ?? 0) > last.at) return null
  const passes = p.passes.filter(pass => pass.at !== last.at)
  const undone = p.passes.find(pass => pass.at === last.at)
  // A move out of a locked account went with the report.
  return { ...p, reports: p.reports.slice(0, -1), withdrawals: p.withdrawals.filter(w => w.at !== last.at), passes, stage: undone ? undone.stage : p.stage }
}
export const needsReason = (r: Report) => !r.reason && (r.over > 0 || r.missing.length > 0)
export const explain = (p: Program, id: string, reason: string): Program => ({ ...p, reports: p.reports.map(r => (r.id === id ? { ...r, reason } : r)) })

/* ---- payday ---- */

/** The latest payday since the first report that has no transfers yet. The salary of the opening day is already in the first balances. */
export function pendingPayday(p: Program, today: string): string | null {
  const first = p.reports[0]
  if (!first) return null
  const day = lastPayday(p, today)
  return day > first.day && !p.transfers.some(t => t.payday === day) ? day : null
}
/** Debts by the trainer's order: the highest rate first. */
export const debtOrder = (p: Pick<Program, 'debts'>) => [...liveDebts(p)].sort((a, b) => b.rate - a.rate || a.balance - b.balance)

/**
 * What the first day can already say: a month's salary, taken apart from the top. Monthly, but `play` is the weekly play money.
 * `essential`: food and dates. `left`: what is left after the bills, the dues, the repayments and the envelopes that must be spent; play money is half of it at most.
 */
export type Guide = { fixed: number; dues: number; debt: number; food: number; date: number; sink: number; essential: number; left: number; play: number; live: number; rest: number; short: number }
const thousands = (n: number) => Math.round(n / 1000) * 1000
export function guideOf(p: Pick<Program, 'accounts' | 'bills' | 'debts' | 'income' | 'budgets'>): Guide {
  const month = (weekly: number) => thousands(weekly * MONTH / 7)
  const week = essentialWeek(p)
  const fixed = billTotal(p, 'fixed'), dues = billTotal(p, 'dues'), debt = total(liveDebts(p).map(minOf)), essential = month(week)
  const food = thousands(p.budgets.food), date = thousands(p.budgets.date), sink = thousands(p.budgets.sink)
  const left = p.income - fixed - dues - debt - essential - sink
  const play = Math.max(0, down(Math.min(p.income * PLAY_SHARE, left / 2) * 7 / MONTH, 1000))
  const live = month(week + play)
  return { fixed, dues, debt, food, date, sink, essential, left, play, live, rest: Math.max(0, p.income - fixed - dues - debt - live - sink), short: Math.max(0, -left) }
}
/**
 * `debt`: the monthly payments, fixed like the bills. `extra`: repaid on top, a choice made from what is left.
 * `refill`: money given back to a locked account (not savings) after a withdrawal. `other`: what the user's own split puts in such accounts beyond their bills and repayments.
 * With an order the lines add up: income = fixed + dues + debt + extra + food + date + sink + play + refill + other + save, unless the salary falls short.
 */
export type Formula = { income: number; fixed: number; dues: number; debt: number; extra: number; food: number; date: number; sink: number; left: number; play: number; refill: number; other: number; save: number }
/**
 * Play money as the screen shows it: the salary less the bills, the dues, the repayments and the envelopes; play money comes out of what is left and the rest is saved.
 * By the month, or with `o` by that payday's own amounts: then `save` is exactly what goes into the savings accounts.
 */
export function playFormula(p: Program, o?: Order): Formula {
  const g = guideOf(p)
  if (!o) {
    const play = thousands(p.play * MONTH / 7)
    return { income: p.income, fixed: g.fixed, dues: g.dues, debt: g.debt, extra: 0, food: g.food, date: g.date, sink: g.sink, left: g.left, play, refill: 0, other: 0, save: g.left - play }
  }
  const extra = o.extraDebt, debt = sumOf(o.paid) - extra
  const { food, date, sink, play } = o.shares
  const locked = openAccounts(p).filter(a => a.role !== 'save' && !isSpend(a.role))
  const refill = total(locked.map(a => o.back[a.id] ?? 0))
  // Bills that leave an envelope account (the salary arrives there) are in that account's amount, not in a locked one.
  const inEnvelopes = total(openAccounts(p).filter(a => isSpend(a.role)).map(a => held(p, a.id)))
  const other = total(locked.map(a => o.amounts[a.id] ?? 0)) - refill - g.fixed - g.dues - debt - extra + inEnvelopes
  const save = total(accountsOf(p, 'save').map(a => o.amounts[a.id] ?? 0))
  return { income: o.income, fixed: g.fixed, dues: g.dues, debt, extra, food, date, sink, left: o.income - g.fixed - g.dues - debt - food - date - sink, play, refill, other, save }
}
/** A month of the bills and repayments that leave one account. */
const held = (p: Program, id: string) => total(costs(p, id).map(c => c.cost))
/** What each account needs in a month before anything is left to choose. */
export const requiredOf = (p: Program): Balances => Object.fromEntries(openAccounts(p).map(a => [a.id,
  a.role === 'save' ? 0 : held(p, a.id) + (a.role === 'food' ? thousands(p.budgets.food + (envelopeId(p, 'date') ? 0 : p.budgets.date))
    : a.role === 'date' || a.role === 'sink' ? thousands(p.budgets[a.role]) : 0)]))

export type Order = {
  payday: string; income: number; days: number; split: Split; amounts: Balances; play: number
  /** By debt: everything paid this month. By account: the part on top of the monthly payments. */
  paid: Balances; extras: Balances; extraDebt: number
  refill: number; short: number; cut: boolean; saveFor: 'buffer' | 'emergency' | 'savings'
  /** What each envelope gets this payday, wherever it is put: without its own account, play money and dates go to food. */
  shares: Record<Envelope, number>
  /** By account: what was withdrawn since the last payday and is put back now. */
  back: Balances
}
type Change = { income?: number; play?: number; split?: Split }
/** The transfers of one payday. */
export const transferOrder = (p: Program, payday: string, change: Change = {}) => allot(p, payday, daysBetween(payday, nextPayday(p, payday)), change)
/** The same for an average month, before any payday. */
export const monthlyOrder = (p: Program, change: Change = {}) => allot(p, '', MONTH, change)

function allot(p: Program, payday: string, days: number, change: Change): Order {
  const income = change.income ?? p.income
  const split = change.split ?? p.split
  const since = p.transfers.at(-1)?.at ?? 0
  const open = openAccounts(p)
  const saves = accountsOf(p, 'save')
  const back: Balances = Object.fromEntries(open.map(a => [a.id, isSpend(a.role) ? 0 : taken(p, a.id, since)]))
  const unit = payday ? 100 : 1000
  const live = foodId(p), playAt = playId(p), dateAt = envelopeId(p, 'date'), sinkAt = envelopeId(p, 'sink')
  // Each envelope gets its monthly budget for the days to the next payday, play money its weeks. Without a date account dates are lived from food; without a sink account there is nothing to set aside.
  const share = (n: number, per: number) => Math.round(n * days / per / unit) * unit
  const food = share(p.budgets.food, MONTH), date = share(p.budgets.date, MONTH), sink = sinkAt ? share(p.budgets.sink, MONTH) : 0
  const essentials = food + date + sink
  const living = (play: number) => essentials + share(play, 7)
  /** The weekly money food must keep in its own account. */
  const essential = weeklyOf(p.budgets.food + (dateAt ? 0 : p.budgets.date))
  const debts = debtOrder(p)
  const amounts: Balances = Object.fromEntries(open.map(a => [a.id, 0]))
  const paid: Balances = {}
  const wanted = change.play ?? p.play
  const saved = savedIn(p, lastReport(p))
  let play = wanted, short: number, cut: boolean
  const buffer = Math.max(0, bufferGoal({ ...p, play }) - saved)

  if (split.mode === 'own') {
    // The user's amounts as they are. Only a different salary or a withdrawal to refill moves them: savings give way first, then play money.
    for (const a of open) amounts[a.id] = (split.amounts[a.id] ?? 0) + (a.role === 'save' ? 0 : back[a.id])
    let gap = sumOf(amounts) - income
    if (gap < 0) { amounts[saves[0].id] -= gap; gap = 0 }
    const give = (id: string, floor: number) => { const n = Math.min(gap, Math.max(0, amounts[id] - floor)); amounts[id] -= n; gap -= n }
    for (const a of [...saves].reverse()) give(a.id, 0)
    for (const a of accountsOf(p, 'debt')) give(a.id, held(p, a.id) + back[a.id])
    // Bills and dues leaving an envelope account (the salary arrives there) are not living money.
    const living0 = () => amounts[live] - held(p, live) + (playAt ? amounts[playAt] - held(p, playAt) : 0)
    const before = living0()
    if (playAt) give(playAt, held(p, playAt))
    give(live, food + (dateAt ? 0 : date) + held(p, live))
    cut = living0() < before
    short = gap
    play = Math.max(0, down(living0() * 7 / days - essential, 1000))
    for (const a of accountsOf(p, 'debt')) {
      let pool = amounts[a.id] - back[a.id]
      const mine = debts.filter(d => d.account === a.id)
      for (const d of mine) { paid[d.id] = Math.min(pool, minOf(d)); pool -= paid[d.id] }
      for (const d of mine) { const n = Math.min(pool, d.balance - paid[d.id]); paid[d.id] += n; pool -= n }
    }
  } else {
    const must = total(p.bills.map(b => b.amount)) + total(debts.map(minOf)) + total(open.filter(a => a.role !== 'save').map(a => back[a.id]))
    // Play money gives way first when the salary does not reach.
    if (income - must < living(play)) play = Math.max(0, Math.min(play, down((income - must - essentials) * 7 / days, 1000)))
    cut = play < wanted
    const rest = income - must - living(play)
    short = Math.max(0, -rest)
    let left = Math.max(0, rest)
    const refill = total(saves.map(a => back[a.id]))
    let save = Math.min(left, Math.max(buffer, refill))
    left -= save
    const owed = Math.max(0, debtTotal(p) - total(debts.map(minOf)))
    let extra = 0
    if (p.stage <= 3) extra = Math.min(left, owed)
    else if (p.stage === 5 && owed) {
      const forDebt = debtTotal(p) / p.goal.debtMonths, forSave = p.goal.save / p.goal.saveMonths
      extra = Math.min(owed, down(left * forDebt / (forDebt + forSave || 1), 1000))
    }
    save += left - extra
    for (const d of debts) { const n = Math.min(extra, d.balance - minOf(d)); paid[d.id] = minOf(d) + n; extra -= n }
    for (const a of open) amounts[a.id] = a.role === 'save' ? 0 : back[a.id]
    for (const b of p.bills) amounts[b.account] += b.amount
    for (const d of debts) amounts[d.account] += paid[d.id]
    // Play money without its own account is lived from food too (R6).
    amounts[live] += food + (dateAt ? 0 : date) + (playAt ? 0 : share(play, 7))
    if (dateAt) amounts[dateAt] += date
    if (playAt) amounts[playAt] += share(play, 7)
    if (sinkAt) amounts[sinkAt] += sink
    // What was taken goes back where it was; the rest gathers in the first savings account.
    for (const a of saves) { const n = Math.min(save, back[a.id]); amounts[a.id] += n; save -= n }
    amounts[saves[0].id] += save
  }
  const extras: Balances = {}
  for (const d of debts) { const n = Math.max(0, paid[d.id] - minOf(d)); if (n) extras[d.account] = (extras[d.account] ?? 0) + n }
  // The user's own split is read back by account; play money without its account is taken from food first.
  const kept = (id: string | null) => (id ? Math.max(0, amounts[id] - held(p, id)) : 0)
  const playShare = playAt ? kept(playAt) : Math.min(kept(live), share(play, 7))
  const shares: Record<Envelope, number> = split.mode === 'own'
    ? { food: kept(live) - (playAt ? 0 : playShare), date: kept(dateAt), play: playShare, sink: kept(sinkAt) }
    : { food, date, play: share(play, 7), sink }
  return { payday, income, days, split, amounts, play, paid, extras, extraDebt: sumOf(extras), refill: sumOf(back), short, cut, saveFor: buffer > 0 ? 'buffer' : saved < emergencyGoal(p) ? 'emergency' : 'savings', shares, back }
}

export function confirmTransfer(p: Program, order: Order, id: string, at: number, today: string): Program {
  // Interest is part of a payment; the rest lowers the debt. The balance can be corrected in the settings.
  const debts = p.debts.map(d => (d.balance > 0 ? { ...d, balance: Math.max(0, Math.round(d.balance * (1 + d.rate / 1200) - (order.paid[d.id] ?? 0))) } : d))
  const { payday, income, amounts, extras, play } = order
  // A smaller salary squeezes the user's own play money for one month only; their amounts stay the plan.
  const playSet = order.split.mode === 'guide' && play !== p.play
  return advance({ ...p, debts, play, split: order.split, transfers: [...p.transfers, { id, at, payday, income, amounts, extras, play, ...(playSet ? { playSet: true as const } : {}) }] }, today, at)
}

/** Budgets changed on a payday, as the month's close offered: only the ones given as a real amount change. Food is never below 1,000원. */
export const setBudgets = (p: Program, budgets: Partial<Program['budgets']>): Program =>
  ({ ...p, budgets: { ...p.budgets, ...Object.fromEntries(Object.entries(budgets).filter(([key, n]) => typeof n === 'number' && Number.isFinite(n) && n >= (key === 'food' ? 1000 : 0))) } })
export const markAsked = (p: Program, key: Asked): Program => ({ ...p, asked: { ...p.asked, [key]: true } })
/** Open date and sink accounts whose budget was never set (as after moving from version 2, or an account added later): asked once, outside payday too. */
export const budgetAsks = (p: Program): ('date' | 'sink')[] => (['date', 'sink'] as const).filter(e => envelopeId(p, e) && p.budgets[e] === 0 && !p.asked?.[e])
/**
 * After the accounts change: a date or sink account that was not open before asks its budget again if it is 0,
 * even when the opening or an earlier account already answered (an answer of 0 then meant "no such envelope").
 */
export function freshAsks(before: Pick<Program, 'accounts'>, after: Program): Program {
  const opened = (['date', 'sink'] as const).filter(e => !envelopeId(before, e) && envelopeId(after, e) && after.asked?.[e])
  if (!opened.length) return after
  return { ...after, asked: Object.fromEntries(Object.entries(after.asked ?? {}).filter(([key]) => !(opened as string[]).includes(key))) }
}
/** No play account and never asked about it (as after moving from version 2): the desk points to the settings once. */
export const playAccountAsk = (p: Program) => !playId(p) && !p.asked?.play
/**
 * Where the play money shown comes from. 'guide': the trainer's rule (half of what is left, a tenth of the salary at most).
 * 'verdict': the measuring's verdict. 'payday': a payday changed it (`now`: on the payday being shown). null: the user's own split, or nothing to say.
 */
export function playBasis(p: Program, play: number, now = false): 'guide' | 'verdict' | 'payday' | null {
  if (play === guideOf(p).play) return 'guide'
  if (p.split.mode === 'own') return null
  if (now) return 'payday'
  const chosenAt = p.choice ? p.passes[0]?.at ?? 0 : Infinity
  if (p.transfers.some(t => t.playSet && t.at > chosenAt)) return 'payday'
  return p.choice ? 'verdict' : null
}

/** After three paydays in the last stage: a tenth more savings, taken from play money. */
export function raiseOffer(p: Program): number | null {
  if (p.stage !== 5 || p.split.mode === 'own' || p.transfers.slice(p.raiseAsked).filter(t => t.at > stageAt(p)).length < 3) return null
  const t = p.transfers.at(-1)!
  const weekly = Math.round(savingOf(p, t.amounts) * 0.1 * 7 / MONTH / 1000) * 1000
  return weekly >= 1000 && weekly <= p.play / 2 ? p.play - weekly : null
}

/* ---- withdrawals ---- */

export function withdraw(p: Program, input: { id: string; at: number; day: string; account: string; amount: number; reason: string }): Program {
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
const fixedKept = (p: Program, r: Report) => !r.missing.some(m => roleOf(p, m.account) === 'fixed')
function stagePassed(p: Program, today: string): boolean {
  const since = stageAt(p)
  if (p.stage === 1) return p.transfers.some(t => {
    const end = nextPayday(p, t.payday)
    const weeks = closings(p).filter(r => r.at > t.at && r.day < end)
    return t.at > since && today >= end && weeks.length >= 3 && weeks.every(r => fixedKept(p, r))
      && !p.withdrawals.some(w => roleOf(p, w.account) === 'fixed' && w.at > t.at && w.day < end)
  })
  if (p.stage === 2) return keptWeeks(p) >= 4
  const saved = savedIn(p, lastReport(p))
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
  const saved = savedIn(p, lastReport(p))
  if (p.stage === 3) {
    const gap = bufferGoal(p) - saved
    return gap > 0 ? `비상금 ${money(gap)} 남음` : `빚 ${money(debtTotal(p))} 남음`
  }
  return p.stage === 4 ? `${money(Math.max(0, emergencyGoal(p) - saved))} 남음` : '계속'
}

/* ---- the month, between paydays ---- */

/** Reports with `from < at <= to`. `fromDay`: the payday (or first report) it starts on. `to` null: still running. */
export type Month = { from: number; fromDay: string; to: number | null; payday: string | null }
export function months(p: Program): Month[] {
  const first = p.reports[0]
  if (!first) return []
  const list: Month[] = []
  let from = first.at - 1, fromDay = first.day
  for (const t of p.transfers) { list.push({ from, fromDay, to: t.at, payday: t.payday }); from = t.at; fromDay = t.payday }
  return [...list, { from, fromDay, to: null, payday: null }]
}
/** The month the records open on: the one a payday has closed, even before its transfers are confirmed. */
export function lastMonth(p: Program, today: string): Month | null {
  const pending = pendingPayday(p, today)
  const all = months(p)
  // Still open: everything up to now belongs to it, as it will once the transfers are confirmed.
  if (pending && p.reports.length) return { ...all.at(-1)!, payday: pending }
  return all.filter(m => m.to !== null).at(-1) ?? null
}
export type Summary = {
  reports: number; missedWeeks: number; keptWeeks: number; overWeeks: number; over: number; card: number
  /** By envelope; empty for a month from before envelopes were counted. */
  envelopes: EnvelopeRow[]
  moves: Move[]
  /** Card bills paid that month, by card. */
  cardBills: { card: string; amount: number }[]
  missing: { account: string; amount: number }[]; withdrawals: Withdrawal[]; reasons: { day: string; text: string }[]
  /** null: no payday set money aside at the start of this month, so there is no plan to measure it by. */
  saving: number | null
  judged: boolean
  /** The verdict had not been chosen by the month's end. */
  measuring: boolean
}
const within = (m: Month, at: number) => at > m.from && (m.to === null || at <= m.to)
const reportsIn = (p: Program, m: Month) => p.reports.filter(r => within(m, r.at))
/**
 * A month counted by envelope: every report in it knows what each envelope spent (the program's very first report has nothing before it to measure).
 * A month that mixes reports from before version 3 prints as it always did and is left out of the averages.
 */
const byEnvelope = (p: Program, m: Month) => { const list = reportsIn(p, m).filter(r => r !== p.reports[0]); return list.length > 0 && list.every(r => r.spent) }
export type EnvelopeRow = { envelope: Envelope; budget: number; spent: number; average: number | null; diff: number }
/**
 * Each envelope that has an account, for one month: what the payday that opened it put in, what the reports say it spent,
 * the average of the last three closed months counted by envelope (null before three) and how far it went over (+) or stayed under (−).
 * The sink is saved up to be spent, so it is never over or under. Less than 1000원 is not a difference.
 */
export function envelopeMonth(p: Program, m: Month): EnvelopeRow[] {
  if (!byEnvelope(p, m)) return []
  const start = p.transfers.find(t => t.at === m.from)
  const spentIn = (x: Month, e: Envelope) => total(reportsIn(p, x).map(r => r.spent?.[e] ?? 0))
  const closed = m.to !== null || m.payday !== null
  const counted = [...months(p).filter(x => x.to !== null && x.from < m.from && byEnvelope(p, x)), ...(closed ? [m] : [])].slice(-3)
  return envelopes.flatMap(envelope => {
    const id = envelopeId(p, envelope)
    if (!id) return []
    // The first month has no payday behind it: the budget stands in.
    const budget = start ? start.amounts[id] ?? 0 : envelope === 'play' ? thousands(p.play * MONTH / 7) : p.budgets[envelope]
    const spent = spentIn(m, envelope)
    const average = counted.length < 3 ? null : thousands(total(counted.map(x => spentIn(x, envelope))) / counted.length)
    const diff = envelope === 'sink' || Math.abs(spent - budget) < 1000 ? 0 : spent - budget
    return [{ envelope, budget, spent, average, diff }]
  })
}
/** Food and dates whose three-month average is a tenth or more away from the budget: the month's close asks to raise or lower it. */
export function budgetOffers(p: Program, today: string): { envelope: 'food' | 'date'; budget: number; average: number }[] {
  const m = lastMonth(p, today)
  if (!m) return []
  return envelopeMonth(p, m).flatMap(r => {
    if ((r.envelope !== 'food' && r.envelope !== 'date') || r.average === null) return []
    const budget = p.budgets[r.envelope], gap = Math.abs(r.average - budget)
    return gap >= 1000 && gap >= budget * 0.1 ? [{ envelope: r.envelope, budget, average: r.average }] : []
  })
}
/** Weeks whose report day passed inside the month and whose whole week went by without a report. */
function missedIn(p: Program, fromDay: string, endDay: string): number {
  const list = closings(p)
  let n = 0
  list.forEach((r, k) => {
    const until = list[k + 1]?.day ?? endDay
    for (let d = dueDay({ ...p, reports: [r] }); addDays(d, 7) <= until; d = addDays(d, 7)) if (d > fromDay && addDays(d, 7) <= endDay) n++
  })
  return n
}
export function monthSummary(p: Program, m: Month, today: string): Summary {
  const reports = reportsIn(p, m)
  const chosenAt = p.choice ? p.passes[0]?.at ?? Infinity : Infinity
  const judged = reports.filter(r => r.closing && r.at > chosenAt)
  const withdrawals = p.withdrawals.filter(w => within(m, w.at))
  const missing: Balances = {}
  for (const r of reports) for (const g of r.missing) missing[g.account] = (missing[g.account] ?? 0) + g.amount
  const over = total(judged.map(r => r.over))
  const start = p.transfers.find(t => t.at === m.from)
  const reasons = [
    ...reports.filter(r => r.reason).map(r => ({ day: r.day, at: r.at, text: r.reason })),
    ...withdrawals.map(w => ({ day: w.day, at: w.at, text: `${accountOf(p, w.account).name}: ${w.reason}` })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at).map(({ day, text }) => ({ day, text }))
  const bills: Balances = {}
  for (const r of reports) for (const b of r.cardBills ?? []) bills[b.card] = (bills[b.card] ?? 0) + b.amount
  return {
    reports: reports.length, missedWeeks: missedIn(p, m.fromDay, m.payday ?? today),
    keptWeeks: judged.filter(r => !r.over).length, overWeeks: judged.filter(r => r.over).length, over,
    card: total(reports.map(cardTotal)), envelopes: envelopeMonth(p, m), moves: reports.flatMap(r => r.moves ?? []),
    cardBills: Object.entries(bills).map(([card, amount]) => ({ card, amount })), missing: Object.entries(missing).map(([account, amount]) => ({ account, amount })), withdrawals, reasons,
    saving: start ? savingOf(p, start.amounts) - over - sumOf(missing) - total(withdrawals.map(w => w.amount)) : null,
    judged: judged.length > 0,
    measuring: !p.choice || (m.to !== null && m.to <= chosenAt),
  }
}
/** Writes once per payday: a later line for the same month is not taken. */
export const addReview = (p: Program, review: Review): Program => ((p.reviews ?? []).some(r => r.payday === review.payday) ? p : { ...p, reviews: [...(p.reviews ?? []), review] })
/** The stage a program was in at a moment: one past the last stage passed by then. */
const stageThen = (p: Program, at: number): Stage => {
  const passed = p.passes.filter(pass => pass.at <= at)
  return passed.length ? Math.min(5, Math.max(...passed.map(pass => pass.stage)) + 1) as Stage : 0
}
const dayMark = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
const dayName = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`
const RULE = '─'.repeat(26)
/** An envelope account goes by its envelope, any other by its name. */
const nameOf = (p: Program, id: string) => { const a = accountOf(p, id); return a ? (isSpend(a.role) ? roleNames[a.role] : a.name) : id }
const signed = (n: number) => (n > 0 ? `+${money(n)}` : n < 0 ? `-${money(-n)}` : money(0))
const moveLines = (p: Program, moves: Move[]) => moves.filter(m => m.from !== null).map(m => `${nameOf(p, m.from!)} → ${nameOf(p, m.to)} ${money(m.amount)}`)
const billLines = (p: Program, bills: { card: string; amount: number }[]) => bills.map(b => {
  const card = p.cards.find(c => c.id === b.card)
  return card ? `카드값 ${money(b.amount)} (${nameOf(p, card.account)} 통장에서)` : `카드값 ${money(b.amount)}`
})
const envelopeLine = (r: EnvelopeRow) => `${roleNames[r.envelope]} 예산 ${money(r.budget)} · 씀 ${money(r.spent)} · 평균 ${r.average === null ? '없음' : money(r.average)}${r.envelope === 'sink' ? '' : ` · ${signed(r.diff)}`}`
/** The month as the CRT prints it, line by line. The screen adds nothing but the typing. */
export function crtLines(p: Program, m: Month, today: string): string[] {
  const s = monthSummary(p, m, today)
  const rule = RULE
  const counted = s.envelopes.length > 0
  // Without a play account there is no play row, so the weeks kept stay the play money's line.
  const weeks = !counted || !s.envelopes.some(r => r.envelope === 'play')
  const before = (p.reviews ?? []).find(r => r.payday === m.fromDay && r.note)
  const taken: Balances = {}
  for (const g of s.missing) taken[g.account] = (taken[g.account] ?? 0) + g.amount
  for (const w of s.withdrawals) taken[w.account] = (taken[w.account] ?? 0) + w.amount
  return [
    m.payday ? `${Number(m.payday.slice(5, 7))}월 ${Number(m.payday.slice(8))}일 월급날 결산` : '이번 달 지금까지',
    rule,
    ...(before ? [`지난달에 알게 된 것: ${before.note}`] : []),
    `보고 ${s.reports}번 · 놓친 주 ${s.missedWeeks}`,
    ...(s.measuring ? ['측정 중: 넘겨도 세지 않습니다'] : weeks ? [`놀 돈 지킨 주 ${s.keptWeeks} · 넘긴 주 ${s.overWeeks}${s.over ? ` (합 ${money(s.over)})` : ''}`] : []),
    ...(counted ? s.envelopes.map(envelopeLine) : s.card ? [`카드로 쓴 생활비 ${money(s.card)}`] : []),
    ...moveLines(p, s.moves),
    ...billLines(p, s.cardBills),
    ...Object.entries(taken).map(([id, amount]) => `${accountOf(p, id).name} 통장에서 뺀 돈 ${money(amount)}`),
    ...(s.reasons.length ? [rule, ...s.reasons.map(r => `${dayMark(r.day)}  ${r.text}`)] : []),
    rule,
    ...(s.saving === null ? [] : [`이번 달 모은 돈 ${money(s.saving)}`]),
    // A closed month prints the stage it ended in; only the running month says how far today has come.
    m.to === null ? `${p.stage}단계 ${stageNames[p.stage]} · ${stageProgress(p, today)}` : `${stageThen(p, m.to)}단계 ${stageNames[stageThen(p, m.to)]}`,
  ]
}

/**
 * One report as the CRT prints it: each envelope's pace, what was paid by card, card bills and moves, play money that went over and the reason given for it.
 * A closing report prints what was left of the week it closed.
 */
export function weekLines(p: Program, r: Report, today: string): string[] {
  const upTo: Program = { ...p, reports: p.reports.filter(x => x.at <= r.at), transfers: p.transfers.filter(t => t.at <= r.at), withdrawals: p.withdrawals.filter(w => w.at <= r.at) }
  const before: Program = { ...upTo, reports: upTo.reports.filter(x => x.at < r.at) }
  const last = lastClosing(before)
  const weekLeft = () => {
    if (!r.closing || !last) return playLeft(upTo)
    const allowed = playNow(before) * Math.min(1, daysBetween(last.day, r.day) / 7)
    return Math.max(0, Math.round((allowed - playSpentSince(before, last) - (r.spent?.play ?? 0)) / 100) * 100)
  }
  const card = envelopes.filter(e => r.card?.[e]).map(e => `${roleNames[e]} ${money(r.card![e]!)}`)
  const moves = moveLines(p, r.moves ?? [])
  return [
    `${dayName(r.day)} 주간 보고`,
    RULE,
    ...envelopePace(upTo, today).map(x => x.envelope === 'play' ? `놀 돈 이번 주 남음 ${money(weekLeft())}`
      : x.envelope === 'sink' ? `모아쓰기 남음 ${money(x.left)}` : `${roleNames[x.envelope]} 남음 ${money(x.left)} · ${x.days}일 · 하루 ${money(x.daily)}`),
    ...(card.length ? [`카드 ${card.join(' · ')}`] : []),
    ...billLines(p, r.cardBills ?? []),
    ...(moves.length ? [RULE, ...moves] : []),
    ...(r.over ? [`놀 돈 ${money(r.over)} 넘김. 다음 주 놀 돈 ${money(playNow(upTo))}`] : []),
    ...(r.reason ? [`이유: ${r.reason}`] : []),
  ]
}

/** A record as version 2 kept it: one living account, weekly essentials, dues in a club account. */
export type ProgramV2 = Omit<Program, 'version' | 'accounts' | 'reports' | 'budgets' | 'cards'> & {
  version: 2; essential: number
  accounts: { id: string; name: string; role: string; closed?: boolean }[]
  reports: (Omit<Report, 'card'> & { card?: number })[]
}
export function migrate(old: ProgramV2): Program {
  const { essential, accounts, bills, reports, split, ...rest } = old
  const clubs = new Set(accounts.filter(a => a.role === 'club').map(a => a.id))
  // Dues leave the salary account now; a club account stays closed so past reports still name it.
  const amounts: Balances = {}
  for (const [id, n] of Object.entries(split.amounts)) { const to = clubs.has(id) ? old.salaryAccount : id; amounts[to] = (amounts[to] ?? 0) + n }
  return {
    ...rest, version: 3,
    accounts: accounts.map(a => (a.role === 'live' ? { ...a, role: 'food' } : clubs.has(a.id) ? { ...a, role: 'fixed', closed: true } : a) as Account),
    bills: bills.map(b => (clubs.has(b.account) ? { ...b, account: old.salaryAccount, dues: true } : b)),
    reports: reports.map(({ card, ...r }) => (card ? { ...r, card: { food: card } } : r)),
    budgets: { food: Math.round(essential * MONTH / 7 / 1000) * 1000, date: 0, sink: 0 },
    cards: [], split: { ...split, amounts },
  }
}
export function readProgram(workspace: unknown): Program | null {
  const program = (workspace as { program?: Program | ProgramV2 } | null)?.program
  if (!program || !Array.isArray(program.reports) || !Array.isArray(program.transfers)) return null
  return program.version === 3 ? program : program.version === 2 ? migrate(program) : null
}

/* ---- notices ---- */

/** After this many missed weeks the last call goes out, and then none. */
export const REPORT_CALLS = 3
export function moneyNotice(kind: 'wallet-report' | 'wallet-payday', p: Program | null, today: string): { title: string; body: string } | null {
  if (!p) return null
  if (kind === 'wallet-payday') {
    if (pendingPayday(p, today) !== today) return null
    const order = transferOrder(p, today)
    const lines = openAccounts(p).filter(a => a.id !== p.salaryAccount && order.amounts[a.id] > 0).map(a => `${a.name} ${money(order.amounts[a.id])}`)
    return { title: '월급날입니다. 이체하세요', body: `${lines.slice(0, 4).join(', ')}${lines.length > 4 ? ` 외 ${lines.length - 4}개` : ''}.` }
  }
  const late = lastClosing(p) ? daysBetween(dueDay(p), today) : -1
  if (late < 0 || late % 7) return null
  const weeks = late / 7
  if (weeks > REPORT_CALLS) return null
  if (weeks === REPORT_CALLS) return { title: '더는 부르지 않습니다', body: `${weeks}주 치 보고가 없습니다. 돌아오면 한 번의 보고로 이어집니다.` }
  return weeks ? { title: `${weeks}주 치 보고가 없습니다`, body: '지금 보고하세요. 식비 카드부터 긁으면 됩니다.' } : { title: '보고하는 날입니다', body: '봉투 잔액을 찍고 긁으세요.' }
}
