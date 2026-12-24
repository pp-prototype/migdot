import { expect, test, type Page } from '@playwright/test'
import {
  addDays, answer, awaits, carryOn, changes, checks, clashes, draftsFromGoals, fits, nextStep, onTime, ratioOf, readDesigns, shortfall, usualRatio, weeksNeeded,
  type Design, type Verdict,
} from '../supabase/functions/_shared/plan.ts'
import { openApp } from './helpers/shell'

const TODAY = '2026-12-24'
/** 120 pages, 2 hours for 4 pages, 6 hours a week: ten weeks. */
const novel = (patch: Partial<Design> = {}): Design => ({
  id: 'novel', createdAt: TODAY, title: '단편 소설', metric: { kind: 'number', name: '초고', unit: '쪽', from: 0, to: 120 }, drift: '', act: { what: '쓰기', hours: 2, amount: 4 },
  slots: [{ day: 2, part: 2, hours: 2 }, { day: 4, part: 2, hours: 2 }, { day: 6, part: 0, hours: 2 }], giveUp: '유튜브', due: addDays(TODAY, 70), ...patch,
})
const ended = (id: string, planned: number, verdict: Partial<Verdict> & { spent: number }, patch: Partial<Design> = {}): Design => {
  const { spent, ...rest } = verdict, start = '2026-01-01'
  return novel({ id, confirmedAt: start, due: addDays(start, planned), verdict: { result: 'done', why: '이유', endedAt: addDays(start, spent), at: addDays(start, spent), ...rest }, ...patch })
}

test.describe('목표 설계실 · 계산', () => {
  test('한 주 시간과 한 번의 양으로 걸리는 기간을 낸다', () => {
    expect(weeksNeeded(novel())).toBe(10)
    expect(fits(novel(), TODAY)).toBe(true)
    // Losing weight climbs the same stairs, and 0.1 steps do not add a week by rounding.
    expect(weeksNeeded(novel({ metric: { kind: 'number', name: '체중', unit: 'kg', from: 80, to: 77 }, act: { what: '운동', hours: 6, amount: .3 } }))).toBe(10)
    // A thing is measured in hours.
    expect(weeksNeeded(novel({ metric: { kind: 'thing', name: '사이트' }, act: { what: '제작', hours: 0, total: 31 } }))).toBe(6)
    expect(weeksNeeded(novel({ slots: [] }))).toBeNull()
  })

  test('기한이 짧으면 모자란 양과 바꿀 세 가지를 내 답으로 계산한다', () => {
    const tight = novel({ due: addDays(TODAY, 56) })
    expect(fits(tight, TODAY)).toBe(false)
    expect(shortfall(tight, TODAY)).toBe(24)
    const by = changes(tight, TODAY)!
    expect(by).toEqual({ due: addDays(TODAY, 70), weeks: 10, hours: 7.5, target: 96 })
    expect(fits({ ...tight, due: by.due }, TODAY)).toBe(true)
    expect(fits({ ...tight, slots: [{ day: 1, part: 2, hours: by.hours }] }, TODAY)).toBe(true)
    expect(fits({ ...tight, metric: { kind: 'number', name: '초고', unit: '쪽', from: 0, to: by.target! } }, TODAY)).toBe(true)
  })

  test('초안은 오늘부터, 확정한 설계도는 확정한 날부터 센다', () => {
    expect(fits(novel(), addDays(TODAY, 7))).toBe(false)
    expect(fits(novel({ confirmedAt: TODAY }), addDays(TODAY, 7))).toBe(true)
  })
})

test.describe('목표 설계실 · 질문 순서', () => {
  test('답하지 않은 첫 질문을 묻는다', () => {
    const step = (patch: Partial<Design>, all: Design[] = []) => nextStep(novel(patch), all, TODAY)
    expect(step({ metric: undefined })).toBe('metric')
    expect(step({ metric: { kind: 'thing', name: '매일 운동하기' } })).toBe('result')
    expect(step({ metric: { kind: 'thing', name: '화면 크기' }, drift: undefined })).toBe('drift')
    expect(step({ act: undefined })).toBe('act')
    expect(step({ slots: [] })).toBe('slots')
    expect(step({ giveUp: '' })).toBe('giveUp')
    expect(step({ due: undefined })).toBe('due')
    // A draft left until its due day passed asks for the due day again.
    expect(step({ due: addDays(TODAY, -3) })).toBe('due')
    expect(step({ due: addDays(TODAY, 56) })).toBe('fit')
    expect(step({})).toBe('confirm')
    expect(checks(novel(), [], TODAY)).toEqual({ metric: true, time: true, period: true })
    expect(checks(novel({ due: addDays(TODAY, 56) }), [], TODAY)).toEqual({ metric: true, time: true, period: false })
  })

  test('확정한 다른 설계도와 시간이 겹치면 묻고, 끝난 설계도와 초안은 보지 않는다', () => {
    const other = novel({ id: 'guitar', title: '기타', confirmedAt: TODAY })
    expect(clashes(novel(), [other])).toHaveLength(3)
    expect(nextStep(novel(), [other], TODAY)).toBe('clash')
    expect(nextStep(novel({ clashOk: true }), [other], TODAY)).toBe('confirm')
    expect(clashes(novel(), [novel({ id: 'draft' }), ended('old', 70, { spent: 70 })])).toHaveLength(0)
  })

  test('지난 설계가 보통 더 걸렸으면 기한을 다시 묻는다', () => {
    const past = [ended('a', 100, { spent: 140 }), ended('b', 100, { spent: 160 })]
    expect(nextStep(novel(), past.slice(0, 1), TODAY)).toBe('confirm')
    expect(nextStep(novel(), past, TODAY)).toBe('ratio')
    expect(nextStep(novel({ ratioOk: true }), past, TODAY)).toBe('confirm')
  })

  test('앞의 답을 고치면 거기에 기댄 답만 거둔다', () => {
    const d = novel({ resultOk: true, clashOk: true, ratioOk: true })
    expect(answer(d, { metric: { kind: 'number', name: '초고', unit: '쪽', from: 0, to: 96 } })).toMatchObject({ act: d.act, clashOk: true })
    expect(answer(d, { metric: { kind: 'thing', name: '책' } }).act).toBeUndefined()
    expect(answer(d, { slots: [] }).clashOk).toBeUndefined()
    expect(answer(d, { due: TODAY }).ratioOk).toBeUndefined()
    expect(answer(d, { due: TODAY, ratioOk: true }).ratioOk).toBe(true)
  })
})

test.describe('목표 설계실 · 판정과 정확도', () => {
  test('걸린 배수는 이룬 것은 그대로, 일부는 어림하고, 잴 수 없으면 비운다', () => {
    expect(ratioOf(ended('a', 100, { spent: 160 }))).toEqual({ ratio: 1.6, guess: false })
    expect(ratioOf(ended('b', 70, { spent: 70, result: 'part', value: 60 }))).toEqual({ ratio: 2, guess: true })
    expect(ratioOf(ended('c', 70, { spent: 70, result: 'part' }))).toBeNull()
    expect(ratioOf(ended('d', 70, { spent: 70, result: 'miss' }))).toBeNull()
    expect(ratioOf(novel())).toBeNull()
  })

  test('보통은 가운데 값이고, 기한 안에 이룬 것만 센다', () => {
    const all = [ended('a', 100, { spent: 80 }), ended('b', 100, { spent: 140 }), ended('c', 100, { spent: 500 }), ended('d', 100, { spent: 100, result: 'miss' })]
    expect(usualRatio(all)).toBe(1.4)
    expect(onTime(all)).toEqual({ hit: 1, all: 4 })
  })

  test('기한 다음 날부터 판정을 기다리고, 남은 만큼 다시 설계한다', () => {
    const d = novel({ confirmedAt: TODAY })
    expect(awaits(d, d.due!)).toBe(false)
    expect(awaits(d, addDays(d.due!, 1))).toBe(true)
    const next = carryOn(ended('a', 70, { spent: 70, result: 'part', value: 84 }), 'new', TODAY)
    expect(next).toMatchObject({ id: 'new', from: 'a', metric: { from: 84, to: 120 }, drift: '' })
    expect(next.confirmedAt ?? next.verdict ?? next.due).toBeUndefined()
  })
})

test('옛 Objective는 진행과 대기만 초안이 된다', () => {
  const goal = (id: string, state: string, end: string | null = null) => ({ id, title: `목표 ${id}`, state, end })
  const ws = {
    version: 1,
    goals: [goal('run', 'active', addDays(TODAY, 40)), goal('wait', 'waiting'), goal('done', 'achieved'), goal('stop', 'stopped'), goal('late', 'active', addDays(TODAY, -5))],
    measures: [
      { goalId: 'run', kind: 'number', versions: [{ title: '사용자', start: 0, target: 50, unit: '명' }, { title: '사용자', start: 0, target: 30, unit: '명' }] },
      { goalId: 'wait', kind: 'deliverable', versions: [{ title: '완주', doneWhen: '공식 기록증' }] },
      { goalId: 'late', kind: 'number', versions: [{ title: '글', target: 10 }] },
    ],
  }
  expect(readDesigns(ws)).toBeNull()
  expect(draftsFromGoals(ws, TODAY)).toEqual([
    { id: 'run', createdAt: TODAY, title: '목표 run', metric: { kind: 'number', name: '사용자', unit: '명', from: 0, to: 30 }, due: addDays(TODAY, 40) },
    { id: 'wait', createdAt: TODAY, title: '목표 wait', metric: { kind: 'thing', name: '공식 기록증' } },
    { id: 'late', createdAt: TODAY, title: '목표 late' },
  ])
  expect(draftsFromGoals(null, TODAY)).toEqual([])
})

const coach = (page: Page) => page.getByRole('region', { name: '코치의 질문' })
const drawing = (page: Page) => page.getByRole('img', { name: /^계단 도면/ })

for (const [name, viewport] of [['데스크톱', { width: 1440, height: 900 }], ['모바일', { width: 400, height: 860 }]] as const) {
  test.describe(`목표 설계실 · ${name}`, () => {
    test.use({ viewport })

    test('질문에 하나씩 답해 설계도를 확정한다', async ({ page }) => {
      await page.goto('/')
      await openApp(page, '목표 설계실')
      await page.getByRole('button', { name: '처음', exact: true }).click()
      const panel = coach(page)
      const answerIt = () => panel.getByRole('button', { name: /답하기$/ }).click()
      await expect(panel.getByRole('heading')).toHaveText('무엇을 이루고 싶습니까?')
      await panel.getByLabel('이루고 싶은 것').fill('하프 마라톤 완주')
      await answerIt()
      await expect(panel.getByRole('heading')).toHaveText('이뤘다는 걸 무엇으로 알 수 있습니까?')
      await panel.getByLabel('재는 것').fill('매주 달리기')
      await panel.getByLabel('목표').fill('21')
      await panel.getByLabel('단위').fill('km')
      await answerIt()
      await expect(panel.getByRole('heading')).toHaveText('그것은 할 일입니까, 결과입니까?')
      await panel.getByRole('button', { name: '할 일입니다' }).click()
      await panel.getByLabel('재는 것').fill('한 번에 달린 거리')
      await answerIt()
      await panel.getByRole('button', { name: '그럴 수 있습니다' }).click()
      await panel.getByLabel('무엇을 지켜야').fill('아프면 쉰다')
      await answerIt()
      await panel.getByLabel('할 일').fill('달리기')
      await panel.getByLabel('한 번에 쓰는 시간').fill('1')
      await panel.getByLabel('그때 나아가는 양').fill('0.5')
      await answerIt()
      await panel.getByRole('button', { name: '화요일 저녁', exact: true }).click()
      await panel.getByRole('button', { name: '토요일 아침', exact: true }).click()
      await panel.getByRole('button', { name: '토요일 아침 30분 늘리기' }).click()
      await panel.getByRole('button', { name: '토요일 아침 30분 늘리기' }).click()
      await panel.getByRole('button', { name: '한 주 3시간으로 답하기' }).click()
      await panel.getByLabel('빠지는 것').fill('화요일 드라마')
      await answerIt()
      await panel.getByRole('button', { name: '12주 뒤' }).click()
      // The drawing already shows the gap before the answer is given.
      await expect(drawing(page)).toHaveAccessibleName(/기한까지 12주\. 3km 모자람/)
      await answerIt()
      await expect(panel.getByRole('heading')).toHaveText('이 속도면 14주 걸립니다. 12주 안에 끝내려면 무엇을 바꾸겠습니까?')
      await expect(panel.getByRole('listitem').filter({ hasText: '기간' })).toContainText('남음')
      await panel.getByRole('button', { name: /^목표/ }).click()
      await expect(panel.getByRole('heading')).toContainText('이대로 확정하겠습니까?')
      await panel.getByRole('button', { name: '설계 확정' }).click()
      await expect(panel.getByRole('heading')).toContainText('지나면 묻겠습니다.')
      const sheet = page.getByRole('article', { name: '하프 마라톤 완주' })
      await expect(sheet).toHaveAttribute('data-state', 'inked')
      await expect(sheet.getByRole('button', { name: /고치기/ })).toHaveCount(0)
      await expect(sheet).toContainText('0km에서 18km까지')
      await page.getByRole('link', { name: '설계도 걸어 두기' }).click()
      await expect(page.getByRole('link', { name: /하프 마라톤 완주/ })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    })

    test('기한이 끝난 설계도를 첫 화면에서 판정하고 이어서 설계한다', async ({ page }) => {
      await page.goto('/goal-keeper')
      await page.getByRole('button', { name: '기한 끝', exact: true }).click()
      const panel = coach(page)
      await expect(panel.getByRole('heading')).toHaveText('10주가 지났습니다. 계획대로 됐습니까?')
      // The one-minute floor starts on the first screen.
      const box = await panel.getByRole('button', { name: '일부' }).boundingBox()
      expect(box!.y + box!.height).toBeLessThan(viewport.height)
      await panel.getByRole('button', { name: '일부' }).click()
      await expect(panel.getByRole('button', { name: '판정하기' })).toBeDisabled()
      await panel.getByLabel('무엇이 계획과 달랐습니까?').fill('2주를 쉬었다')
      await panel.getByLabel(/어디까지 갔습니까/).fill('84')
      await panel.getByRole('button', { name: '판정하기' }).click()
      await expect(panel.getByRole('heading')).toHaveText('일부. 계획의 1.4배가 걸릴 속도였습니다.')
      await panel.getByRole('button', { name: '이어서 다시 설계' }).click()
      await expect(coach(page).getByRole('heading')).toHaveText('무엇을 하면 그 숫자가 움직입니까?')
      await expect(page.getByRole('article', { name: '단편 소설 초고 끝내기' })).toContainText('84쪽에서 120쪽까지')
      await page.getByRole('link', { name: '정확도', exact: true }).click()
      await expect(page.getByText('판정 4번 가운데 1번을 기한 안에 이뤘습니다.')).toBeVisible()
      await expect(page.getByRole('list', { name: '설계도마다 걸린 배수' })).toContainText('1.4배 어림')
    })
  })
}

test('초안의 답을 고치고, 초안을 지운다', async ({ page }) => {
  await page.goto('/goal-keeper')
  await page.getByRole('link', { name: '이어서 답하기' }).click()
  const panel = coach(page)
  await expect(panel.getByRole('heading')).toContainText('이 속도면 10주 걸립니다.')
  await page.getByRole('button', { name: '빠지는 것 고치기' }).click()
  await expect(panel.getByLabel('빠지는 것')).toHaveValue('평일 밤 유튜브')
  await panel.getByRole('button', { name: '고치지 않고 돌아가기' }).click()
  await panel.getByRole('button', { name: /^한 주 시간/ }).click()
  await expect(panel).toContainText('한 주 7시간 30분이 필요합니다')
  await panel.getByRole('button', { name: '목요일 저녁 30분 늘리기' }).click()
  await panel.getByRole('button', { name: '토요일 아침 30분 늘리기' }).click()
  await panel.getByRole('button', { name: '토요일 아침 30분 늘리기' }).click()
  await panel.getByRole('button', { name: '한 주 7시간 30분으로 답하기' }).click()
  // The preview's earlier plans usually took longer than planned.
  await expect(panel.getByRole('heading')).toHaveText(/^지난 설계는 보통 계획의 1\.\d배가 걸렸습니다\. 그래도 8주입니까\?$/)
  await page.getByRole('button', { name: '초안 지우기' }).click()
  await page.getByRole('button', { name: '지우기', exact: true }).click()
  await expect(page.getByRole('heading', { name: '다음 판정은', exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: /단편 소설/ })).toHaveCount(0)
})
