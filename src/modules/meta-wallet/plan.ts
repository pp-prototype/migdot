type PlanEvent = { date: string; category: string; amount: number }
type Account = { kind: string; balance: number | null; goal: number | null }

const fixedCategories = ['고정비', '필수 지출', '특수비']

/**
 * This calendar month's plan: how this month's income splits into repayment, saving,
 * fixed costs and the living budget, and where the current pace leads.
 */
export function monthPlan(events: PlanEvent[], accounts: Account[], month: string, living: number | null) {
  const inMonth = events.filter(item => item.date.startsWith(month))
  const total = (categories: string[]) => inMonth.filter(item => categories.includes(item.category)).reduce((sum, item) => sum + item.amount, 0)
  const income = total(['수입'])
  const repay = total(['상환'])
  const save = total(['저축'])
  const fixed = total(fixedCategories)

  const remaining = accounts.filter(account => account.kind !== '저축').reduce((sum, account) => sum + (account.balance ?? 0), 0)
  const goals = accounts.filter(account => account.kind === '저축' && account.goal !== null)
  const balance = goals.reduce((sum, account) => sum + (account.balance ?? 0), 0)
  const goal = goals.reduce((sum, account) => sum + (account.goal ?? 0), 0)
  const months = (left: number, pace: number) => left > 0 && pace > 0 ? Math.ceil(left / pace) : null

  return {
    income, repay, save, fixed, living,
    free: income > 0 && living !== null ? income - repay - save - fixed - living : null,
    debt: { remaining, months: months(remaining, repay) },
    savings: { balance, goal, months: months(goal - balance, save) },
  }
}
