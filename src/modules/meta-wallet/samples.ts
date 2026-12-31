import {
  addDays, addReport, choose, confirmTransfer, datesOf, daysBetween, explain, guideOf, mustType, needsReason, nextPayday, pendingPayday, transferOrder,
  essentialWeek, weeklyOf, type Account, type Balances, type Program,
} from '../../../supabase/functions/_shared/money.ts'

export type SampleStage = 'closed' | 'measure' | 'verdict' | 'due' | 'payday' | 'rest' | 'play' | 'offer' | 'migrated'
export const sampleStages: { id: SampleStage; label: string }[] = [
  { id: 'closed', label: '개통 전' }, { id: 'measure', label: '측정 중' }, { id: 'verdict', label: '측정 끝' },
  { id: 'rest', label: '평소' }, { id: 'due', label: '보고일, 승인 앞' }, { id: 'payday', label: '월급날' }, { id: 'play', label: '놀 돈 통장' }, { id: 'offer', label: '예산 제안' }, { id: 'migrated', label: '옮긴 기록' },
]

/** Lives the program day by day through the real rules, so every sample is a state the app can reach. */
export function sampleProgram(today: string, stage: SampleStage): Program | null {
  if (stage === 'closed') return null
  // 'migrated' is 'rest' as a record moved from version 2 opens: no play account, and nothing asked yet.
  if (stage === 'migrated') { const moved = sampleProgram(today, 'rest')!; delete moved.asked; return moved }
  // 'play' is 'due' with every envelope in its own account, a card paying part of the last weeks, one move between envelopes and one card bill.
  const split = stage === 'play'
  // 'offer' is a payday after three months counted by envelope, every envelope in its own account and food spent half again over its budget:
  // the order offers to change the food budget.
  const offer = stage === 'offer'
  const many = split || offer
  const weeks = { measure: 2, verdict: 4, rest: 7, due: 8, payday: 6, play: 12, offer: 14 }[stage]
  // 'rest' was reported yesterday; 'measure', 'due', 'payday' and 'offer' stop just before today's step.
  const lastDay = stage === 'verdict' ? today : stage === 'due' || split ? addDays(today, -7) : stage === 'payday' || offer ? addDays(today, -3) : addDays(today, -1)
  const openedAt = addDays(lastDay, -7 * (stage === 'due' || split ? weeks - 1 : weeks))
  const payday = Number(addDays(today, stage === 'payday' || offer ? 0 : 9).slice(8))
  const dom = (n: number) => ((payday + n - 1) % 28) + 1
  const accounts: Account[] = [
    { id: 'fixed', name: '월급', role: 'fixed' }, { id: 'live', name: '식비', role: 'food' },
    ...(many ? [{ id: 'date', name: '데이트', role: 'date' as const }, { id: 'play', name: '놀 돈', role: 'play' as const }, { id: 'sink', name: '나눠모으기', role: 'sink' as const }] : []),
    { id: 'save', name: '비상금', role: 'save' }, { id: 'house', name: '전세 적금', role: 'save' }, { id: 'debt', name: '상환', role: 'debt' },
  ]
  // The card bill leaves food 17 days before the last report, inside the month the samples look back on.
  const billDay = addDays(lastDay, -17)
  const cardDom = Math.min(28, Number(billDay.slice(8)))
  let p: Program = {
    version: 3, openedAt, accounts, salaryAccount: 'fixed', payday, income: 2_700_000,
    reportDay: ((new Date(`${lastDay}T00:00:00Z`).getUTCDay() + 6) % 7) + 1,
    // Dues are a bill that leaves the salary account.
    bills: [{ id: 'rent', name: '월세', amount: 525_000, dom: dom(2), account: 'fixed' }, { id: 'phone', name: '통신', amount: 65_000, dom: dom(23), account: 'fixed' }, { id: 'insurance', name: '보험', amount: 110_000, dom: dom(24), account: 'fixed' }, { id: 'friends', name: '계모임', amount: 50_000, dom: dom(3), account: 'fixed', dues: true }],
    debts: [{ id: 'loan', name: '학자금', balance: 8_200_000, rate: 4.5, min: 250_000, dom: dom(24), account: 'debt' }, { id: 'card', name: '카드론', balance: 1_800_000, rate: 14, min: 60_000, dom: dom(4), account: 'debt' }],
    // 542,857 a month is 125,000 a week; split, the same is food and dates.
    budgets: many ? { food: 400_000, date: 142_857, sink: 100_000 } : { food: 542_857, date: 0, sink: 0 },
    cards: split ? [{ id: 'visa', name: '생활 카드', account: 'live', dom: cardDom }] : [], play: 0, split: { mode: 'guide', amounts: {} }, goal: { save: 50_000_000, saveMonths: 36, debtMonths: 12 },
    stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0,
    // Opened with every budget asked.
    asked: { date: true, sink: true, play: true },
  }
  p.play = guideOf(p).play
  const items = [...p.bills, ...p.debts.map(d => ({ account: d.account, dom: d.dom, amount: d.min }))]
  const before = addDays(nextPayday(p, openedAt), -1)
  const due = (id: string) => items.filter(i => i.account === id).reduce((sum, i) => sum + i.amount * datesOf(i.dom, openedAt, before).length, 0)
  // Living runs above the first day's split while measuring; the start balance carries it.
  const b: Balances = { fixed: due('fixed') + 20_000, live: 35_000 * daysBetween(openedAt, before) + 420_000, save: 120_000, house: 300_000, debt: due('debt') + 80_000, date: 0, play: 0, sink: 0 }
  const at = (day: string, hour: number) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+09:00`)
  /** Spends from an envelope's own account while it holds any; the rest comes out of food. */
  const spend = (id: string, n: number) => { const own = id === 'live' ? n : Math.min(Math.max(0, b[id]), n); b[id] -= own; b.live -= n - own }
  let id = 0, owed = 0, billed = 0
  for (let day = openedAt; day <= lastDay; day = addDays(day, 1)) {
    const yesterday = addDays(day, -1)
    if (day > openedAt) {
      // The week before the last report ran 40,000 over, so 'rest' has something to say.
      // 'play' also went over once in the month a payday has closed, so its summary has something to say.
      const late = day > addDays(lastDay, -7) || (split && day > addDays(lastDay, -35) && day <= addDays(lastDay, -28))
      const over = (stage === 'rest' || split) && late ? 40_000 / 7 : 0
      if (!many) b.live -= (!p.choice ? 35_000 : (essentialWeek(p) + p.play - (p.reports.at(-1)?.over ?? 0)) / 7) + over
      else if (!p.choice) { spend('live', 25_000); spend('date', 5_000); spend('play', 5_000) }
      else { spend('live', weeklyOf(p.budgets.food) / 7 * (offer ? 1.5 : 1)); spend('date', weeklyOf(p.budgets.date) / 7); spend('play', (p.play - (p.reports.at(-1)?.over ?? 0)) / 7 + over) }
      for (const item of items) if (datesOf(item.dom, yesterday, day).length) b[item.account] -= item.amount
      // What the card spent leaves food on the card's payment day.
      if (split && owed && datesOf(cardDom, yesterday, day).length) { b.live -= owed; billed = owed; owed = 0 }
      const pending = pendingPayday(p, day)
      if (pending && day < today) {
        const order = transferOrder(p, pending)
        p = confirmTransfer(p, order, `s${id++}`, at(day, 9), day)
        // Extra repayments leave the account the same day.
        for (const { id: a } of accounts) b[a] += order.amounts[a] - (order.extras[a] ?? 0)
      }
    }
    if ((Date.parse(day) - Date.parse(openedAt)) % (7 * 86_400_000) === 0) {
      const card = split && p.reports.length && day > addDays(lastDay, -35) ? (day > addDays(lastDay, -7) ? 40_000 : 30_000) : 0
      // Money paid by card did not leave the account yet.
      b.live += card
      owed += card
      // Two weeks before the last report, dates lent food 30,000.
      const moved = split && day === addDays(lastDay, -14) ? 30_000 : 0
      b.date -= moved
      b.live += moved
      const typed = Object.fromEntries(mustType(p, day).map(a => [a, Math.max(0, Math.round(b[a] / 1000) * 1000)]))
      p = addReport(p, {
        id: `s${id++}`, at: at(day, 20), day, typed, ...(card ? { card: { food: card } } : {}),
        ...(moved ? { moves: [{ from: 'date', to: 'live', amount: moved }] } : {}), ...(billed ? { cardBills: [{ card: 'visa', amount: billed }] } : {}),
      })
      billed = 0
      const last = p.reports.at(-1)!
      if (needsReason(last)) p = explain(p, last.id, split ? '영화 예매가 겹침' : offer ? '회식이 잦았다' : '친구 생일 저녁')
      if (p.stage === 0 && p.reports.length === 5 && stage !== 'verdict') p = choose(p, 'period', day, at(day, 21))
    }
  }
  return p
}
