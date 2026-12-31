import { expect, test, type Page } from '@playwright/test'
import {
  addDays, addReport, cardBillsDue, choose, confirmTransfer, dueDay, expected, explain, guideOf, missedWeeks, moneyNotice, mustType, needsReason, pendingPayday, playLeft, raiseOffer, requiredOf, setBudgets, sumOf, transferOrder,
  addReview, budgetOffers, crtLines, envelopeId, envelopeMonth, envelopePace, essentialWeek, playFormula, risenBy, weekLines, lastMonth, months, monthSummary, playId, readProgram, spendIds, undoReport, verdictOf, withdraw, budgetAsks, freshAsks, markAsked, monthlyOrder, playAccountAsk, playBasis, type Account, type Balances, type Program, type Role,
} from '../supabase/functions/_shared/money.ts'
import { addItem, canDrop, dropAccount, moveSalary } from '../src/modules/meta-wallet/accounts'
import { sampleProgram, sampleStages } from '../src/modules/meta-wallet/samples'
import { walletView } from '../src/modules/meta-wallet/today'

const DAY = '2026-11-02' // Monday
const at = (day: string) => Date.parse(`${day}T20:00:00+09:00`)
const account = (id: string, role: Role): Account => ({ id, role, name: id })
const opened = (patch: Partial<Program> = {}): Program => {
  const p: Program = {
    version: 3, openedAt: DAY, accounts: [account('f', 'fixed'), account('l', 'food'), account('s', 'save')], salaryAccount: 'f', payday: 25, income: 2_700_000, reportDay: 1,
    // 434,286 a month is 100,000 a week, so R6's numbers stay as they were.
    bills: [{ id: 'rent', name: '월세', amount: 500_000, dom: 5, account: 'f' }], debts: [], budgets: { food: 434_286, date: 0, sink: 0 }, cards: [], play: 0, split: { mode: 'guide', amounts: {} },
    goal: { save: 12_000_000, saveMonths: 12, debtMonths: 12 }, stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0, ...patch,
  }
  return { ...p, play: patch.play ?? guideOf(p).play }
}
/** Every envelope has its account: food l, date d, play p, sink k. */
const envelopesProgram = (patch: Partial<Program> = {}) => opened({ accounts: [account('f', 'fixed'), account('l', 'food'), account('d', 'date'), account('p', 'play'), account('k', 'sink'), account('s', 'save')], ...patch })
const report = (p: Program, day: string, typed: Balances) => addReport(p, { id: day, at: at(day), day, typed })
const pay = (p: Program, day: string, change = {}) => confirmTransfer(p, transferOrder(p, day, change), day, at(day), day)
/**
 * Four measured weeks: 210,000 of living a week, rent paid on the 5th, the first split carried out on the 25th:
 * 162,000 a week for 30 days is 694,300 of living, 500,000 of rent, and 1,505,700 is saved.
 */
function measured(patch: Partial<Program> = {}): Program {
  let p = report(opened(patch), DAY, { f: 500_000, l: 3_000_000, s: 0 })
  p = report(p, '2026-11-09', { l: 2_790_000 })
  p = report(p, '2026-11-16', { l: 2_580_000 })
  p = pay(report(p, '2026-11-23', { l: 2_370_000 }), '2026-11-25')
  const got = p.transfers[0].amounts
  return report(p, '2026-11-30', { f: got.f, l: 2_160_000 + got.l, s: got.s })
}
const big = { goal: { save: 24_000_000, saveMonths: 12, debtMonths: 12 } }
const chosen = (patch: Partial<Program> = {}) => choose(measured(patch), 'period', '2026-11-30', at('2026-11-30') + 1)
/** Weeks after the choice; each number is what living held that Monday, 694,300 of the transfer aside. */
const weeks = (p: Program, lives: number[]) => lives.reduce((q, l, i) => report(q, addDays('2026-12-07', i * 7), { l: l + 694_300 }), p)

test.describe('첫날의 배분', () => {
  const debt = { id: 'a', name: '대출', balance: 5_000_000, rate: 5, min: 310_000, dom: 1, account: 'd' }
  test('월급, 고정비, 빚, 필수 생활비만으로 생활비와 저축을 바로 말한다', () => {
    const p = opened({ bills: [{ id: 'b', name: '월세', amount: 700_000, dom: 5, account: 'f' }], accounts: [...opened().accounts, account('d', 'debt')], debts: [debt], budgets: { food: 543_000, date: 0, sink: 0 } })
    expect(guideOf(p)).toEqual({ fixed: 700_000, dues: 0, debt: 310_000, food: 543_000, date: 0, sink: 0, essential: 543_000, left: 1_147_000, play: 62_000, live: 812_000, rest: 878_000, short: 0 })
  })
  test('개통 때 적은 한 달 필수 생활비를 한 주 금액으로 바꿔도 한 달 금액은 그대로다', () => {
    // 월급 210만, 고정비 48만, 모임비 13만, 대출 납부 30만, 한 달 생활비 80만: 39만이 남아야 한다.
    const p = opened({
      income: 2_100_000, budgets: { food: 800_000, date: 0, sink: 0 }, accounts: [...opened().accounts, account('d', 'debt')],
      bills: [{ id: 'b', name: '고정비', amount: 480_000, dom: 5, account: 'f' }, { id: 'c', name: '모임', amount: 130_000, dom: 3, account: 'f', dues: true }],
      debts: [{ ...debt, balance: 7_000_000, min: 300_000 }],
    })
    expect(guideOf(p)).toMatchObject({ essential: 800_000, short: 0 })
    for (const monthly of [1000, 543_000, 800_000, 1_234_000, 99_999_000]) expect(guideOf(opened({ budgets: { food: monthly, date: 0, sink: 0 } })).essential).toBe(monthly)
  })

  test('모임 회비는 빚도 저축도 아니게 따로 뗀다', () => {
    const p = addItem(opened(), 'dues', { id: 'c', name: '계모임', amount: 50_000, dom: 3 })
    expect(p.accounts).toEqual(opened().accounts)
    expect(p.bills.at(-1)).toMatchObject({ account: 'f', dues: true })
    expect(guideOf(p)).toMatchObject({ fixed: 500_000, dues: 50_000, debt: 0, rest: guideOf(opened()).rest - 50_000 })
  })
  test('놀 돈은 남는 돈의 절반을 넘지 않고, 월급이 모자라면 모자란 돈을 말한다', () => {
    expect(guideOf(opened({ income: 1_034_000 }))).toMatchObject({ play: 11_000, short: 0 })
    expect(guideOf(opened({ income: 900_000 }))).toMatchObject({ play: 0, rest: 0, short: 34_000 })
  })
  test('놀 돈은 남는 돈의 절반, 월급의 10%까지이고 식을 보인다', () => {
    const p = opened({ income: 3_000_000, budgets: { food: 600_000, date: 300_000, sink: 150_000 } })
    // 3,000,000 − 500,000(월세) − 600,000 − 300,000 − 150,000 = 1,450,000. 10% 300,000 < 725,000
    expect(playFormula(p)).toMatchObject({ left: 1_450_000, play: 300_000, save: 1_150_000 })
    expect(guideOf(p).play).toBe(69_000) // 300,000 × 7 / 30.4, 1000원 내림
    // The same formula with a payday's own amounts: 31 days of 69,000 a week is 305,600 of play money.
    const e = envelopesProgram({ income: 3_000_000, budgets: { food: 608_000, date: 304_000, sink: 152_000 }, play: 69_000 })
    expect(playFormula(e, transferOrder(e, '2026-12-25'))).toMatchObject({ income: 3_000_000, fixed: 500_000, food: 620_000, date: 310_000, sink: 155_000, left: 1_415_000, play: 305_600, save: 1_109_400 })
  })
  test('내 배분은 그대로 지시하고, 월급이 달라지면 저축에서 먼저 맞춘다', () => {
    const own = { mode: 'own' as const, amounts: { f: 500_000, l: 900_000, s: 1_300_000 } }
    const p = chosen()
    expect(transferOrder(p, '2026-12-25', { split: own })).toMatchObject({ amounts: own.amounts, play: 103_000, cut: false, short: 0 })
    expect(transferOrder(p, '2026-12-25', { split: own, income: 2_500_000 }).amounts).toEqual({ f: 500_000, l: 900_000, s: 1_100_000 })
    expect(transferOrder(p, '2026-12-25', { split: own, income: 3_000_000 }).amounts.s).toBe(1_600_000)
    expect(transferOrder(p, '2026-12-25', { split: own, income: 1_200_000 })).toMatchObject({ amounts: { f: 500_000, l: 700_000, s: 0 }, cut: true, short: 0 })
    expect(pay(p, '2026-12-25', { split: own, income: 2_500_000 }).split).toEqual(own)
    expect(requiredOf(p)).toEqual({ f: 500_000, l: 912_000 - 478_000, s: 0 })
  })
  test('통장을 더하고 빼도 고정비와 빚은 갈 곳이 있다', () => {
    let p: Program = { ...opened(), accounts: [...opened().accounts, account('f2', 'fixed')] }
    p = { ...p, bills: p.bills.map(b => ({ ...b, account: 'f2' })) }
    expect(canDrop(p, p.accounts[0])).toBe(false) // The salary arrives there.
    expect(canDrop(p, p.accounts[1])).toBe(false)
    expect(canDrop(p, p.accounts[2])).toBe(false)
    const dropped = dropAccount(p, 'f2', true)
    expect(dropped.bills[0].account).toBe('f')
    expect(dropped.accounts.find(a => a.id === 'f2')).toMatchObject({ closed: true })
  })
})

test.describe('봉투 모형', () => {
  test('v2 기록은 생활비를 식비로, 모임 통장을 회비로 옮겨 연다', () => {
    const v2 = {
      version: 2, openedAt: DAY, essential: 100_000, play: 50_000, salaryAccount: 'f', payday: 25, income: 2_700_000, reportDay: 1,
      accounts: [{ id: 'f', name: '월급', role: 'fixed' }, { id: 'l', name: '생활비', role: 'live' }, { id: 'p', name: '데이트', role: 'play' }, { id: 'c', name: '모임', role: 'club' }, { id: 's', name: '저축', role: 'save' }],
      bills: [{ id: 'club', name: '동호회', amount: 30_000, dom: 10, account: 'c' }], debts: [],
      reports: [{ id: 'r', at: at(DAY), day: DAY, closing: true, balances: { l: 1 }, planned: {}, checked: ['l'], full: false, over: 0, missing: [], reason: '', debtLeft: 0, card: 20_000 }],
      transfers: [], withdrawals: [], split: { mode: 'own', amounts: { f: 500_000, c: 30_000 } }, goal: { save: 1, saveMonths: 1, debtMonths: 1 }, stage: 0, passes: [], choice: null, raiseAsked: 0,
    }
    const p = readProgram({ program: v2 })!
    expect(p.version).toBe(3)
    expect(p.accounts.map(a => [a.id, a.role, !!a.closed])).toEqual([['f', 'fixed', false], ['l', 'food', false], ['p', 'play', false], ['c', 'fixed', true], ['s', 'save', false]])
    expect(p.bills[0]).toMatchObject({ account: 'f', dues: true })
    expect(p.budgets).toEqual({ food: 434_000, date: 0, sink: 0 }) // 100,000 × 30.4 / 7, in thousands.
    expect(p.reports[0].card).toEqual({ food: 20_000 })
    expect(p.cards).toEqual([])
    expect(p).not.toHaveProperty('essential')
    // The dues still leave the salary account, so the user's own amount for the club account goes there.
    expect(p.split.amounts).toEqual({ f: 530_000 })
    expect(readProgram({ program: p })).toBe(p)
    expect(readProgram({ program: { version: 1 } })).toBeNull()
  })
  test('봉투 통장과 판정 통장', () => {
    const p = opened({ accounts: [account('f', 'fixed'), account('l', 'food'), account('d', 'date'), account('p', 'play'), account('k', 'sink'), account('s', 'save')] })
    expect(envelopeId(p, 'date')).toBe('d')
    expect(envelopeId(opened(), 'date')).toBeNull()
    expect(spendIds(p)).toEqual(['p'])
    expect(spendIds(opened())).toEqual(['l'])
    expect(spendIds(opened({ accounts: [...opened().accounts, account('d', 'date')] }))).toEqual(['l', 'd'])
    expect(essentialWeek(opened({ budgets: { food: 434_286, date: 0, sink: 0 } }))).toBe(100_000)
  })
})

test.describe('측정과 판정', () => {
  test('총액의 변화에서 월급과 고정비를 빼면 생활비가 남고, 꿈과의 차이를 셋으로 답한다', () => {
    const v = verdictOf(measured(big))
    expect(v).toMatchObject({ essential: 100_000, play: 110_000, living: 912_000, surplus: 1_288_000, need: 2_000_000, gap: 712_000, leaked: false })
    expect(v.period).toEqual({ months: 19 })
    expect(v.amount).toEqual({ save: 15_450_000 })
    expect(v.cut).toBeNull() // 164,000 a week would have to go, and only 110,000 is play money.
    expect(v.deadline).toBe('2026-12-07')
  })
  test('고른 답만 계획을 바꾸고, 새지 않은 고정비 단계는 건너뛴다', () => {
    expect(chosen(big)).toMatchObject({ goal: { save: 24_000_000, saveMonths: 19 }, play: 110_000, stage: 2 })
    expect(choose(measured(big), 'amount', '2026-11-30', 1).goal).toMatchObject({ save: 15_450_000, saveMonths: 12 })
    const near = measured({ goal: { save: 16_800_000, saveMonths: 12, debtMonths: 12 } })
    expect(choose(near, 'living', '2026-11-30', 1)).toMatchObject({ play: 84_000, goal: { save: 16_800_000, saveMonths: 12 } })
    expect(chosen().passes.map(p => [p.stage, p.skipped])).toEqual([[0, false], [1, true]])
  })
  test('고정비보다 적게 남은 월급 통장은 1단계부터 시작한다', () => {
    const p = measured()
    const leaked = { ...p, reports: p.reports.map((r, i) => (i ? r : { ...r, balances: { ...r.balances, f: 300_000 } })) }
    expect(choose(leaked, 'period', '2026-11-30', 1).stage).toBe(1)
  })
  test('측정하는 동안에는 넘겨도 깎거나 묻지 않고, 내 배분은 원하면 그대로 남는다', () => {
    const p = measured()
    expect(p.reports.every(r => r.over === 0 && !needsReason(r))).toBe(true)
    expect(p.reports[1].planned.l).toBe(2_838_000) // 162,000 planned, 210,000 spent: printed, not judged.
    const own = { mode: 'own' as const, amounts: { f: 500_000, l: 694_300, s: 1_505_700 } }
    const mine = measured({ split: own, play: 62_000 })
    expect(verdictOf(mine)).toMatchObject({ living: 912_000, advice: 'keep' })
    expect(choose(mine, 'keep', '2026-11-30', 1)).toMatchObject({ split: own, budgets: mine.budgets, stage: 2 })
    expect(choose(mine, 'keep', '2026-11-30', 1)).not.toHaveProperty('essential')
    expect(choose(mine, 'period', '2026-11-30', 1).split.mode).toBe('guide')
  })
  test('확인하지 않은 월급날도 지나면 들어온 돈으로 센다', () => {
    let p = report(opened(), DAY, { f: 500_000, l: 3_000_000, s: 0 })
    for (const [day, l] of [['2026-11-09', 2_790_000], ['2026-11-16', 2_580_000], ['2026-11-23', 2_370_000]] as const) p = report(p, day, { l })
    p = report(p, '2026-11-30', { f: 2_700_000, l: 2_160_000, s: 0 })
    expect(verdictOf(p).living).toBe(912_000)
  })
  test('남는 돈이 없으면 꿈을 미루고 놀 돈으로 적자를 막는다', () => {
    const v = verdictOf(measured({ income: 1_300_000 }))
    expect(v.surplus).toBe(-112_000)
    expect(v.period).toBeNull()
    expect(v.advice).toBe('stop')
    expect(v.stop).toEqual({ play: 84_000 })
  })
})

test.describe('한 주의 보고', () => {
  test('넘긴 돈은 이유를 묻고 다음 주 놀 돈에서 한 번만 뺀다', () => {
    let p = weeks(chosen(), [1_900_000])
    expect(p.reports.at(-1)).toMatchObject({ over: 50_000, closing: true })
    expect(needsReason(p.reports.at(-1)!)).toBe(true)
    p = explain(p, p.reports.at(-1)!.id, '친구 생일')
    expect(needsReason(p.reports.at(-1)!)).toBe(false)
    expect(playLeft(p)).toBe(60_000)
    p = report(p, '2026-12-14', { l: 2_434_300 })
    expect(p.reports.at(-1)!.over).toBe(0)
    expect(playLeft(p)).toBe(110_000)
  })
  test('주 중간의 보고는 잔액만 새로 하고 판정하지 않는다', () => {
    const p = report(weeks(chosen(), [1_950_000]), '2026-12-09', { l: 2_394_300 })
    expect(p.reports.at(-1)).toMatchObject({ closing: false, over: 0 })
    expect(playLeft(p)).toBe(0)
    expect(dueDay(p)).toBe('2026-12-14')
  })
  test('생활비만 찍으면 나머지는 계획대로 채우고, 확인한 통장과 구별한다', () => {
    const p = weeks(chosen(), [1_950_000])
    expect(p.reports.at(-1)).toMatchObject({ balances: { f: 0, l: 2_644_300, s: 1_505_700 }, checked: ['l'], full: false, missing: [] })
    expect(mustType(p, '2026-12-14')).toEqual(['l'])
    expect(mustType(pay(p, '2026-12-25'), '2026-12-28')).toEqual(['l', 'f', 's'])
    expect(mustType(opened(), DAY)).toEqual(['l', 'f', 's'])
    expect(mustType({ ...p, accounts: [...p.accounts, account('s2', 'save')] }, '2026-12-14')).toEqual(['l', 's2'])
  })
  test('신고 없이 줄어든 저축은 따로 묻고, 신고한 돈은 묻지 않고 그 통장에 다시 채운다', () => {
    const start = weeks(chosen(), [1_950_000])
    const silent = report(start, '2026-12-14', { l: 2_434_300, s: 1_205_700 })
    expect(silent.reports.at(-1)!.missing).toEqual([{ account: 's', amount: 300_000 }])
    const told = withdraw(start, { id: 'w', at: at('2026-12-08'), day: '2026-12-08', account: 's', amount: 300_000, reason: '병원비' })
    expect(told.withdrawals[0].refillOn).toBe('2026-12-25')
    expect(expected(told, 's', '2026-12-14')).toBe(1_205_700)
    expect(report(told, '2026-12-14', { l: 2_434_300, s: 1_205_700 }).reports.at(-1)!.missing).toEqual([])
    const two = { ...told, accounts: [account('s0', 'save'), ...told.accounts] }
    expect(transferOrder(two, '2026-12-25').amounts).toMatchObject({ s: 300_000, s0: 970_000 })
  })
  test('4주를 지키면 승인하고, 한 주를 넘기면 다시 세며, 오늘 보고를 고치면 승인도 되돌린다', () => {
    const kept = weeks(chosen(), [1_950_000, 1_740_000, 1_530_000, 1_320_000])
    expect(kept).toMatchObject({ stage: 4 }) // No debt: stage 3 has nothing to do.
    expect(kept.passes.slice(-2).map(p => [p.stage, p.skipped])).toEqual([[2, false], [3, true]])
    expect(undoReport(kept, '2026-12-28')).toMatchObject({ stage: 2, passes: { length: 2 }, reports: { length: 8 } })
    expect(undoReport(kept, '2026-12-29')).toBeNull()
    expect(weeks(chosen(), [1_950_000, 1_740_000, 1_400_000, 1_320_000]).stage).toBe(2)
  })
  test('몇 주를 놓쳐도 한 번의 보고로 이어진다', () => {
    const p = weeks(chosen(), [1_950_000])
    expect(missedWeeks(p, '2026-12-20')).toBe(0)
    expect(missedWeeks(p, '2026-12-29')).toBe(2)
    const back = report(p, '2026-12-28', { l: 2_014_300 })
    expect(back.reports.at(-1)!.over).toBe(0)
    expect(missedWeeks(back, '2026-12-28')).toBe(0)
  })
})

test.describe('월급날의 이체', () => {
  const debts = [{ id: 'low', name: '학자금', balance: 5_000_000, rate: 4, min: 100_000, dom: 10, account: 'd' }, { id: 'high', name: '카드론', balance: 3_000_000, rate: 14, min: 100_000, dom: 10, account: 'd' }]
  /** Nothing saved yet, two debts in one account. */
  const owing = () => { const p = chosen(); return { ...p, accounts: [...p.accounts, account('d', 'debt')], debts, reports: p.reports.map(r => ({ ...r, balances: { ...r.balances, s: 0, d: 200_000 } })) } }
  test('고정비, 생활비, 저축 순서로 나누고 한 번만 지시한다', () => {
    const p = chosen()
    expect(pendingPayday(p, '2026-12-24')).toBeNull()
    expect(pendingPayday(p, '2026-12-27')).toBe('2026-12-25')
    const o = transferOrder(p, '2026-12-25')
    expect(o).toMatchObject({ days: 31, amounts: { f: 500_000, l: 930_000, s: 1_270_000 }, short: 0, cut: false })
    expect(pendingPayday(confirmTransfer(p, o, 't', at('2026-12-25'), '2026-12-25'), '2026-12-27')).toBeNull()
  })
  test('작은 비상금을 먼저 채우고, 금리가 가장 높은 빚을 더 갚는다', () => {
    const p = owing()
    const o = transferOrder(p, '2026-12-25')
    expect(o).toMatchObject({ amounts: { f: 500_000, l: 930_000, d: 850_000, s: 420_000 }, extraDebt: 650_000, saveFor: 'buffer' })
    const paid = confirmTransfer(p, o, 't', at('2026-12-25'), '2026-12-25')
    expect(paid.debts.map(d => d.balance)).toEqual([4_916_667, 2_285_000])
    // The part on top left the account the same day.
    expect(expected(paid, 'd', '2026-12-26')).toBe(200_000)
    const own = { mode: 'own' as const, amounts: { f: 500_000, l: 900_000, d: 500_000, s: 800_000 } }
    expect(transferOrder(p, '2026-12-25', { split: own })).toMatchObject({ amounts: own.amounts, paid: { high: 400_000, low: 100_000 }, extraDebt: 300_000 })
  })
  test('월급날 봉투 통장마다 예산을 넣는다', () => {
    const p = envelopesProgram({ budgets: { food: 608_000, date: 304_000, sink: 152_000 } })
    // 12/25 → 1/25는 31일: 608,000 × 31/30.4 = 620,000
    expect(transferOrder(p, '2026-12-25').amounts).toMatchObject({ l: 620_000, d: 310_000, k: 155_000 })
    // Without a play account its share goes to food (R6): 62,000 a week for 31 days is 274,600.
    const plain = opened({ accounts: [account('f', 'fixed'), account('l', 'food'), account('d', 'date'), account('s', 'save')], budgets: { food: 608_000, date: 304_000, sink: 0 }, play: 62_000 })
    expect(transferOrder(plain, '2026-12-25').amounts).toMatchObject({ l: 620_000 + 274_600, d: 310_000 })
  })
  test('월급이 모자라면 놀 돈부터 줄이고, 그래도 모자라면 모자란 돈을 말한다', () => {
    expect(transferOrder(chosen(), '2026-12-25', { income: 1_000_000 })).toMatchObject({ play: 12_000, cut: true, short: 0 })
    expect(transferOrder(chosen(), '2026-12-25', { income: 700_000 })).toMatchObject({ play: 0, short: 242_900 })
  })
  test('어떤 월급이든 나눈 돈의 합은 들어온 돈과 모자란 돈의 합과 같다', () => {
    const own = { mode: 'own' as const, amounts: { f: 500_000, l: 900_000, d: 500_000, s: 800_000 } }
    const taken = withdraw(owing(), { id: 'w', at: at('2026-12-08'), day: '2026-12-08', account: 'f', amount: 90_000, reason: '수리' })
    for (const p of [chosen(), owing(), { ...owing(), stage: 5 as const }, { ...owing(), split: own }, taken, { ...taken, split: own }]) for (let income = 0; income <= 6_000_000; income += 370_000) {
      const o = transferOrder(p, '2026-12-25', { income })
      expect(sumOf(o.amounts), `${income}`).toBe(income + o.short)
      expect(Math.min(...Object.values(o.amounts)), `${income}`).toBeGreaterThanOrEqual(0)
    }
  })
  test('이체 지시서의 놀 돈 식은 되돌림과 내 배분의 나머지까지 더해 월급과 같다', () => {
    const adds = (f: ReturnType<typeof playFormula>) => f.fixed + f.dues + f.debt + f.extra + f.food + f.date + f.sink + f.play + f.refill + f.other + f.save
    // 90,000 taken from the salary account goes back there; savings get only what the order sends them.
    const taken = withdraw(owing(), { id: 'w', at: at('2026-12-08'), day: '2026-12-08', account: 'f', amount: 90_000, reason: '수리' })
    const o = transferOrder(taken, '2026-12-25')
    const f = playFormula(taken, o)
    expect(f).toMatchObject({ refill: 90_000, other: 0, save: o.amounts.s })
    expect(adds(f)).toBe(f.income)
    // My own split puts 100,000 above the rent in the salary account: that is not saved.
    const own = { ...owing(), split: { mode: 'own' as const, amounts: { f: 600_000, l: 900_000, d: 500_000, s: 700_000 } } }
    const g = playFormula(own, transferOrder(own, '2026-12-25'))
    expect(g).toMatchObject({ refill: 0, other: 100_000, save: 700_000 })
    expect(g.debt + g.extra).toBe(500_000)
    expect(adds(g)).toBe(g.income)
  })
  test('더 갚는 돈은 정해진 돈이 아니라 따로 센다', () => {
    const p = owing()
    const o = transferOrder(p, '2026-12-25')
    expect(o.extraDebt).toBeGreaterThan(0)
    const f = playFormula(p, o)
    // Fixed money is the monthly payments only; the extra repayment is its own line, and the lines still add up to the salary.
    expect(f.debt).toBe(debts.reduce((sum, d) => sum + Math.min(d.min, d.balance), 0))
    expect(f.extra).toBe(o.extraDebt)
    expect(f.left).toBe(f.income - f.fixed - f.dues - f.debt - f.food - f.date - f.sink)
    expect(f.fixed + f.dues + f.debt + f.extra + f.food + f.date + f.sink + f.play + f.refill + f.other + f.save).toBe(f.income)
    expect(playFormula(p).extra).toBe(0)
  })
  test('마지막 단계에서는 월급날 세 번마다 저축 10% 인상을 한 번 묻는다', () => {
    let p: Program = { ...chosen(), stage: 5 }
    for (const day of ['2026-12-25', '2027-01-25', '2027-02-25']) { expect(raiseOffer(p)).toBeNull(); p = confirmTransfer(p, transferOrder(p, day), day, at(day), day) }
    expect(raiseOffer(p)).toBeLessThan(110_000)
    expect(raiseOffer({ ...p, raiseAsked: 4 })).toBeNull()
  })
})

/**
 * After the 12/25 payday: food l 400,000, date d 200,000, play p 300,000, and 70,000 of play money a week.
 * The 12/21 closing report sees the envelopes empty and the transfer fills them, so 12/28 closes the week.
 */
function envelopes(): Program {
  const chose = at('2026-11-30')
  let p = opened({
    accounts: [account('f', 'fixed'), account('l', 'food'), account('d', 'date'), account('p', 'play'), account('s', 'save')], play: 70_000,
    choice: { kind: 'period', day: '2026-11-30' }, stage: 2, passes: [{ stage: 0, day: '2026-11-30', at: chose, skipped: false }],
  })
  p = report(p, '2026-12-21', { f: 500_000, l: 0, d: 0, p: 0, s: 1_000_000 })
  const order = { ...transferOrder(p, '2026-12-25'), amounts: { f: 500_000, l: 400_000, d: 200_000, p: 300_000, s: 1_300_000 }, extras: {}, play: 70_000 }
  return confirmTransfer(p, order, '2026-12-25', at('2026-12-25'), '2026-12-25')
}
const q = envelopes()

test.describe('봉투의 한 주', () => {
  const withPlay = (p: Program): Program => ({ ...p, accounts: [...p.accounts, account('p', 'play')] })
  test('봉투마다 줄어든 만큼이 쓴 돈이고, 놀 돈 통장만 판정한다', () => {
    const r = report(q, '2026-12-28', { l: 350_000, d: 180_000, p: 210_000 }).reports.at(-1)!
    expect(r.spent).toEqual({ food: 50_000, date: 20_000, play: 90_000 })
    expect(r.over).toBe(20_000)
  })
  test('옮긴 돈은 쓴 돈이 아니다', () => {
    // 데이트 → 식비 50,000, 식비에서 30,000 사용
    expect(risenBy(q, { l: 420_000, d: 150_000, p: 300_000 }, '2026-12-28')).toEqual([{ account: 'l', amount: 20_000 }])
    const r = addReport(q, { id: 'm', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 420_000, d: 150_000, p: 300_000 }, moves: [{ from: 'd', to: 'l', amount: 50_000 }] }).reports.at(-1)!
    expect(r.spent).toMatchObject({ food: 30_000, date: 0 })
    expect(r.moves).toEqual([{ from: 'd', to: 'l', amount: 50_000 }])
  })
  test('옮긴 돈 아님을 고르면 늘어난 돈은 쓴 돈에서만 빠진다', () => {
    const r = addReport(q, { id: 'i', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 410_000, d: 200_000, p: 300_000 }, moves: [{ from: null, to: 'l', amount: 10_000 }] }).reports.at(-1)!
    expect(r.spent!.food).toBe(0)
  })
  test('카드로 쓴 돈은 그 봉투의 쓴 돈에 더한다', () => {
    const r = addReport(q, { id: 'c', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { date: 40_000 } }).reports.at(-1)!
    expect(r.spent).toMatchObject({ food: 0, date: 40_000, play: 0 })
  })
  test('두 주를 놓친 뒤의 보고는 놀 돈을 한 주 몫으로 본다', () => {
    const r = report(q, '2027-01-11', { l: 300_000, d: 150_000, p: 160_000 }).reports.at(-1)!
    expect(r.spent!.play).toBe(140_000)
    expect(r.over).toBe(70_000)
  })
  test('놀 돈 통장이 없으면 R6처럼 식비 통장에서 필수를 뺀 나머지로 판정한다', () => {
    expect(weeks(chosen(), [1_900_000]).reports.at(-1)!.over).toBe(50_000)
  })
  test('주간 보고는 봉투만 묻는다', () => {
    expect(mustType(report(q, '2026-12-28', { l: 1, d: 1, p: 1, f: 500_000, s: 0 }), '2027-01-04')).toEqual(['l', 'd', 'p'])
  })
  test('봉투마다 남은 돈과 하루 쓸 돈을 말하고, 놀 돈은 다음 보고까지 나눈다', () => {
    const p = report(q, '2026-12-28', { l: 350_000, d: 180_000, p: 210_000 })
    expect(envelopePace(p, '2026-12-28')).toEqual([
      { envelope: 'food', account: 'l', left: 350_000, days: 28, daily: 12_500 },
      { envelope: 'date', account: 'd', left: 180_000, days: 28, daily: 6_400 },
      // 70,000 less the 20,000 that went over, until the 1/4 report.
      { envelope: 'play', account: 'p', left: 50_000, days: 7, daily: 7_100 },
    ])
    expect(playLeft(p)).toBe(50_000)
    expect(playLeft(report(p, '2026-12-31', { l: 300_000, d: 180_000, p: 190_000 }))).toBe(30_000)
  })
  test('놀 돈 통장이 있으면 월급날 지시를 필수와 놀 돈으로 나눈다', () => {
    expect(transferOrder(withPlay(chosen()), '2026-12-25').amounts).toEqual({ f: 500_000, l: 442_900, p: 487_100, s: 1_270_000 })
  })
  test('측정 중에 놀 돈 통장을 더해도 생활비는 두 통장의 합으로 잰다', () => {
    const plain = measured()
    const split = measured({ accounts: [account('f', 'fixed'), account('l', 'food'), account('p', 'play'), account('s', 'save')] })
    expect(split.transfers[0].amounts.p).toBeGreaterThan(0)
    expect(verdictOf(split)).toEqual(verdictOf(plain))
  })
  test('놀 돈 통장도 매번 찍는다', () => {
    const p = pay(withPlay(chosen()), '2026-12-25')
    expect(mustType(p, '2026-12-28')).toEqual(['l', 'p', 'f', 's'])
    const next = report(p, '2026-12-28', { l: 412_900, p: 457_100, f: 500_000, s: 2_775_700 })
    expect(mustType(next, '2027-01-04')).toEqual(['l', 'p'])
  })
  test('뺀 놀 돈 통장은 판정에서 빠진다', () => {
    const p = withPlay(chosen())
    expect(playId(p)).toBe('p')
    const closed = { ...p, accounts: p.accounts.map(a => (a.id === 'p' ? { ...a, closed: true } : a)) }
    expect(playId(closed)).toBeNull()
    expect(spendIds(closed)).toEqual(['l'])
    expect(transferOrder(closed, '2026-12-25').amounts).toEqual({ f: 500_000, l: 930_000, s: 1_270_000 })
  })
})

test.describe('월 결산', () => {
  /** December: one week over with a reason, a withdrawal, a week paid partly by card, then the payday. */
  const december = () => {
    let p = explain(weeks(chosen(), [1_900_000]), '2026-12-07', '친구 생일')
    p = withdraw(p, { id: 'w', at: at('2026-12-10'), day: '2026-12-10', account: 's', amount: 100_000, reason: '병원비' })
    return addReport(p, { id: '2026-12-14', at: at('2026-12-14'), day: '2026-12-14', typed: { l: 1_740_000 + 694_300 }, card: { food: 30_000 } })
  }
  test('결산 기간은 월급날 이체로 나뉜다', () => {
    expect(months(pay(december(), '2026-12-25')).map(m => m.payday)).toEqual(['2026-11-25', '2026-12-25', null])
  })
  test('한 달의 보고, 넘긴 주, 카드, 인출, 이유를 모은다', () => {
    const p = pay(december(), '2026-12-25')
    const m = monthSummary(p, months(p)[1], '2026-12-26')
    expect(m).toMatchObject({ reports: 3, overWeeks: 1, keptWeeks: 1, over: 50_000, card: 30_000, judged: true,
      reasons: [{ day: '2026-12-07', text: '친구 생일' }, { day: '2026-12-10', text: 's: 병원비' }] })
    expect(m.withdrawals).toHaveLength(1)
  })
  test('측정 기간의 결산은 판정하지 않는다', () => {
    const p = pay(december(), '2026-12-25')
    expect(monthSummary(p, months(p)[0], '2026-12-26')).toMatchObject({ judged: false, overWeeks: 0, reports: 4 })
  })
  test('보고 없는 달의 결산', () => {
    const p = pay(pay(december(), '2026-12-25'), '2027-01-25')
    const m = months(p)[2]
    expect(monthSummary(p, m, '2027-01-26').reports).toBe(0)
    const lines = crtLines(p, m, '2027-01-26')
    expect(lines).toContain('보고 0번 · 놓친 주 4')
    expect(lines.every(line => line.trim() !== '')).toBe(true)
  })
  test('측정이 끝난 뒤 보고 없는 달은 측정 중이라고 하지 않는다', () => {
    const p = pay(pay(december(), '2026-12-25'), '2027-01-25')
    const lines = crtLines(p, months(p)[2], '2027-01-26')
    expect(lines).toContain('놀 돈 지킨 주 0 · 넘긴 주 0')
    expect(lines.some(line => line.startsWith('측정 중'))).toBe(false)
  })
  test('이체 전의 결산도 마지막 보고 뒤의 인출을 넣는다', () => {
    const p = withdraw(december(), { id: 'w2', at: at('2026-12-20'), day: '2026-12-20', account: 's', amount: 50_000, reason: '안경' })
    const before = monthSummary(p, lastMonth(p, '2026-12-26')!, '2026-12-26')
    const after = pay(p, '2026-12-25')
    expect(before.withdrawals.map(w => w.id)).toEqual(['w', 'w2'])
    expect(before.reasons).toEqual(monthSummary(after, months(after)[1], '2026-12-26').reasons)
  })
  test('지난 결산은 그 달의 단계를 찍고, 계획이 없던 달의 모은 돈은 찍지 않는다', () => {
    const p = pay(december(), '2026-12-25')
    const first = crtLines(p, months(p)[0], '2027-03-01')
    expect(first).toContain('0단계 측정')
    expect(first.some(line => line.startsWith('이번 달 모은 돈'))).toBe(false)
    expect(crtLines(p, months(p)[1], '2027-03-01')).toContain('2단계 놀 돈')
  })
  test('같은 월급날 review는 하나', () => {
    const p = addReview(addReview(december(), { payday: '2026-12-25', at: 1, note: '금요일마다 넘긴다' }), { payday: '2026-12-25', at: 2, note: '다른 말' })
    expect(p.reviews).toEqual([{ payday: '2026-12-25', at: 1, note: '금요일마다 넘긴다' }])
  })
  test('CRT 줄은 결산 순서대로', () => {
    const p = pay(december(), '2026-12-25')
    const lines = crtLines(p, months(p)[1], '2026-12-26')
    expect(lines[0]).toBe('12월 25일 월급날 결산')
    // 11/30 210,000, 12/7 260,000, 12/14 160,000 and 30,000 by card. Without a play account the 11/25 transfer's 694,300 is all in food, and the play week line stays.
    for (const line of ['보고 3번 · 놓친 주 0', '놀 돈 지킨 주 1 · 넘긴 주 1 (합 50,000원)', '식비 예산 694,300원 · 씀 660,000원 · 평균 없음 · -34,300원', 's 통장에서 뺀 돈 100,000원', '12/7  친구 생일', '12/10  s: 병원비'])
      expect(lines).toContain(line)
    expect(lines).not.toContain('카드로 쓴 생활비 30,000원')
    expect(lines.indexOf('12/7  친구 생일')).toBeLessThan(lines.indexOf('12/10  s: 병원비'))
    const reviewed = addReview(p, { payday: '2026-12-25', at: 1, note: '금요일마다 넘긴다' })
    expect(crtLines(reviewed, months(reviewed)[2], '2026-12-26')).toContain('지난달에 알게 된 것: 금요일마다 넘긴다')
  })
  test('봉투를 세기 전의 달은 지금처럼 찍는다', () => {
    const p = pay(december(), '2026-12-25')
    const old = { ...p, reports: p.reports.map(r => ({ ...r, spent: undefined })) }
    const lines = crtLines(old, months(old)[1], '2026-12-26')
    for (const line of ['놀 돈 지킨 주 1 · 넘긴 주 1 (합 50,000원)', '카드로 쓴 생활비 30,000원']) expect(lines).toContain(line)
    expect(lines.some(line => line.startsWith('식비 예산'))).toBe(false)
    expect(envelopeMonth(old, months(old)[1])).toEqual([])
  })
  test('지난 달 결산은 이체 전에도 본다', () => {
    expect(lastMonth(december(), '2026-12-26')?.payday).toBe('2026-12-25')
    expect(lastMonth(pay(december(), '2026-12-25'), '2026-12-26')?.payday).toBe('2026-12-25')
  })
})

/**
 * Months closed by envelope: the 12/21 opening report (food l 300,000, nothing else in the envelopes), then on each 25th the own split
 * (l 600,000, d 300,000, p 300,000) and one report 20 days later. Food spent the given amounts; date 250,000 in the first month and 300,000 after;
 * play nothing. In the first month 50,000 moved from date to food and the card bill of 42,000 left food:
 * l = 300,000 + 600,000 + 50,000 − 42,000 − 680,000 = 228,000, and spent = 300,000 + 600,000 − 228,000 + 50,000 − 42,000 = 680,000.
 * The next payday closes each month, so months(p)[1] is the first one counted by envelope; months(p)[0] holds the opening report only.
 */
function monthsOf(n: number, spentFood: number[]): Program {
  const amounts = { f: 500_000, l: 600_000, d: 300_000, p: 300_000, s: 1_000_000 }
  let p = opened({
    accounts: [account('f', 'fixed'), account('l', 'food'), account('d', 'date'), account('p', 'play'), account('s', 'save')], budgets: { food: 600_000, date: 300_000, sink: 0 }, play: 70_000,
    cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }], split: { mode: 'own', amounts },
    choice: { kind: 'keep', day: '2026-12-20' }, stage: 2, passes: [{ stage: 0, day: '2026-12-20', at: at('2026-12-20'), skipped: false }],
  })
  p = report(p, '2026-12-21', { f: 500_000, l: 300_000, d: 0, p: 0, s: 0 })
  const paydays = ['2026-12-25', '2027-01-25', '2027-02-25', '2027-03-25']
  let l = 300_000
  p = pay(p, paydays[0])
  for (let k = 0; k < n; k++) {
    const payday = paydays[k]
    const first = k === 0
    l += 600_000 + (first ? 50_000 - 42_000 : 0) - spentFood[k]
    const day = addDays(payday, 20)
    p = addReport(p, { id: day, at: at(day), day, typed: { l, d: 0, p: 300_000 * (k + 1) },
      ...(first ? { moves: [{ from: 'd', to: 'l', amount: 50_000 }], cardBills: [{ card: 'k', amount: 42_000 }] } : {}) })
    p = pay(p, paydays[k + 1])
  }
  return p
}

test.describe('봉투 결산', () => {
  const today = '2027-01-26'
  const p1 = monthsOf(1, [680_000])
  // Food 680,000, 650,000 and 680,000: 670,000 on average against 600,000, more than a tenth apart. Date 250,000, 300,000, 300,000: 283,000, close enough.
  const p3 = monthsOf(3, [680_000, 650_000, 680_000])
  const q2 = report(q, '2026-12-28', { l: 350_000, d: 180_000, p: 210_000 })
  test('결산은 봉투마다 예산·쓴 돈·차이를 찍고, 평균은 세 달부터 낸다', () => {
    const rows = envelopeMonth(p1, months(p1)[1])
    expect(rows.find(r => r.envelope === 'food')).toMatchObject({ budget: 600_000, spent: 680_000, average: null, diff: 80_000 })
    expect(rows.map(r => r.envelope)).toEqual(['food', 'date', 'play'])
    expect(envelopeMonth(p1, months(p1)[0])).toEqual([])
    expect(envelopeMonth(p3, months(p3)[3]).find(r => r.envelope === 'date')).toMatchObject({ budget: 300_000, spent: 300_000, average: 283_000, diff: 0 })
    expect(budgetOffers(p1, today)).toEqual([])
    expect(budgetOffers(p3, today)).toEqual([{ envelope: 'food', budget: 600_000, average: 670_000 }])
  })
  test('CRT 결산에 옮긴 돈과 카드값이 찍힌다', () => {
    expect(crtLines(p1, months(p1)[1], today)).toEqual(expect.arrayContaining(['데이트비 → 식비 50,000원', '카드값 42,000원 (식비 통장에서)']))
    expect(crtLines(p1, months(p1)[1], today)).toEqual(expect.arrayContaining(['식비 예산 600,000원 · 씀 680,000원 · 평균 없음 · +80,000원', '놀 돈 예산 300,000원 · 씀 0원 · 평균 없음 · -300,000원']))
    expect(crtLines(p1, months(p1)[1], today).some(line => line.startsWith('놀 돈 지킨 주') || line.startsWith('카드로 쓴'))).toBe(false)
    expect(monthSummary(p1, months(p1)[1], today)).toMatchObject({ moves: [{ from: 'd', to: 'l', amount: 50_000 }], cardBills: [{ card: 'k', amount: 42_000 }] })
  })
  test('주간 CRT 결과는 봉투의 속도만 찍는다', () => {
    const lines = weekLines(q2, q2.reports.at(-1)!, '2026-12-28')
    expect(lines[0]).toBe('12월 28일 주간 보고')
    expect(lines.slice(2, 5)).toEqual(['식비 남음 350,000원 · 28일 · 하루 12,500원', '데이트비 남음 180,000원 · 28일 · 하루 6,400원', '놀 돈 이번 주 남음 0원'])
    expect(lines.at(-1)).toBe('놀 돈 20,000원 넘김. 다음 주 놀 돈 50,000원')
    const moved = addReport(q, { id: 'm', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 420_000, d: 150_000, p: 300_000 }, moves: [{ from: 'd', to: 'l', amount: 50_000 }], card: { food: 18_000, play: 12_000 } })
    expect(weekLines(moved, moved.reports.at(-1)!, '2026-12-28')).toEqual(expect.arrayContaining(['카드 식비 18,000원 · 놀 돈 12,000원', '데이트비 → 식비 50,000원']))
  })
  test('주간 CRT 결과는 보고한 이유를 마지막 줄에 찍는다', () => {
    const r = q2.reports.at(-1)!
    const told = explain(q2, r.id, '영화 예매가 겹침')
    expect(weekLines(told, told.reports.at(-1)!, '2026-12-28').at(-1)).toBe('이유: 영화 예매가 겹침')
  })
  test('월급날에 고친 예산은 그 월급날의 지시부터 쓴다', () => {
    const p = envelopesProgram()
    const set = setBudgets(p, { food: 500_000 })
    expect(set.budgets).toEqual({ ...p.budgets, food: 500_000 })
    expect(setBudgets(p, {}).budgets).toEqual(p.budgets)
    // A keypad cancelled or a broken number leaves the budget as it was.
    expect(setBudgets(p, { food: undefined }).budgets).toEqual(p.budgets)
    expect(setBudgets(p, { food: Number.NaN, date: 50_000 }).budgets).toEqual({ ...p.budgets, date: 50_000 })
    expect(Number.isNaN(transferOrder(setBudgets(p, { food: undefined }), '2026-11-25').shares.food)).toBe(false)
    expect(requiredOf(set).l).toBe(500_000)
    expect(transferOrder(set, '2026-11-25').shares.food).toBeGreaterThan(transferOrder(p, '2026-11-25').shares.food)
  })
})

test('알림은 보고일과 월급날에만 오고, 세 주를 놓치면 마지막으로 한 번 부르고 멈춘다', () => {
  const p = weeks(chosen(), [1_950_000])
  const said = Array.from({ length: 60 }, (_, i) => addDays('2026-12-08', i)).map(day => [day, moneyNotice('wallet-report', p, day)?.title]).filter(([, title]) => title)
  expect(said).toEqual([['2026-12-14', '보고하는 날입니다'], ['2026-12-21', '1주 치 보고가 없습니다'], ['2026-12-28', '2주 치 보고가 없습니다'], ['2027-01-04', '더는 부르지 않습니다']])
  expect(moneyNotice('wallet-payday', p, '2026-12-24')).toBeNull()
  expect(moneyNotice('wallet-payday', p, '2026-12-25')).toEqual({ title: '월급날입니다. 이체하세요', body: 'l 930,000원, s 1,270,000원.' })
  expect(moneyNotice('wallet-payday', confirmTransfer(p, transferOrder(p, '2026-12-25'), 't', at('2026-12-25'), '2026-12-25'), '2026-12-25')).toBeNull()
  for (const kind of ['wallet-report', 'wallet-payday'] as const) expect(moneyNotice(kind, null, DAY)).toBeNull()
})

test('체험 예시는 어느 날짜에 열어도 이름대로의 상태다', () => {
  for (let i = 0; i < 400; i += 7) {
    const today = addDays('2026-12-24', i)
    const line = Object.fromEntries(sampleStages.map(({ id }) => [id, walletView(sampleProgram(today, id), today).action.label]))
    expect(line, today).toEqual({ closed: '개통하기', measure: '단말기 보기', verdict: '판정서 보기', rest: '단말기 보기', due: '보고하기', payday: '지시서 보기', play: '보고하기', offer: '지시서 보기', migrated: '단말기 보기' })
    // 'offer' is a payday whose close offers to change the food budget; 'migrated' has no play account and was never asked about one.
    expect(budgetOffers(sampleProgram(today, 'offer')!, today).map(o => o.envelope), today).toEqual(['food'])
    expect(playAccountAsk(sampleProgram(today, 'migrated')!), today).toBe(true)
    for (const { id } of sampleStages.filter(x => x.id !== 'closed' && x.id !== 'migrated')) {
      expect(playAccountAsk(sampleProgram(today, id)!), `${today} ${id}`).toBe(false)
      expect(budgetAsks(sampleProgram(today, id)!), `${today} ${id}`).toEqual([])
    }
    const play = sampleProgram(today, 'play')!
    expect(playId(play), today).toBe('play')
    expect(play.reports.some(r => r.card), today).toBe(true)
    expect(lastMonth(play, today), today).not.toBeNull()
    // Every envelope has its account, money moved between two of them once, and the card bill left food once.
    expect([envelopeId(play, 'date'), envelopeId(play, 'sink')], today).toEqual(['date', 'sink'])
    expect(play.cards.map(c => c.account), today).toEqual(['live'])
    expect(play.reports.filter(r => r.moves?.length).map(r => r.moves), today).toEqual([[{ from: 'date', to: 'live', amount: 30_000 }]])
    expect(play.reports.filter(r => r.cardBills?.length).length, today).toBe(1)
    const rest = sampleProgram(today, 'rest')!
    const food = envelopePace(rest, today).find(e => e.envelope === 'food')!
    expect(walletView(rest, today).detail, today).toMatch(new RegExp(`^식비 하루 ${food.daily.toLocaleString('ko-KR')}원\\. `))
  }
})

test.describe('단말기 · 로컬 체험', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+09:00'))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/meta-wallet')
  })
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
  const stage = (page: Page, name: string) => page.getByRole('group', { name: '체험할 시점' }).getByRole('button', { name, exact: true }).click()

  test('식비를 긁으면 바로 저장해 CRT에 주간 보고가 나오고, 4주를 지키면 승인된다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    // Drag, the green key, the keyboard: three ways through the same groove.
    // Living must be typed: a swipe without a number is not a report.
    await button(page, '긁기').click()
    await expect(page.getByText('봉투 통장은 잔액을 찍어야 긁힙니다.')).toBeVisible()
    await page.keyboard.type('452000')
    const card = (await button(page, '식비 카드 긁기').boundingBox())!
    await page.mouse.move(card.x + 20, card.y + 15)
    await page.mouse.down()
    await page.mouse.move(card.x + 120, card.y + 15, { steps: 4 })
    await page.mouse.up()
    await expect(button(page, '식비 카드 긁기')).toBeVisible() // Let go halfway: nothing happens.
    await page.mouse.move(card.x + 20, card.y + 15)
    await page.mouse.down()
    await page.mouse.move(card.x + 1200, card.y + 15, { steps: 6 })
    await page.mouse.up()
    // Food paid by card is asked once on the closing report; nothing asks for the locked accounts.
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 식비를 찍으세요.' })).toBeVisible()
    await page.keyboard.type('1')
    await page.keyboard.press('Backspace')
    await expect(page.locator('output')).toHaveText('0')
    await page.getByRole('button', { name: '없습니다', exact: true }).click()
    await expect(page.getByRole('heading', { name: '나머지는 계획대로입니까?' })).toHaveCount(0)
    const paper = page.getByRole('region', { name: '단계 판정서' })
    await expect(paper).toContainText('승인')
    await expect(paper).toContainText('3단계 빚 정리')
    await button(page, '확인').click()
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt).toContainText('12월 24일 주간 보고')
    await expect(crt).toContainText('식비 남음 452,000원')
    await expect(page.getByRole('region', { name: '주간 명세서' })).toHaveCount(0)
    await button(page, '오늘 보고 고치기').click()
    await expect(button(page, '식비 카드 긁기')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('카드는 픽셀 카드 그림에 봉투색을 입히고, 400px에서도 홈 안에 들어간다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    for (const [name, color] of [['식비', '--food'], ['데이트', '--date'], ['놀 돈', '--play'], ['나눠모으기', '--sink']]) {
      const card = button(page, `${name} 카드 긁기`)
      const look = await card.evaluate((el, color) => {
        const face = getComputedStyle(el, '::before')
        const track = el.parentElement!.getBoundingClientRect(), box = el.getBoundingClientRect()
        const want = getComputedStyle(el).getPropertyValue(color).trim()
        return { mask: face.maskImage, image: face.backgroundImage, pixels: face.imageRendering, corner: getComputedStyle(el).borderRadius,
          tinted: want !== '' && getComputedStyle(el).getPropertyValue('--role').trim() === want, inside: box.left >= track.left && box.right <= track.right }
      }, color)
      expect(look.mask).toContain('card.webp')
      expect(look.image).toContain('card.webp')
      expect(look.pixels).toBe('pixelated')
      expect(look.corner).toBe('0px')
      expect(look.tinted).toBe(true)
      expect(look.inside).toBe(true)
      await page.keyboard.type('1000')
      await card.press('Enter')
    }
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 식비를 찍으세요.' })).toBeVisible()
  })

  test('넘긴 주는 이유를 보고해야 다음으로 간다', async ({ page }) => {
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    await page.keyboard.type('376900')
    await button(page, '긁기').click()
    await page.getByRole('button', { name: '없습니다', exact: true }).click()
    // The verdict no longer rewrites the essentials (task 1), so this sample's December transfer is 400 smaller than before.
    await expect(page.getByRole('heading', { name: '놀 돈을 74,100원 넘겼습니다.' })).toBeVisible()
    await expect(button(page, '지금 보고')).toHaveCount(0)
    await expect(button(page, '이유 보고')).toBeDisabled()
    await page.getByRole('textbox').fill('친구 생일 저녁')
    await page.keyboard.press('Enter')
    await expect(page.locator('output')).toHaveText('45,900원')
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('이유: 친구 생일 저녁')
  })
  test('보고가 아직 찍히는 중에 이유를 남겨도 CRT를 처음부터 다시 찍지 않는다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    await page.keyboard.type('376900')
    await button(page, '긁기').click()
    await page.getByRole('button', { name: '없습니다', exact: true }).click()
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt.getByRole('button', { name: '건너뛰기' })).toBeVisible()
    // No key is pressed: filling the line and clicking leave the typing running.
    await page.getByRole('textbox').fill('친구 생일 저녁')
    await button(page, '이유 보고').click()
    await expect(page.locator('output')).toHaveText('45,900원')
    await expect(crt).toContainText('이유: 친구 생일 저녁')
    // At once, not after waiting: a CRT typing again from the top would still show its skip key.
    expect(await crt.getByRole('button', { name: '건너뛰기' }).count()).toBe(0)
  })

  test('판정을 고르고, 월급날에 이체하고, 잠긴 통장은 신고하고 뺀다', async ({ page }) => {
    await stage(page, '측정 끝')
    await expect(page.getByRole('region', { name: '측정 판정서' })).toContainText('불가능')
    await expect(button(page, '3 놀 돈')).toBeDisabled()
    await button(page, '1 기간').click()
    await expect(page.getByRole('region', { name: '단계 판정서' })).toContainText('승인')

    await stage(page, '월급날')
    // Repaying more is its own line, not fixed money, and is printed once; the lines add up to the salary.
    const sample = sampleProgram('2026-12-24', 'payday')!
    const o = transferOrder(sample, '2026-12-24'), f = playFormula(sample, o)
    expect(o.extraDebt).toBeGreaterThan(0)
    const slip = page.getByRole('region', { name: '이체 지시서' })
    const n = (v: number) => v.toLocaleString('ko-KR')
    // The sample's play money is the verdict's, not the trainer's half.
    expect(sample.play).not.toBe(guideOf(sample).play)
    for (const line of [`정해진 돈(고정비·회비·상환)−${n(f.fixed + f.dues + f.debt)}`, `더 갚을 돈−${n(o.extraDebt)}`, `놀 돈 (측정 판정) · 이번 월급날 몫${n(f.play)}`, `한 주${n(o.play)}`, `저축${n(f.save)}`])
      await expect(slip).toContainText(line)
    await expect(slip).not.toContainText('바로 더 갚을 돈')
    await expect(slip).toContainText('남는 돈')
    await expect(slip).not.toContainText('놀 돈 (절반')
    await expect(slip).toContainText('카드론부터 갚습니다')
    await button(page, '월급 금액').click()
    await page.keyboard.type('2600000')
    await button(page, '확인').click()
    await expect(page.getByRole('region', { name: '이체 지시서' })).toContainText('월급 2,600,000')
    await button(page, '이체했습니다').click()
    await expect(page.getByRole('region', { name: '이체 확인서' })).toBeVisible()

    await stage(page, '평소')
    await button(page, '인출 신고').click()
    await page.getByRole('button', { name: /^비상금/ }).click()
    await page.keyboard.type('99999999')
    await expect(page.locator('output')).toHaveText('99,999') // Never more than the account holds.
    await button(page, '확인').click()
    await expect(button(page, '신고하기')).toBeDisabled()
    await page.getByLabel('사유').fill('병원비')
    await button(page, '신고하기').click()
    await expect(page.getByRole('region', { name: '인출 신고서' })).toContainText('1월 2일 월급에서 다시 채웁니다.')
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await expect(page.getByRole('region', { name: '기록' })).toContainText('병원비')
  })

  test('설정은 놀 돈을 잠그고, 빚의 남은 금액은 고칠 수 있다', async ({ page }) => {
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await expect(page.getByText('놀 돈과 배분은 월급날에만 바꿉니다.')).toBeVisible()
    await page.getByRole('textbox', { name: '남은 금액 (원)' }).first().fill('7,000,000')
    await button(page, '학자금 남은 금액 고치기').click()
    await expect(page.getByRole('status')).toHaveText('학자금, 남은 금액을 고쳤습니다.')
    await button(page, '금').click()
    await page.getByRole('link', { name: '단말기' }).click()
    await expect(page.getByText(/금요일/)).toBeVisible()
  })
  test('설정은 예산 셋을 보이되 월급날에 바꾸게 하고, 카드를 이름·통장·결제일로 더하고 뺀다', async ({ page }) => {
    await page.getByRole('link', { name: '설정', exact: true }).click()
    const sheet = page.getByRole('region', { name: '설정' })
    for (const line of ['식비 한 달542,857', '데이트비 한 달0', '모아쓰기 한 달0']) await expect(sheet).toContainText(line)
    await expect(sheet).toContainText('월급날에만 바꿀 수 있습니다')
    await expect(page.getByRole('textbox', { name: '식비 한 달' })).toHaveCount(0)
    await page.getByLabel('카드 이름').fill('생활 카드')
    await page.getByLabel('카드값이 나가는 통장').selectOption('식비')
    await page.getByLabel('결제일 (일)').fill('14')
    await button(page, '카드 더하기').click()
    await expect(page.getByRole('status')).toHaveText('생활 카드, 더했습니다.')
    await expect(sheet).toContainText('생활 카드, 14일식비 통장')
    await button(page, '생활 카드 빼기').click()
    await expect(page.getByRole('status')).toHaveText('생활 카드, 뺐습니다.')
    await expect(sheet).not.toContainText('생활 카드, 14일')
    // Dates get one account of their own.
    const role = page.getByRole('combobox', { name: '더할 통장의 역할' })
    await role.selectOption('데이트비')
    await button(page, '통장 더하기').click()
    await expect(role.locator('option', { hasText: '데이트비' })).toHaveCount(0)
  })

  test('개통은 식비·데이트비·모아쓰기를 한 달로 묻고, 배분표에 놀 돈의 식을 찍고, 내 배분을 그대로 쓸 수 있다', async ({ page }) => {
    await stage(page, '개통 전')
    await button(page, '개통하기').click()
    const type = async (digits: string) => { if (digits) await page.keyboard.type(digits); await button(page, '확인').click() }
    const add = async (fields: Record<string, string>) => { for (const [label, value] of Object.entries(fields)) await page.getByLabel(label, { exact: true }).fill(value); await button(page, '더하기').click() }
    await type('25')
    await type('2700000')
    await add({ 이름: '월세', '금액 (원)': '700,000', '나가는 날 (일)': '5' })
    await button(page, '다 적었습니다').click()
    // Dues are a bill that leaves the salary account: no club account is opened.
    await expect(page.getByRole('heading', { name: '매달 내는 모임 회비가 있습니까?' })).toBeVisible()
    await add({ 이름: '계모임', '회비 (원)': '50,000', '나가는 날 (일)': '3' })
    await button(page, '다 적었습니다').click()
    await add({ 이름: '카드론', '남은 금액 (원)': '3,000,000', '금리 (연 %)': '14', '한 달 납부액 (원)': '310,000', '나가는 날 (일)': '10' })
    await button(page, '다 적었습니다').click()
    await expect(page.getByRole('heading', { name: '한 달 식비는 얼마입니까?' })).toBeVisible()
    await type('0')
    await expect(page.getByText('1,000에서 99,999,999원 사이로 찍으세요.')).toBeVisible()
    await type('400000')
    await expect(page.getByRole('heading', { name: '한 달 데이트비는 얼마입니까?' })).toBeVisible()
    await type('143000')
    await expect(page.getByRole('heading', { name: '한 달 모아쓰기는 얼마입니까?' })).toBeVisible()
    await type('') // 0 is an answer: nothing is set aside.
    const paper = page.getByRole('region', { name: '배분표' })
    await expect(paper).toBeVisible()
    await expect(paper).not.toContainText('모임 통장')
    // 2,700,000 − 1,060,000 − 543,000 = 1,097,000 left; play money is half of it at most and 10% of the salary at most.
    for (const line of ['월급2,700,000', '정해진 돈(고정비·회비·상환)−1,060,000', '식비 · 데이트비 · 모아쓰기−543,000', '남는 돈1,097,000', '놀 돈 (절반, 월급 10%까지)269,000 → 한 주 62,000'])
      await expect(paper).toContainText(line)
    // 828,000 is saved and repaid on top: the small buffer first, the rest to the card loan.
    const lineOf = (name: string) => paper.getByText(name, { exact: true }).locator('..')
    await expect(lineOf('더 갚을 돈')).toHaveText(/^더 갚을 돈−[\d,]+$/)
    const amount = async (name: string) => Number((await lineOf(name).textContent())!.replace(/\D/g, ''))
    expect(await amount('더 갚을 돈') + await amount('저축')).toBe(828_000)
    await expect(paper).toContainText('더 갚을 돈은 카드론부터 갚습니다.')
    await expect(page.getByRole('heading', { name: '놀 돈 한 주 62,000원, 저축과 추가 상환 한 달 828,000원입니다.' })).toBeVisible()
    await button(page, '내 배분 넣기').click()
    // The date budget opened its account; play money and the sink can be added once each.
    const role = page.getByRole('combobox', { name: '더할 통장의 역할' })
    await expect(page.getByRole('textbox', { name: '데이트비', exact: true })).toHaveValue('데이트비')
    await expect(role.locator('option', { hasText: '데이트비' })).toHaveCount(0)
    await role.selectOption('놀 돈')
    await expect(page.getByText('놀 돈 통장을 두면 놀 돈만 그 통장으로 판정합니다.')).toBeVisible()
    await button(page, '통장 더하기').click()
    await role.selectOption('모아쓰기')
    await button(page, '통장 더하기').click()
    for (const name of ['데이트비', '놀 돈', '모아쓰기']) await expect(role.locator('option', { hasText: name })).toHaveCount(0)
    await expect(button(page, '식비 통장 빼기')).toHaveCount(0)
    await expect(button(page, '고정비 통장 빼기')).toHaveCount(0)
    await expect(button(page, '데이트비 통장 빼기')).toHaveCount(0) // Its budget is above 0.
    await expect(button(page, '모아쓰기 통장 빼기')).toHaveCount(1)
    await button(page, '확인').click()
    // Without a play account yet, the trainer's food amount held play money too.
    await page.getByLabel(/^식비 권장/).fill('357000')
    await expect(page.getByText('312,000원이 남았습니다. 어느 통장에 넣습니까?')).toBeVisible()
    await expect(button(page, '이 배분으로')).toBeDisabled()
    await page.getByLabel(/^놀 돈 권장/).fill('312000')
    await expect(page.getByRole('region', { name: '배분표' })).toContainText('식비: 식비 예산보다 43,000원 모자랍니다.')
    await button(page, '이 배분으로').click()
    await type('50000000')
    await type('36')
    await type('12')
    await expect(page.getByRole('region', { name: '배분표' })).toContainText('꿈이 요구하는 돈')
    await button(page, '수').click()
    // Seven accounts: food, date, play, sink, fixed, debt, save.
    for (let i = 0; i < 7; i++) { await page.keyboard.type('100000'); await button(page, '긁기').click() }
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await expect(page.getByRole('textbox', { name: '모아쓰기' })).toHaveValue('모아쓰기')
    const budgets = page.getByRole('region', { name: '설정' })
    for (const line of ['식비 한 달400,000', '데이트비 한 달143,000', '모아쓰기 한 달0']) await expect(budgets).toContainText(line)
  })

  test('월급날에 내 배분으로 바꾸면 통장마다 그 금액을 지시한다', async ({ page }) => {
    await stage(page, '월급날')
    await button(page, '내 배분 넣기').click()
    await page.getByLabel(/^식비 권장/).fill('900000')
    await page.getByLabel(/^전세 적금 권장/).fill('164000')
    await button(page, '이 배분으로').click()
    const order = page.getByRole('region', { name: '이체 지시서' })
    await expect(order).toContainText('내 배분대로입니다.')
    await expect(order).toContainText('164,000')
    await button(page, '이체했습니다').click()
    await expect(page.getByRole('region', { name: '이체 확인서' })).toContainText('900,000')
  })

  test('단말기 부품 이미지를 모든 시점에서 불러온다', async ({ page }) => {
    const loaded = new Set<string>(), failed: string[] = []
    // A missing file gets the SPA fallback (200 text/html), so the type has to match too.
    const kind: Record<string, string> = { webp: 'image/', wav: 'audio/' }
    page.on('response', r => {
      const u = new URL(r.url()); if (!u.pathname.startsWith('/meta-wallet/')) return
      const want = kind[u.pathname.split('.').pop()!]
      if (r.ok() && (!want || (r.headers()['content-type'] ?? '').startsWith(want))) loaded.add(u.pathname); else failed.push(u.pathname)
    })
    for (const { label } of sampleStages) await stage(page, label)
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    await expect(page.getByRole('group', { name: '숫자판' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(failed).toEqual([])
    await page.getByRole('link', { name: '기록' }).click()
    await expect(page.getByRole('region', { name: '기록' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(failed).toEqual([])
    for (const part of ['shell', 'lcd', 'keybed', 'keys/ivory-up', 'keys/red-up', 'keys/yellow-up', 'keys/green-up', 'computer']) expect([...loaded]).toContain(`/meta-wallet/${part}.webp`)
  })

  test('320px에서 소리 버튼이 있어도 머리글이 한 줄이고 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await stage(page, '보고일, 승인 앞')
    const header = page.locator('header').first()
    await expect(header.getByRole('button', { name: '효과음', exact: true })).toBeVisible()
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(49)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const small = await page.locator('header button, header nav a').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent))
    expect(small).toEqual([])
  })

  /** The play sample's four envelopes, each below what it held at the last report unless `food` says otherwise. */
  const swipeEnvelopes = async (page: Page, food = '390000') => {
    for (const [digits, name] of [[food, '식비'], ['40000', '데이트'], ['250000', '놀 돈'], ['300000', '나눠모으기']]) {
      await page.keyboard.type(digits)
      await button(page, `${name} 카드 긁기`).press('Enter')
    }
  }
  test('보고는 봉투 카드만 차례로 긁고, 카드로 쓴 돈을 봉투마다 물은 뒤 CRT에 주간 결과를 찍는다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    for (const name of ['식비', '데이트', '놀 돈', '나눠모으기']) {
      await expect(button(page, `${name} 카드 긁기`)).toBeVisible()
      await page.keyboard.type('1000')
      await button(page, `${name} 카드 긁기`).press('Enter')
    }
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 식비를 찍으세요.' })).toBeVisible()
    await expect(button(page, '카드 안 썼습니다')).toBeVisible()
    await page.keyboard.type('40000')
    await button(page, '확인').click()
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 데이트비를 찍으세요.' })).toBeVisible()
    await expect(button(page, '카드 안 썼습니다')).toHaveCount(0)
    await button(page, '없습니다').click()
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 놀 돈을 찍으세요.' })).toBeVisible()
    await button(page, '없습니다').click()
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 모아쓰기를 찍으세요.' })).toBeVisible()
    await button(page, '없습니다').click()
    await expect(page.getByRole('heading', { name: '나머지는 계획대로입니까?' })).toHaveCount(0)
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt).toContainText('주간 보고')
    await expect(crt).toContainText('식비 남음')
    await expect(crt).toContainText('카드 식비 40,000원')
  })
  test('카드로 쓴 돈이 없으면 한 번 눌러 넘긴다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    // 100,000 paid by card since the last bill is still owed by food.
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('식비 남음 290,000원')
    await expect(page.getByRole('region', { name: '주간 보고' })).not.toContainText('카드 식비')
  })
  test('늘어난 봉투는 어느 통장에서 옮겼는지 묻고, CRT에 옮긴 돈을 찍는다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page, '450000')
    await expect(page.getByRole('heading', { name: '식비 통장이 52,000 늘었습니다. 어느 통장에서 옮겼습니까?' })).toBeVisible()
    await expect(page.locator('output')).toHaveText('52,000')
    await expect(button(page, '옮긴 돈 아님')).toBeVisible()
    await expect(page.getByRole('button', { name: /^비상금/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^식비/ })).toHaveCount(0)
    await page.getByRole('button', { name: /^데이트/ }).click()
    await button(page, '카드 안 썼습니다').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('데이트비 → 식비 52,000원')
  })
  test('결제일 뒤의 보고는 카드값을 미리 채워 묻는다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toBeVisible()
    // The card pays on the 28th; five days later the next report asks for its bill.
    await page.clock.setFixedTime(new Date('2026-12-29T12:00:00+09:00'))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await button(page, '지금 보고').click()
    await swipeEnvelopes(page, '290000')
    await expect(page.getByRole('heading', { name: '생활 카드값이 얼마 나갔습니까?' })).toBeVisible()
    await expect(page.locator('output')).toHaveText('100,000')
    await button(page, '확인').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('카드값 100,000원 (식비 통장에서)')
  })
  test('카드값을 메우려고 옮긴 돈은 잔액이 그대로여도 이동 질문이 나온다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toBeVisible()
    await page.clock.setFixedTime(new Date('2026-12-29T12:00:00+09:00'))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await button(page, '지금 보고').click()
    // Food holds what it held: the 100,000 bill left it and 100,000 came in from dates to pay it.
    await swipeEnvelopes(page)
    await expect(page.getByRole('heading', { name: '생활 카드값이 얼마 나갔습니까?' })).toBeVisible()
    await button(page, '확인').click()
    await expect(page.getByRole('heading', { name: '식비 통장이 100,000 늘었습니다. 어느 통장에서 옮겼습니까?' })).toBeVisible()
    await page.getByRole('button', { name: /^데이트/ }).click()
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt).toContainText('카드값 100,000원 (식비 통장에서)')
    await expect(crt).toContainText('데이트비 → 식비 100,000원')
  })
  test('새 보고는 CRT에 한 번만 타이핑되고, 다시 열면 바로 보인다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt.getByRole('button', { name: '건너뛰기' })).toBeVisible()
    await crt.getByRole('button', { name: '건너뛰기' }).click()
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await expect(crt).toContainText('식비 남음 290,000원')
    await expect(crt.getByRole('button', { name: '건너뛰기' })).toHaveCount(0)
  })
  test('주 중간의 보고는 카드로 쓴 돈을 묻지 않고 바로 저장한다', async ({ page }) => {
    await stage(page, '평소')
    // The verdict set this play money: it is not called the trainer's half.
    await expect(page.getByText(/^놀 돈 \(측정 판정\) 월 [\d,]+원 · 이번 주 몫/)).toBeVisible()
    await expect(page.getByText(/절반/)).toHaveCount(0)
    await expect(page.getByText(/식비 하루/)).toBeVisible()
    await button(page, '지금 보고').click()
    await page.keyboard.type('400000')
    await button(page, '식비 카드 긁기').press('Enter')
    await expect(page.getByRole('heading', { name: /카드로 쓴/ })).toHaveCount(0)
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('식비 남음 400,000원')
  })
  test('400px에서 주간 보고 CRT는 화면만 보이고 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await stage(page, '놀 돈 통장')
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toContainText('식비 남음')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(400)
    await expect(page.locator('img[src$="computer.webp"]')).toBeHidden()
  })
  test('놀 돈 통장은 설정에서 더하고, 인출 신고 대상이 아니다', async ({ page }) => {
    await page.getByRole('link', { name: '설정' }).click()
    await expect(page.getByRole('combobox', { name: '더할 통장의 역할' }).locator('option', { hasText: '놀 돈' })).toHaveCount(1)
    await page.getByRole('combobox', { name: '더할 통장의 역할' }).selectOption('놀 돈')
    await expect(page.getByText('놀 돈 통장을 두면 놀 돈만 그 통장으로 판정합니다.')).toBeVisible()
    await page.getByRole('link', { name: '단말기' }).click()
    await stage(page, '놀 돈 통장')
    await page.getByRole('link', { name: '설정' }).click()
    await expect(page.getByRole('combobox', { name: '더할 통장의 역할' }).locator('option', { hasText: '놀 돈' })).toHaveCount(0)
    await page.getByRole('link', { name: '단말기' }).click()
    await button(page, '인출 신고').click()
    await expect(page.getByRole('heading', { name: '어느 통장에서 뺍니까?' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^데이트/ })).toHaveCount(0)
  })

  test('월급날에 결산을 보고 한 줄 남긴 뒤 이체로 돌아온다', async ({ page }) => {
    await stage(page, '월급날')
    await button(page, '결산 보기').click()
    await expect(page).toHaveURL(/\/meta-wallet\/records$/)
    const crt = page.getByRole('region', { name: '기록' })
    await expect(crt).toContainText('월급날 결산')
    await expect(crt).toContainText('보고')
    await crt.getByLabel('이번 달 알게 된 것').fill('금요일마다 넘긴다')
    await button(page, '남기기').click()
    await expect(crt).toContainText('알게 된 것: 금요일마다 넘긴다')
    await expect(crt.getByLabel('이번 달 알게 된 것')).toHaveCount(0)
    await page.getByRole('link', { name: '월급날로' }).click()
    await expect(button(page, '이체했습니다')).toBeVisible()
    await page.getByRole('link', { name: '기록' }).click()
    await expect(crt).toContainText('알게 된 것: 금요일마다 넘긴다')
    await expect(crt.getByLabel('이번 달 알게 된 것')).toHaveCount(0)
  })
  test('넘은 봉투는 결산 아래에서 이유를 한 번 묻고, 남긴 이유를 찍는다', async ({ page }) => {
    await stage(page, '월급날')
    await button(page, '결산 보기').click()
    const crt = page.getByRole('region', { name: '기록' })
    const why = crt.getByLabel('식비가 179,000 넘었습니다. 이유')
    await expect(why).toBeVisible()
    await why.fill('회식이 잦았다')
    await button(page, '남기기').click()
    await expect(crt).toContainText('식비 넘은 이유: 회식이 잦았다')
    await expect(crt.getByLabel(/넘었습니다/)).toHaveCount(0)
  })
  test('새 결산은 처음 한 번만 찍히고 건너뛸 수 있다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await stage(page, '놀 돈 통장')
    await page.getByRole('link', { name: '기록' }).click()
    const crt = page.getByRole('region', { name: '기록' })
    await button(page, '건너뛰기').click()
    await expect(crt.getByLabel('이번 달 알게 된 것')).toBeVisible()
    await button(page, '적지 않기').click()
    await expect(crt.getByLabel('이번 달 알게 된 것')).toHaveCount(0)
    await page.getByRole('link', { name: '단말기' }).click()
    await page.getByRole('link', { name: '기록' }).click()
    await expect(crt).toContainText('월급날 결산')
    await expect(button(page, '건너뛰기')).toHaveCount(0)
  })
  test('400px에서 기록은 CRT 화면만 보이고 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await stage(page, '놀 돈 통장')
    await page.getByRole('link', { name: '기록' }).click()
    await expect(page.getByRole('region', { name: '기록' })).toContainText('월급날 결산')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(400)
    await expect(page.locator('img[src$="computer.webp"]')).toBeHidden()
  })

  test('옮긴 기록은 놀 돈 통장을 한 번 알리고, 통장만 있고 0원인 예산은 단말기에서 한 번 묻는다', async ({ page }) => {
    await stage(page, '옮긴 기록')
    await expect(page.getByRole('heading', { name: '놀 돈 통장이 없습니다.' })).toBeVisible()
    await button(page, '설정에서 더하기').click()
    await expect(page).toHaveURL(/\/meta-wallet\/setup$/)
    const role = page.getByRole('combobox', { name: '더할 통장의 역할' })
    for (const name of ['데이트비', '모아쓰기']) { await role.selectOption(name); await button(page, '통장 더하기').click() }
    await button(page, '통장 고치기').click()
    await expect(page.getByRole('status')).toHaveText('통장을 고쳤습니다.')
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    // Asked once each, outside payday: the date budget is set, the sink is left at 0.
    await expect(page.getByRole('heading', { name: '한 달 데이트비 예산을 찍으세요.' })).toBeVisible()
    await page.keyboard.type('150000')
    await button(page, '확인').click()
    await expect(page.getByRole('heading', { name: '한 달 모아쓰기 예산을 찍으세요.' })).toBeVisible()
    await button(page, '정하지 않기').click()
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await page.getByRole('link', { name: '설정', exact: true }).click()
    for (const line of ['데이트비 한 달150,000', '모아쓰기 한 달0']) await expect(page.getByRole('region', { name: '설정' })).toContainText(line)
  })
  test('옮긴 기록의 놀 돈 통장 알림은 넘기면 다시 나오지 않는다', async ({ page }) => {
    await stage(page, '옮긴 기록')
    await button(page, '지금은 넘기기').click()
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await expect(page.getByRole('heading', { name: '놀 돈 통장이 없습니다.' })).toHaveCount(0)
  })
  test('월급날에는 봉투 통장마다 예산을 고칠 수 있고, 식비는 1,000원부터다', async ({ page }) => {
    await stage(page, '월급날')
    // No offer this month: the say-line stays the payday's, and food is the only envelope with its own account.
    await expect(page.getByRole('heading', { name: '월급날입니다. 아래대로 이체하세요.' })).toBeVisible()
    await expect(button(page, '데이트비 예산')).toHaveCount(0)
    await button(page, '식비 예산').click()
    await page.keyboard.type('500')
    await button(page, '확인').click()
    await expect(page.getByText('식비 예산은 1,000원부터 찍으세요.')).toBeVisible()
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace')
    await page.keyboard.type('600000')
    await button(page, '확인').click()
    await expect(button(page, '이체했습니다')).toBeVisible()
    await button(page, '이체했습니다').click()
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await expect(page.getByRole('region', { name: '설정' })).toContainText('식비 한 달600,000')
  })
  test('결산이 제안한 달은 말로 알리고, 데이트비·모아쓰기 예산도 고칠 수 있다', async ({ page }) => {
    await stage(page, '예산 제안')
    await expect(page.getByRole('heading', { name: /^식비 예산 400,000, 석 달 평균 [\d,]+입니다\. 고치세요\.$/ })).toBeVisible()
    for (const name of ['식비 예산', '데이트비 예산', '모아쓰기 예산']) await expect(button(page, name)).toBeVisible()
    await button(page, '모아쓰기 예산').click()
    await expect(page.getByText('이번 월급날부터 씁니다.')).toBeVisible()
    await page.keyboard.type('0')
    await button(page, '확인').click()
    await expect(page.getByRole('region', { name: '이체 지시서' }).getByText('나눠모으기', { exact: true }).locator('..')).toHaveText(/^나눠모으기0\d+일 치$/)
    await button(page, '이체했습니다').click()
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await expect(page.getByRole('region', { name: '설정' })).toContainText('모아쓰기 한 달0')
  })
  test('월급날에 고친 놀 돈은 절반이 아니라 월급날에 정한 돈이라 찍는다', async ({ page }) => {
    await stage(page, '월급날')
    const slip = page.getByRole('region', { name: '이체 지시서' })
    await expect(slip).toContainText('놀 돈 (측정 판정) · 이번 월급날 몫')
    await button(page, '놀 돈').click()
    await page.keyboard.type('50000')
    await button(page, '확인').click()
    await expect(slip).toContainText('놀 돈 (월급날에 정함) · 이번 월급날 몫')
    await button(page, '이체했습니다').click()
    await expect(page.getByRole('region', { name: '이체 확인서' })).toBeVisible()
    await expect(page.getByText(/^놀 돈 \(월급날에 정함\) 월 /)).toBeVisible()
  })
  test('잠긴 통장에서 나간 카드값은 어느 봉투의 돈으로 냈는지 묻고, CRT에 옮긴 돈으로 찍는다', async ({ page }) => {
    await stage(page, '놀 돈 통장')
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await page.getByLabel('카드 이름').fill('급여 카드')
    await page.getByLabel('카드값이 나가는 통장').selectOption('월급')
    await page.getByLabel('결제일 (일)').fill('27')
    await button(page, '카드 더하기').click()
    await expect(page.getByRole('status')).toHaveText('급여 카드, 더했습니다.')
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await button(page, '보고하기').click()
    await swipeEnvelopes(page)
    await button(page, '카드 안 썼습니다').click()
    await expect(page.getByRole('region', { name: '주간 보고' })).toBeVisible()
    await page.clock.setFixedTime(new Date('2026-12-29T12:00:00+09:00'))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await button(page, '지금 보고').click()
    await swipeEnvelopes(page, '290000')
    await expect(page.getByRole('heading', { name: '생활 카드값이 얼마 나갔습니까?' })).toBeVisible()
    await page.keyboard.type('100000')
    await button(page, '확인').click()
    // The food card left food itself: nothing more to ask. The salary card left a locked account.
    await expect(page.getByRole('heading', { name: '급여 카드값이 얼마 나갔습니까?' })).toBeVisible()
    await page.keyboard.type('20000')
    await button(page, '확인').click()
    await expect(page.getByRole('heading', { name: '급여 카드값 20,000은 어느 봉투의 돈으로 냈습니까?' })).toBeVisible()
    await expect(button(page, '따로 냄')).toBeVisible()
    await expect(page.getByRole('button', { name: /^비상금/ })).toHaveCount(0)
    await page.getByRole('button', { name: /^데이트/ }).click()
    const crt = page.getByRole('region', { name: '주간 보고' })
    await expect(crt).toContainText('카드값 20,000원 (월급 통장에서)')
    await expect(crt).toContainText('데이트비 → 월급 20,000원')
  })
  test('설정에서 나중에 더한 데이트비 통장은 0원 예산을 단말기에서 한 번 묻는다', async ({ page }) => {
    // 평소 was opened with dates at 0 and no date account: that answer meant "no such envelope".
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await page.getByRole('combobox', { name: '더할 통장의 역할' }).selectOption('데이트비')
    await button(page, '통장 더하기').click()
    await button(page, '통장 고치기').click()
    await expect(page.getByRole('status')).toHaveText('통장을 고쳤습니다.')
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await expect(page.getByRole('heading', { name: '한 달 데이트비 예산을 찍으세요.' })).toBeVisible()
    await button(page, '정하지 않기').click()
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    // Saving the accounts again with the date account already there asks nothing more.
    await page.getByRole('link', { name: '설정', exact: true }).click()
    await button(page, '통장 고치기').click()
    await expect(page.getByRole('status')).toHaveText('통장을 고쳤습니다.')
    await page.getByRole('link', { name: '단말기', exact: true }).click()
    await expect(page.getByRole('heading', { name: '이번 주 놀 돈' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /예산을 찍으세요/ })).toHaveCount(0)
  })
  for (const width of [400, 1440]) test(`월급날 키가 많아도 이체했습니다는 초록 키로 한 줄에 놓인다 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['월급날', '예산 제안']) {
      await stage(page, name)
      const key = button(page, '이체했습니다')
      await expect(key).toBeVisible()
      const look = await key.evaluate(el => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const lines = new Set([...range.getClientRects()].map(r => Math.round(r.top))).size
        const others = [...el.parentElement!.children].filter(b => b !== el).map(b => getComputedStyle(b).borderImageSource)
        return { image: getComputedStyle(el).borderImageSource, lines, others }
      })
      expect(look.image, name).toContain('green-up')
      expect(look.lines, name).toBe(1)
      expect(look.others.every(src => src.includes('ivory-up')), name).toBe(true)
    }
    // Seven weekdays are many keys too, and none of them is green.
    await stage(page, '개통 전')
    expect(await page.locator('[data-primary]').count()).toBe(0)
  })
  test('400px에서 모든 시점이 넘치지 않고 누를 곳이 충분히 크다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    for (const { label } of sampleStages) {
      await stage(page, label)
      expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBe(400)
      const small = await page.locator('main button:visible, main nav a').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent))
      expect(small, label).toEqual([])
    }
  })
})

test.describe('단말기 · 효과음', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { played: string[] }
      w.played = []
      HTMLMediaElement.prototype.play = function () { w.played.push(new URL(this.src).pathname.split('/').pop()!); return Promise.resolve() }
    })
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+09:00'))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/meta-wallet')
  })
  const played = (page: Page) => page.evaluate(() => (window as unknown as { played: string[] }).played)

  test('숫자판, 긁기, 명세서, 승인에 소리가 나고 끄면 나지 않는다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.getByRole('group', { name: '체험할 시점' }).getByRole('button', { name: '보고일, 승인 앞', exact: true }).click()
    await page.getByRole('button', { name: '보고하기', exact: true }).click()
    const pad = page.getByRole('group', { name: '숫자판' })
    await expect(pad).toBeVisible()
    // Only what each step adds counts: the earlier 보고하기 click already played a key.
    const since = async (mark: number) => (await played(page)).slice(mark)
    let mark = (await played(page)).length
    await page.keyboard.type('4')
    expect(await since(mark)).toEqual(['key_click.wav'])
    mark = (await played(page)).length
    await pad.getByRole('button', { name: '5', exact: true }).click()
    expect(await since(mark)).toEqual(['key_click.wav'])
    await page.keyboard.type('2000')
    await expect(page.locator('main output')).toHaveText('452,000')
    await page.getByRole('button', { name: '식비 카드 긁기', exact: true }).press('Enter')
    await page.getByRole('button', { name: '없습니다', exact: true }).click()
    await expect(page.getByRole('region', { name: '단계 판정서' })).toContainText('승인')
    await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['scan_confirm.wav', 'receipt_print.wav', 'call_button.wav']))
    const toggle = page.getByRole('button', { name: '효과음', exact: true })
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await toggle.click()
    await page.evaluate(() => { (window as unknown as { played: string[] }).played = [] })
    await page.getByRole('button', { name: '확인', exact: true }).click()
    await page.getByRole('button', { name: '오늘 보고 고치기', exact: true }).click()
    await expect(pad).toBeVisible()
    await page.keyboard.type('1')
    await expect(page.locator('main output')).toHaveText('1')
    expect(await played(page)).toEqual([])
    expect(errors).toEqual([])
  })

  test('거절된 긁기는 소리가 나지 않고, 받아들여진 긁기만 한 번 난다', async ({ page }) => {
    await page.getByRole('group', { name: '체험할 시점' }).getByRole('button', { name: '보고일, 승인 앞', exact: true }).click()
    await page.getByRole('button', { name: '보고하기', exact: true }).click()
    await expect(page.getByRole('group', { name: '숫자판' })).toBeVisible()
    const swipes = async () => (await played(page)).filter(f => f === 'scan_confirm.wav')
    await page.getByRole('button', { name: '식비 카드 긁기', exact: true }).press('Enter')
    await expect(page.getByText('봉투 통장은 잔액을 찍어야 긁힙니다.')).toBeVisible()
    expect(await swipes()).toEqual([])
    await page.keyboard.type('452000')
    await page.getByRole('button', { name: '식비 카드 긁기', exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: '이번 주 카드로 쓴 식비를 찍으세요.' })).toBeVisible()
    expect(await swipes()).toEqual(['scan_confirm.wav'])
  })

  test('효과음을 끈 설정은 새로고침 뒤에도 남는다', async ({ page }) => {
    await page.getByRole('button', { name: '효과음', exact: true }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: '효과음', exact: true })).toHaveAttribute('aria-pressed', 'false')
  })
})

test.describe('카드값', () => {
  test('카드값은 빠져나간 통장의 쓴 돈에서 뺀다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 30_000, play: 12_000 } })
    expect(cardBillsDue(one, '2027-01-28')).toEqual([{ card: c.cards[0], guess: 42_000 }])
    const two = addReport(one, { id: 'b', at: at('2027-01-28'), day: '2027-01-28', typed: { l: 358_000, d: 200_000, p: 300_000 }, cardBills: [{ card: 'k', amount: 42_000 }] }).reports.at(-1)!
    expect(two.spent!.food).toBe(0)
  })
  test('잠긴 통장에서 나간 카드값은 인출로 묻지 않는다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'f', dom: 27 }] }
    const r = addReport(c, { id: 'b', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000, f: 958_000, s: 2_300_000 }, cardBills: [{ card: 'k', amount: 42_000 }] }).reports.at(-1)!
    expect(r.missing).toEqual([])
    // f holds 1,000,000 and January's 500,000 rent is still to come: a 600,000 bill leaves 400,000, and only the bill's own absence may be forgiven.
    const big = addReport(c, { id: 'g', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000, f: 400_000, s: 2_300_000 }, cardBills: [{ card: 'k', amount: 600_000 }] }).reports.at(-1)!
    expect(big.missing).toEqual([])
    expect(addReport(c, { id: 'h', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000, f: 400_000, s: 2_300_000 } }).reports.at(-1)!.missing).toEqual([{ account: 'f', amount: 100_000 }])
  })
  test('카드값으로 나간 만큼은 늘어난 돈을 따질 때도 뺀다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }] }
    const bill = [{ card: 'k', amount: 42_000 }]
    expect(risenBy(c, { l: 358_000 }, '2026-12-28', bill)).toEqual([])
    expect(risenBy(c, { l: 358_000 }, '2026-12-28')).toEqual([])
    expect(risenBy(c, { l: 400_000 }, '2026-12-28', bill)).toEqual([{ account: 'l', amount: 42_000 }])
    expect(risenBy(c, { l: 460_000 }, '2026-12-28', [{ card: 'k', amount: 42_000 }])).toEqual([{ account: 'l', amount: 102_000 }])
  })
  test('카드가 없으면 카드값을 묻지 않는다', () => { expect(cardBillsDue(q, '2027-01-28')).toEqual([]) })
  test('카드값을 적은 보고 뒤에는 결제일이 창 밖이라 다시 묻지 않는다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 } })
    expect(cardBillsDue(one, '2026-12-30')).toEqual([])
    const two = addReport(one, { id: 'b', at: at('2027-01-28'), day: '2027-01-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, cardBills: [{ card: 'k', amount: 1 }] })
    expect(cardBillsDue(two, '2027-01-29')).toEqual([])
  })
  test('카드가 두 장이면 짐작은 0이다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }, { id: 'j', name: '체크', account: 'd', dom: 10 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 30_000 } })
    expect(cardBillsDue(one, '2027-01-28').map(d => d.guess)).toEqual([0, 0])
  })
  test('결제일이 마지막 보고의 날이면 묻지 않고 오늘이면 묻는다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 28 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 } })
    expect(cardBillsDue(one, '2026-12-28')).toEqual([])
    expect(cardBillsDue(one, '2027-01-27')).toEqual([])
    expect(cardBillsDue(one, '2027-01-28')).toHaveLength(1)
  })
})

test.describe('최종 검토 고침', () => {
  test('잠긴 통장에서 봉투로 옮긴 돈은 인출로 적고, 그 통장의 계획에서 빼고, 다음 월급날에 채운다', () => {
    const moved = addReport(q, { id: 'm', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 500_000, d: 200_000, p: 300_000 }, moves: [{ from: 's', to: 'l', amount: 100_000 }] })
    const r = moved.reports.at(-1)!
    // s held 2,300,000: the 100,000 that went to food is gone from it and nobody is asked about it.
    expect(r.balances.s).toBe(2_200_000)
    expect(r.planned.s).toBe(2_200_000)
    expect(r.missing).toEqual([])
    expect(r.spent!.food).toBe(0)
    expect(moved.withdrawals).toEqual([{ id: 'm:s', at: at('2026-12-28'), day: '2026-12-28', account: 's', amount: 100_000, reason: '봉투로 옮김', refillOn: '2027-01-25' }])
    expect(expected(moved, 's', '2027-01-04')).toBe(2_200_000)
    // The next full report sees 2,200,000 and asks nothing.
    const next = report(moved, '2027-01-04', { l: 450_000, d: 200_000, p: 300_000, f: 500_000, s: 2_200_000 }).reports.at(-1)!
    expect(next.missing).toEqual([])
    expect(needsReason(next)).toBe(false)
    // Money moved out of an envelope is not a withdrawal; the payday puts the 100,000 back.
    expect(transferOrder(report(moved, '2027-01-04', { l: 450_000, d: 200_000, p: 300_000 }), '2027-01-25').back.s).toBe(100_000)
    expect(addReport(q, { id: 'e', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 450_000, d: 150_000, p: 300_000 }, moves: [{ from: 'd', to: 'l', amount: 50_000 }] }).withdrawals).toEqual([])
    // Taking the report back takes its withdrawal back too.
    expect(undoReport(moved, '2026-12-28')!.withdrawals).toEqual([])
    // Money moved into a locked account (as to pay a card bill) is in its plan.
    expect(expected(q, 'f', '2026-12-28', [], [{ from: 'l', to: 'f', amount: 50_000 }])).toBe(1_050_000)
  })

  test('v2에서 옮긴 달은 모든 보고가 쓴 돈을 알 때만 봉투로 센다', () => {
    const v2 = {
      version: 2, openedAt: '2026-12-21', essential: 100_000, play: 50_000, salaryAccount: 'f', payday: 25, income: 2_700_000, reportDay: 1,
      accounts: [{ id: 'f', name: '월급', role: 'fixed' }, { id: 'l', name: '생활비', role: 'live' }, { id: 's', name: '저축', role: 'save' }],
      bills: [{ id: 'rent', name: '월세', amount: 500_000, dom: 5, account: 'f' }], debts: [],
      reports: [
        { id: 'a', at: at('2026-12-21'), day: '2026-12-21', closing: true, balances: { f: 500_000, l: 3_000_000, s: 0 }, planned: {}, checked: ['f', 'l', 's'], full: true, over: 0, missing: [], reason: '', debtLeft: 0 },
        { id: 'b', at: at('2026-12-28'), day: '2026-12-28', closing: true, balances: { f: 1_000_000, l: 3_700_000, s: 1_200_000 }, planned: {}, checked: ['l'], full: false, over: 0, missing: [], reason: '', debtLeft: 0 },
      ],
      transfers: [{ id: 't', at: at('2026-12-25'), payday: '2026-12-25', income: 2_700_000, amounts: { f: 500_000, l: 1_000_000, s: 1_200_000 }, extras: {}, play: 50_000 }],
      withdrawals: [], split: { mode: 'guide', amounts: {} }, goal: { save: 1, saveMonths: 1, debtMonths: 1 }, stage: 0, passes: [], choice: null, raiseAsked: 0,
    }
    let p = readProgram({ program: v2 })!
    // Food spends 700,000 a month against a 434,000 budget.
    const spend = (from: Program, day: string) => report(from, day, { l: expected(from, 'l', day)! - 700_000 })
    p = pay(spend(p, '2027-01-11'), '2027-01-25')
    p = pay(spend(p, '2027-02-11'), '2027-02-25')
    p = pay(spend(p, '2027-03-11'), '2027-03-25')
    // 12/25–1/25 holds an old report without `spent`: it prints as before and does not count.
    expect(envelopeMonth(p, months(p)[1])).toEqual([])
    expect(envelopeMonth(p, months(p)[2]).find(r => r.envelope === 'food')).toMatchObject({ spent: 700_000 })
    expect(envelopeMonth(p, months(p)[3]).find(r => r.envelope === 'food')).toMatchObject({ average: null })
    expect(budgetOffers(p, '2027-03-26')).toEqual([])
  })

  test('카드로 쓴 봉투 돈은 카드값이 나갈 때까지 그 봉투의 남은 돈에서 뺀다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 10 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 50_000, date: 10_000 } })
    expect(one.reports.at(-1)!.spent).toMatchObject({ food: 50_000, date: 10_000 })
    expect(envelopePace(one, '2026-12-28').map(x => [x.envelope, x.left])).toEqual([['food', 350_000], ['date', 190_000], ['play', 70_000]])
    // The bill leaves food on 1/10: food spent the 50,000 once, and nothing is owed any more.
    const two = addReport(one, { id: 'b', at: at('2027-01-11'), day: '2027-01-11', typed: { l: 340_000, d: 200_000, p: 300_000 }, cardBills: [{ card: 'k', amount: 60_000 }] })
    expect(two.reports.at(-1)!.spent).toMatchObject({ food: 0, date: 0 })
    expect(envelopePace(two, '2027-01-11').map(x => [x.envelope, x.left]).slice(0, 2)).toEqual([['food', 340_000], ['date', 200_000]])
    // Without a card on file, card money is never billed here, so nothing is held back for it.
    const none = addReport(q, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 50_000 } })
    expect(envelopePace(none, '2026-12-28')[0].left).toBe(400_000)
  })

  test('잠긴 통장에서 나간 카드값을 봉투 돈으로 메우면 그 봉투의 쓴 돈으로 두 번 세지 않는다', () => {
    const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'f', dom: 10 }] }
    const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 50_000 } })
    expect(envelopePace(one, '2026-12-28')[0].left).toBe(350_000)
    // The bill left the salary account and 50,000 of food went there to cover it.
    const two = addReport(one, { id: 'b', at: at('2027-01-11'), day: '2027-01-11', typed: { l: 350_000, d: 200_000, p: 300_000 }, cardBills: [{ card: 'k', amount: 50_000 }], moves: [{ from: 'l', to: 'f', amount: 50_000 }] })
    const r = two.reports.at(-1)!
    expect(r.spent!.food).toBe(0)
    // f: 1,000,000 − rent 500,000 − the bill 50,000 + the 50,000 moved in.
    expect(r.balances.f).toBe(500_000)
    expect(two.withdrawals).toEqual([])
    expect(envelopePace(two, '2027-01-11')[0].left).toBe(350_000)
  })

  test('봉투 통장이 월급 통장이어도 회비와 고정비는 쓴 돈이 아니고, 지시서는 월급과 같다', () => {
    const dues = { id: 'club', name: '동호회', amount: 30_000, dom: 10, account: 'l', dues: true as const }
    const base = opened({ accounts: [account('l', 'food'), account('s', 'save')], salaryAccount: 'l', bills: [{ id: 'rent', name: '월세', amount: 500_000, dom: 5, account: 'l' }, dues] })
    const o = transferOrder(base, '2026-12-25')
    expect(sumOf(o.amounts)).toBe(2_700_000)
    const adds = (f: ReturnType<typeof playFormula>) => f.fixed + f.dues + f.debt + f.extra + f.food + f.date + f.sink + f.play + f.refill + f.other + f.save
    expect(adds(playFormula(base, o))).toBe(2_700_000)
    // Food held 1,000,000, got the transfer, paid 530,000 of bills and spent 100,000.
    let p = pay(report(base, '2026-12-21', { l: 1_000_000, s: 0 }), '2026-12-25')
    p = report(p, '2027-01-11', { l: 1_000_000 + p.transfers[0].amounts.l - 530_000 - 100_000 })
    expect(p.reports.at(-1)!.spent!.food).toBe(100_000)
    // My own split: the bills sitting in food are not play money.
    const own = (amounts: Balances, bills = base.bills) => monthlyOrder({ ...base, bills, split: { mode: 'own', amounts } })
    expect(own({ l: 1_500_000, s: 1_200_000 }).play).toBe(own({ l: 970_000, s: 1_730_000 }, []).play)
    expect(own({ l: 1_500_000, s: 1_200_000 }).shares.food).toBe(own({ l: 970_000, s: 1_730_000 }, []).shares.food)
  })

  test('월급 통장을 바꾸면 회비도 따라간다', () => {
    const s = { accounts: [account('f', 'fixed'), account('l', 'food'), account('g', 'fixed')], salaryAccount: 'f', debts: [],
      bills: [{ id: 'rent', name: '월세', amount: 1, dom: 1, account: 'f' }, { id: 'club', name: '모임', amount: 2, dom: 2, account: 'f', dues: true as const }] }
    const moved = moveSalary(s, 'g')
    expect(moved.salaryAccount).toBe('g')
    expect(moved.bills.map(b => b.account)).toEqual(['f', 'g'])
  })

  test('보이는 놀 돈이 교관의 식과 같을 때만 절반이라 말한다', () => {
    const p = opened()
    expect(playBasis(p, p.play)).toBe('guide')
    const c = { ...chosen(), play: 12_000 }
    expect(playBasis(c, c.play)).toBe('verdict')
    expect(playBasis(c, guideOf(c).play)).toBe('guide')
    expect(playBasis(c, 13_000, true)).toBe('payday')
    expect(playBasis({ ...c, split: { mode: 'own', amounts: {} } }, c.play)).toBeNull()
    expect(playBasis({ ...p, play: 1_000 }, 1_000)).toBeNull()
    // A payday that changed play money is remembered by its transfer.
    const changed = confirmTransfer(c, transferOrder(c, '2026-12-25', { play: 20_000 }), 't', at('2026-12-25'), '2026-12-25')
    expect(changed.transfers.at(-1)!.playSet).toBe(true)
    expect(playBasis(changed, changed.play)).toBe('payday')
    const same = confirmTransfer(c, transferOrder(c, '2026-12-25'), 't', at('2026-12-25'), '2026-12-25')
    expect(same.transfers.at(-1)).not.toHaveProperty('playSet')
    expect(playBasis(same, same.play)).toBe('verdict')
  })

  test('0원인 데이트비·모아쓰기 예산과 없는 놀 돈 통장은 한 번만 묻는다', () => {
    const p = envelopesProgram({ budgets: { food: 434_286, date: 0, sink: 0 } })
    expect(budgetAsks(p)).toEqual(['date', 'sink'])
    expect(budgetAsks(setBudgets(p, { date: 100_000 }))).toEqual(['sink'])
    expect(budgetAsks(markAsked(p, 'date'))).toEqual(['sink'])
    expect(budgetAsks(opened())).toEqual([])
    expect(markAsked(markAsked(p, 'date'), 'sink').asked).toEqual({ date: true, sink: true })
    expect(playAccountAsk(opened())).toBe(true)
    expect(playAccountAsk(markAsked(opened(), 'play'))).toBe(false)
    expect(playAccountAsk(p)).toBe(false)
    // The food budget is never below 1,000원; the others may be 0.
    expect(setBudgets(p, { food: 500, date: 0 }).budgets).toEqual({ food: 434_286, date: 0, sink: 0 })
    expect(setBudgets(p, { food: 1_000 }).budgets.food).toBe(1_000)
  })

  test('나중에 더한 데이트비·모아쓰기 통장의 0원 예산은 이미 물었어도 다시 한 번 묻는다', () => {
    const before = opened({ asked: { date: true, sink: true, play: true } })
    const added = { ...before, accounts: [...before.accounts, account('d', 'date'), account('k', 'sink')] }
    expect(budgetAsks(added)).toEqual([])
    const fresh = freshAsks(before, added)
    expect(budgetAsks(fresh)).toEqual(['date', 'sink'])
    expect(fresh.asked).toEqual({ play: true })
    // Answered once, it stays answered; an account that was already there, or one with a budget, asks nothing.
    expect(budgetAsks(markAsked(fresh, 'date'))).toEqual(['sink'])
    expect(freshAsks(added, added)).toBe(added)
    const budgeted = { ...added, budgets: { ...added.budgets, date: 100_000 } }
    expect(budgetAsks(freshAsks(before, budgeted))).toEqual(['sink'])
  })
})
