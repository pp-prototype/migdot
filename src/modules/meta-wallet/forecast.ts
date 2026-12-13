import type { PlanAccount } from './PlanAccounts'
import type { ReportSettings } from './MonthReport'
import { normalizeJournal, type Day, type Journal, type LegacyEntry, type Resist } from './journal'
import { dayDistance } from './format'

/* The stored wallet and its cash-flow forecast, shared by the wallet screen and the main page card. */

export type Event = { id: string; date: string; title: string; category: string; amount: number; topic?: string; settledOn?: string; accountId?: string }
export type PlanChange = { date: string; before?: Event; after?: Event; dailyBefore: number | null; dailyAfter: number | null }
export type Plan = { balance: number | null; confirmed: string; confirmedAt?: string; horizon: string; events: Event[]; history?: PlanChange[]; accounts?: PlanAccount[] }
export type Workspace = { journal: Journal; plan: Plan; settings?: ReportSettings; resisted?: Resist[] }
export type StoredShape = Omit<Workspace, 'journal'> & { journal?: Record<string, Day | LegacyEntry> }
export const blank: Workspace = { journal: {}, plan: { balance: null, confirmed: '', horizon: '', events: [] } }
export const normalize = (workspace: StoredShape): Workspace => ({ ...workspace, journal: normalizeJournal(workspace.journal) })

/** Date-ordered cash flow up to the horizon; `daily` is the living money per day, or null before balance and period are set. */
export function project(plan: Plan, today: string) {
  const ordered = [...plan.events].sort((a, b) => a.date.localeCompare(b.date))
  const unsettled = ordered.filter(item => !item.settledOn)
  const pending = unsettled
    .filter(item => item.date >= today || ['상환', '고정비', '특수비', '필수 지출'].includes(item.category))
    .map(item => ({ ...item, cashDate: item.date < today ? today : item.date }))
    .sort((a, b) => a.cashDate.localeCompare(b.cashDate)
      || Number(b.category === '수입') - Number(a.category === '수입'))
  let balance = plan.balance ?? 0
  let minimum = balance
  let shortage: { date: string; amount: number } | undefined
  const timeline = pending.map((item, index) => {
    balance += item.category === '수입' ? item.amount : -item.amount
    if (pending[index + 1]?.cashDate !== item.cashDate) {
      minimum = Math.min(minimum, balance)
      if (balance < 0 && !shortage) shortage = { date: item.cashDate, amount: -balance }
    }
    return { ...item, balance }
  })
  const days = dayDistance(today, plan.horizon)
  const available = Math.max(0, minimum)
  const ready = plan.balance !== null && days > 0
  return { timeline, past: unsettled.filter(item => !pending.some(projected => projected.id === item.id)), settled: ordered.filter(item => item.settledOn), shortage: plan.balance === null ? undefined : shortage,
    available, days, daily: ready ? Math.floor(available / days) : null }
}
