import { expect, test, type Page } from '@playwright/test'
import {
  addDays, addReport, choose, confirmTransfer, dueDay, explain, missedWeeks, moneyNotice, needsReason, pendingPayday, playLeft, raiseOffer, transferOrder,
  undoReport, verdictOf, withdraw, type Balances, type Program,
} from '../supabase/functions/_shared/money.ts'
import { sampleProgram, sampleStages } from '../src/modules/meta-wallet/samples'
import { walletView } from '../src/modules/meta-wallet/today'

const DAY = '2026-11-02' // Monday
const at = (day: string) => Date.parse(`${day}T20:00:00+09:00`)
const opened = (patch: Partial<Program> = {}): Program => ({
  version: 1, openedAt: DAY, names: { pay: '월급', save: '저축', live: '생활비', debt: '상환·모임' }, payday: 25, income: 2_700_000, reportDay: 1,
  fixed: [{ id: 'rent', name: '월세', amount: 500_000, dom: 5 }], debts: [], essential: 100_000, play: null, goal: { save: 12_000_000, saveMonths: 12, debtMonths: 12 },
  stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0, ...patch,
})
const report = (p: Program, day: string, balances: Partial<Balances>, income = 0) =>
  addReport(p, { id: day, at: at(day), day, income, balances: { pay: 0, save: 0, live: 0, debt: 0, ...balances } })
/** Four measured weeks: 210,000 of living a week, rent paid on the 5th, salary on the 25th. */
function measured(patch: Partial<Program> = {}): Program {
  let p = report(opened(patch), DAY, { pay: 500_000, live: 3_000_000 })
  p = report(p, '2026-11-09', { live: 2_790_000 })
  p = report(p, '2026-11-16', { live: 2_580_000 })
  p = report(p, '2026-11-23', { live: 2_370_000 })
  return report(p, '2026-11-30', { pay: 2_700_000, live: 2_160_000 }, 2_700_000)
}
const big = { goal: { save: 24_000_000, saveMonths: 12, debtMonths: 12 } }
const chosen = (patch: Partial<Program> = {}) => choose(measured(patch), 'period', '2026-11-30', at('2026-11-30') + 1)
/** Weeks after the choice; each number is what living held that Monday. */
const weeks = (p: Program, lives: number[]) => lives.reduce((q, live, i) => report(q, addDays('2026-12-07', i * 7), { pay: 2_700_000, live }), p)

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
    const leaked = { ...p, reports: p.reports.map((r, i) => (i ? r : { ...r, balances: { ...r.balances, pay: 300_000 } })) }
    expect(choose(leaked, 'period', '2026-11-30', 1).stage).toBe(1)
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
    p = report(p, '2026-12-14', { pay: 2_700_000, live: 1_740_000 })
    expect(p.reports.at(-1)!.over).toBe(0)
    expect(playLeft(p)).toBe(110_000)
  })
  test('주 중간의 보고는 잔액만 새로 하고 판정하지 않는다', () => {
    const p = report(weeks(chosen(), [1_950_000]), '2026-12-09', { pay: 2_700_000, live: 1_700_000 })
    expect(p.reports.at(-1)).toMatchObject({ closing: false, over: 0 })
    expect(playLeft(p)).toBe(0)
    expect(dueDay(p)).toBe('2026-12-14')
  })
  test('신고 없이 줄어든 저축은 따로 묻고, 신고한 돈은 묻지 않는다', () => {
    const start = report(chosen(), '2026-12-07', { pay: 2_700_000, save: 500_000, live: 1_950_000 })
    const silent = report(start, '2026-12-14', { pay: 2_700_000, save: 200_000, live: 1_740_000 })
    expect(silent.reports.at(-1)!.missing).toEqual([{ role: 'save', amount: 300_000 }])
    const told = withdraw(start, { id: 'w', at: at('2026-12-08'), day: '2026-12-08', role: 'save', amount: 300_000, reason: '병원비' })
    expect(told.withdrawals[0].refillOn).toBe('2026-12-25')
    expect(report(told, '2026-12-14', { pay: 2_700_000, save: 200_000, live: 1_740_000 }).reports.at(-1)!.missing).toEqual([])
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
    const back = report(p, '2026-12-28', { pay: 2_700_000, live: 1_320_000 })
    expect(back.reports.at(-1)!.over).toBe(0)
    expect(missedWeeks(back, '2026-12-28')).toBe(0)
  })
})

test.describe('월급날의 이체', () => {
  const debts = [{ id: 'low', name: '학자금', balance: 5_000_000, rate: 4, min: 100_000, dom: 10 }, { id: 'high', name: '카드론', balance: 3_000_000, rate: 14, min: 100_000, dom: 10 }]
  test('고정비, 생활비, 저축 순서로 나누고 한 번만 지시한다', () => {
    const p = chosen()
    expect(pendingPayday(p, '2026-12-24')).toBeNull()
    expect(pendingPayday(p, '2026-12-27')).toBe('2026-12-25')
    const o = transferOrder(p, '2026-12-25')
    expect(o).toMatchObject({ days: 31, amounts: { pay: 500_000, live: 930_000, debt: 0, save: 1_270_000 }, short: 0, cut: false })
    expect(pendingPayday(confirmTransfer(p, o, 't', at('2026-12-25'), '2026-12-25'), '2026-12-27')).toBeNull()
  })
  test('작은 비상금을 먼저 채우고, 금리가 가장 높은 빚을 더 갚는다', () => {
    const p = { ...chosen(), debts }
    const o = transferOrder(p, '2026-12-25')
    expect(o).toMatchObject({ amounts: { pay: 500_000, live: 930_000, debt: 850_000, save: 420_000 }, extraDebt: 650_000, saveFor: 'buffer' })
    const paid = confirmTransfer(p, o, 't', at('2026-12-25'), '2026-12-25')
    expect(paid.debts.map(d => d.balance)).toEqual([4_916_667, 2_285_000])
  })
  test('월급이 모자라면 놀 돈부터 줄이고, 그래도 모자라면 모자란 돈을 말한다', () => {
    expect(transferOrder(chosen(), '2026-12-25', { income: 1_000_000 })).toMatchObject({ play: 12_000, cut: true, short: 0 })
    expect(transferOrder(chosen(), '2026-12-25', { income: 700_000 })).toMatchObject({ play: 0, short: 242_900 })
  })
  test('어떤 월급이든 나눈 돈의 합은 들어온 돈과 모자란 돈의 합과 같다', () => {
    for (const p of [chosen(), { ...chosen(), debts }, { ...chosen(), debts, stage: 5 as const }]) for (let income = 0; income <= 6_000_000; income += 370_000) {
      const o = transferOrder(p, '2026-12-25', { income })
      expect(Object.values(o.amounts).reduce((a, b) => a + b, 0), `${income}`).toBe(income + o.short)
      expect(Math.min(...Object.values(o.amounts)), `${income}`).toBeGreaterThanOrEqual(0)
    }
  })
  test('마지막 단계에서는 월급날 세 번마다 저축 10% 인상을 한 번 묻는다', () => {
    let p: Program = { ...chosen(), stage: 5 }
    for (const day of ['2026-12-25', '2027-01-25', '2027-02-25']) { expect(raiseOffer(p)).toBeNull(); p = confirmTransfer(p, transferOrder(p, day), day, at(day), day) }
    expect(raiseOffer(p)).toBeLessThan(110_000)
    expect(raiseOffer({ ...p, raiseAsked: 3 })).toBeNull()
  })
})

test('알림은 보고일과 월급날에만 오고, 세 주를 놓치면 마지막으로 한 번 부르고 멈춘다', () => {
  const p = weeks(chosen(), [1_950_000])
  const said = Array.from({ length: 60 }, (_, i) => addDays('2026-12-08', i)).map(day => [day, moneyNotice('wallet-report', p, day)?.title]).filter(([, title]) => title)
  expect(said).toEqual([['2026-12-14', '보고하는 날입니다'], ['2026-12-21', '1주 치 보고가 없습니다'], ['2026-12-28', '2주 치 보고가 없습니다'], ['2027-01-04', '더는 부르지 않습니다']])
  expect(moneyNotice('wallet-payday', p, '2026-12-24')).toBeNull()
  expect(moneyNotice('wallet-payday', p, '2026-12-25')).toEqual({ title: '월급날입니다. 이체하세요', body: '생활비 930,000원, 상환·모임 0원, 저축 1,270,000원.' })
  expect(moneyNotice('wallet-payday', confirmTransfer(p, transferOrder(p, '2026-12-25'), 't', at('2026-12-25'), '2026-12-25'), '2026-12-25')).toBeNull()
  for (const kind of ['wallet-report', 'wallet-payday'] as const) expect(moneyNotice(kind, null, DAY)).toBeNull()
})

test('체험 예시는 어느 날짜에 열어도 이름대로의 상태다', () => {
  for (let i = 0; i < 400; i += 7) {
    const today = addDays('2026-12-24', i)
    const line = Object.fromEntries(sampleStages.map(({ id }) => [id, walletView(sampleProgram(today, id), today).action.label]))
    expect(line, today).toEqual({ closed: '개통하기', measure: '단말기 보기', verdict: '판정서 보기', rest: '단말기 보기', due: '보고하기', payday: '지시서 보기' })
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

  test('카드 네 장을 긁으면 명세서가 나오고, 4주를 지키면 승인된다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    // Drag, the green key, the keyboard: three ways through the same groove.
    const card = (await button(page, '월급 카드 긁기').boundingBox())!
    await page.mouse.move(card.x + 20, card.y + 15)
    await page.mouse.down()
    await page.mouse.move(card.x + 120, card.y + 15, { steps: 4 })
    await page.mouse.up()
    await expect(button(page, '월급 카드 긁기')).toBeVisible() // Let go halfway: nothing happens.
    await page.mouse.move(card.x + 20, card.y + 15)
    await page.mouse.down()
    await page.mouse.move(card.x + 1200, card.y + 15, { steps: 6 })
    await page.mouse.up()
    await button(page, '긁기').click()
    await expect(button(page, '생활비 카드 긁기')).toBeVisible()
    await page.keyboard.type('3750001')
    await page.keyboard.press('Backspace')
    await expect(page.locator('output')).toHaveText('375,000')
    await button(page, '긁기').click()
    await button(page, '상환·모임 카드 긁기').press('Enter')
    const paper = page.getByRole('region', { name: '단계 판정서' })
    await expect(paper).toContainText('승인')
    await expect(paper).toContainText('3단계 빚 정리')
    await button(page, '확인').click()
    await expect(page.getByRole('region', { name: '주간 명세서' })).toContainText('12월 24일')
    await button(page, '오늘 보고 고치기').click()
    await expect(button(page, '월급 카드 긁기')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('넘긴 주는 이유를 보고해야 다음으로 간다', async ({ page }) => {
    await stage(page, '보고일, 승인 앞')
    await button(page, '보고하기').click()
    for (let i = 0; i < 2; i++) await button(page, '긁기').click()
    await page.keyboard.type('300000')
    for (let i = 0; i < 2; i++) await button(page, '긁기').click()
    await expect(page.getByRole('heading', { name: '놀 돈을 75,000원 넘겼습니다.' })).toBeVisible()
    await expect(button(page, '지금 보고')).toHaveCount(0)
    await expect(button(page, '이유 보고')).toBeDisabled()
    await page.getByRole('textbox').fill('친구 생일 저녁')
    await page.keyboard.press('Enter')
    await expect(page.locator('output')).toHaveText('45,000원')
    await expect(page.getByRole('region', { name: '주간 명세서' })).toContainText('친구 생일 저녁')
  })

  test('판정을 고르고, 월급날에 이체하고, 잠긴 통장은 신고하고 뺀다', async ({ page }) => {
    await stage(page, '측정 끝')
    await expect(page.getByRole('region', { name: '측정 판정서' })).toContainText('불가능')
    await expect(button(page, '3 놀 돈')).toBeDisabled()
    await button(page, '1 기간').click()
    await expect(page.getByRole('region', { name: '단계 판정서' })).toContainText('승인')

    await stage(page, '월급날')
    await expect(page.getByRole('region', { name: '이체 지시서' })).toContainText('카드론부터 갚습니다')
    await button(page, '월급 금액').click()
    await page.keyboard.type('2600000')
    await button(page, '확인').click()
    await expect(page.getByRole('region', { name: '이체 지시서' })).toContainText('월급 2,600,000')
    await button(page, '이체했습니다').click()
    await expect(page.getByRole('region', { name: '이체 확인서' })).toBeVisible()

    await stage(page, '평소')
    await button(page, '인출 신고').click()
    await button(page, '저축').click()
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
    await expect(page.getByText('놀 돈은 월급날에만 바꿉니다.')).toBeVisible()
    await page.getByRole('textbox', { name: '남은 금액 (원)' }).first().fill('7,000,000')
    await button(page, '학자금 남은 금액 고치기').click()
    await expect(page.getByRole('status')).toHaveText('학자금, 남은 금액을 고쳤습니다.')
    await button(page, '금').click()
    await page.getByRole('link', { name: '단말기' }).click()
    await expect(page.getByText(/금요일/)).toBeVisible()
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
