import { expect, test } from '@playwright/test'
import { monthPlan } from '../src/modules/meta-wallet/plan'

const event = (date: string, category: string, amount: number) => ({ date, category, amount })
const events = [
  event('2026-11-25', '수입', 2400000),
  event('2026-12-10', '상환', 250000), event('2026-12-12', '저축', 300000),
  event('2026-12-15', '고정비', 65000), event('2026-12-20', '필수 지출', 35000), event('2026-12-22', '특수비', 50000),
  event('2026-12-24', '생활비 예약', 30000), event('2026-12-25', '수입', 2400000),
  event('2027-01-10', '상환', 250000),
]
const accounts = [
  { kind: '카드', balance: 3000000, goal: null }, { kind: '대출', balance: null, goal: null },
  { kind: '저축', balance: 1200000, goal: 3000000 }, { kind: '저축', balance: 500000, goal: null },
]

test.describe('메타 월렛 이번 달 돈 계획', () => {
  test('이번 달 일정을 입금·상환·저축·고정으로 나누고 남는 돈을 계산한다', () => {
    const plan = monthPlan(events, accounts, '2026-12', 1200000)
    expect(plan).toMatchObject({ income: 2400000, repay: 250000, save: 300000, fixed: 150000, living: 1200000, free: 500000 })
  })

  test('이 속도로 갚거나 모으면 몇 달 걸리는지 계산한다', () => {
    const plan = monthPlan(events, accounts, '2026-12', null)
    expect(plan.debt).toEqual({ remaining: 3000000, months: 12 })
    expect(plan.savings).toEqual({ balance: 1200000, goal: 3000000, months: 6 })
    expect(plan.free).toBeNull()
  })

  test('이번 달 상환·저축이 없거나 이미 다 모았으면 기간을 내지 않는다', () => {
    const plan = monthPlan([event('2026-12-25', '수입', 100)], [{ kind: '카드', balance: 1000, goal: null }, { kind: '저축', balance: 5000, goal: 3000 }], '2026-12', 0)
    expect(plan.debt).toEqual({ remaining: 1000, months: null })
    expect(plan.savings).toEqual({ balance: 5000, goal: 3000, months: null })
  })

  test('입금이 없으면 남는 돈을 내지 않는다', () => {
    expect(monthPlan([], [], '2026-12', 500000).free).toBeNull()
  })
})
