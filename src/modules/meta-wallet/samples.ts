import {
  addDays, addReport, choose, confirmTransfer, datesOf, daysBetween, explain, guideOf, mustType, needsReason, nextPayday, pendingPayday, transferOrder,
  type Account, type Balances, type Program,
} from '../../../supabase/functions/_shared/money.ts'

export type SampleStage = 'closed' | 'measure' | 'verdict' | 'due' | 'payday' | 'rest'
export const sampleStages: { id: SampleStage; label: string }[] = [
  { id: 'closed', label: '개통 전' }, { id: 'measure', label: '측정 중' }, { id: 'verdict', label: '측정 끝' },
  { id: 'rest', label: '평소' }, { id: 'due', label: '보고일, 승인 앞' }, { id: 'payday', label: '월급날' },
]

/** Lives the program day by day through the real rules, so every sample is a state the app can reach. */
export function sampleProgram(today: string, stage: SampleStage): Program | null {
  if (stage === 'closed') return null
  const weeks = { measure: 2, verdict: 4, rest: 7, due: 8, payday: 6 }[stage]
  // 'rest' was reported yesterday; 'measure', 'due' and 'payday' stop just before today's step.
  const lastDay = stage === 'verdict' ? today : stage === 'due' ? addDays(today, -7) : stage === 'payday' ? addDays(today, -3) : addDays(today, -1)
  const openedAt = addDays(lastDay, -7 * (stage === 'due' ? weeks - 1 : weeks))
  const payday = Number(addDays(today, stage === 'payday' ? 0 : 9).slice(8))
  const dom = (n: number) => ((payday + n - 1) % 28) + 1
  const accounts: Account[] = [
    { id: 'fixed', name: '월급', role: 'fixed' }, { id: 'live', name: '생활비', role: 'live' }, { id: 'save', name: '비상금', role: 'save' }, { id: 'house', name: '전세 적금', role: 'save' },
    { id: 'debt', name: '상환', role: 'debt' }, { id: 'club', name: '모임', role: 'club' },
  ]
  let p: Program = {
    version: 2, openedAt, accounts, salaryAccount: 'fixed', payday, income: 2_700_000,
    reportDay: ((new Date(`${lastDay}T00:00:00Z`).getUTCDay() + 6) % 7) + 1,
    bills: [{ id: 'rent', name: '월세', amount: 525_000, dom: dom(2), account: 'fixed' }, { id: 'phone', name: '통신', amount: 65_000, dom: dom(23), account: 'fixed' }, { id: 'insurance', name: '보험', amount: 110_000, dom: dom(24), account: 'fixed' }, { id: 'friends', name: '계모임', amount: 50_000, dom: dom(3), account: 'club' }],
    debts: [{ id: 'loan', name: '학자금', balance: 8_200_000, rate: 4.5, min: 250_000, dom: dom(24), account: 'debt' }, { id: 'card', name: '카드론', balance: 1_800_000, rate: 14, min: 60_000, dom: dom(4), account: 'debt' }],
    essential: 125_000, play: 0, split: { mode: 'guide', amounts: {} }, goal: { save: 50_000_000, saveMonths: 36, debtMonths: 12 },
    stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0,
  }
  p.play = guideOf(p).play
  const items = [...p.bills, ...p.debts.map(d => ({ account: d.account, dom: d.dom, amount: d.min }))]
  const before = addDays(nextPayday(p, openedAt), -1)
  const due = (id: string) => items.filter(i => i.account === id).reduce((sum, i) => sum + i.amount * datesOf(i.dom, openedAt, before).length, 0)
  // Living runs above the first day's split while measuring; the start balance carries it.
  const b: Balances = { fixed: due('fixed') + 20_000, live: 35_000 * daysBetween(openedAt, before) + 420_000, save: 120_000, house: 300_000, debt: due('debt') + 80_000, club: due('club') + 30_000 }
  const at = (day: string, hour: number) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+09:00`)
  let id = 0
  for (let day = openedAt; day <= lastDay; day = addDays(day, 1)) {
    const yesterday = addDays(day, -1)
    if (day > openedAt) {
      // The week before the last report ran 40,000 over, so 'rest' has something to say.
      const over = stage === 'rest' && day > addDays(lastDay, -7) ? 40_000 / 7 : 0
      const daily = !p.choice ? 35_000 : (p.essential + p.play - (p.reports.at(-1)?.over ?? 0)) / 7
      b.live -= daily + over
      for (const item of items) if (datesOf(item.dom, yesterday, day).length) b[item.account] -= item.amount
      const pending = pendingPayday(p, day)
      if (pending && day < today) {
        const order = transferOrder(p, pending)
        p = confirmTransfer(p, order, `s${id++}`, at(day, 9), day)
        // Extra repayments leave the account the same day.
        for (const { id: a } of accounts) b[a] += order.amounts[a] - (order.extras[a] ?? 0)
      }
    }
    if ((Date.parse(day) - Date.parse(openedAt)) % (7 * 86_400_000) === 0) {
      const typed = Object.fromEntries(mustType(p, day).map(a => [a, Math.max(0, Math.round(b[a] / 1000) * 1000)]))
      p = addReport(p, { id: `s${id++}`, at: at(day, 20), day, typed })
      const last = p.reports.at(-1)!
      if (needsReason(last)) p = explain(p, last.id, '친구 생일 저녁')
      if (p.stage === 0 && p.reports.length === 5 && stage !== 'verdict') p = choose(p, 'period', day, at(day, 21))
    }
  }
  return p
}
