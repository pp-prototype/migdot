import { expect, test } from '@playwright/test'
import { addDays, emptyWorkspace, isWorkspace, seoulToday, weekdayOf, type Measurement, type Workspace } from '../src/modules/hangjeok/model'
import { dailyValues, directionOf, trendNote, trendOf, windowAverage } from '../src/modules/hangjeok/trend'
import { addRule, archiveRule, practice, setLog, setMode } from '../src/modules/hangjeok/log'
import { addPort, editPort, evaluatePort, noCriteria, reachPort } from '../src/modules/hangjeok/voyage'
import { confirmReturn, dismissReturn, openReturn, planReturn, returnStats, triggerGuides } from '../src/modules/hangjeok/returns'
import { nextReviewDay, reviewDue, saveReview, snapshotNotes, upcomingReview, weekSnapshot } from '../src/modules/hangjeok/review'
import { addMeasurement, completeSetup, toggleRepresentative } from '../src/modules/hangjeok/records'
import { hangjeokView } from '../src/modules/hangjeok/today'
import { destinationProgress, seaStatus, setDestination } from '../src/modules/hangjeok/status'
import { applyPlan, arrivalSentence, chapters, healthySteps, healthyWeeks, latestCheck, openChapters, plannedFrom, readCheck, spreadTargets } from '../src/modules/hangjeok/plan'

/* 2026-12-14 is a Monday. */
const MON = '2026-12-14'
const SUN = '2026-12-20'

function m(day: string, weightKg: number, patch: Partial<Measurement> = {}): Measurement {
  return { id: `${day}-${weightKg}`, day, time: '07:30', weightKg, source: 'scale', conditions: '', representative: false, ...patch }
}
function ws(patch: Partial<Workspace> = {}): Workspace {
  const base = emptyWorkspace()
  return { ...base, settings: { ...base.settings, onboarded: true }, ...patch }
}
/** One weight a day for `count` days ending on `end`. */
function series(end: string, values: number[]): Measurement[] {
  return values.map((v, i) => m(addDays(end, i - values.length + 1), v))
}

test.describe('항적 날짜와 형식', () => {
  test('서울 자정과 요일을 계산한다', () => {
    expect(seoulToday(Date.parse('2026-12-13T14:59:00Z'))).toBe('2026-12-13')
    expect(seoulToday(Date.parse('2026-12-13T15:00:00Z'))).toBe(MON)
    expect(weekdayOf(MON)).toBe(1)
    expect(weekdayOf(SUN)).toBe(7)
  })
  test('워크스페이스 모양을 검사한다', () => {
    expect(isWorkspace(emptyWorkspace())).toBe(true)
    expect(isWorkspace({ version: 1, rules: [] })).toBe(false)
  })
})

test.describe('항적도 추세', () => {
  test('QA-06 측정 2일이면 7일 평균을 내지 않는다', () => {
    const trend = trendOf(ws({ measurements: [m(MON, 101), m(addDays(MON, -2), 100)] }), MON)
    expect(trend.current).toEqual({ avg: null, days: 2 })
    expect(trend.delta).toBeNull()
    expect(trendNote(trend)).toContain('판단을 미룹니다')
  })

  test('측정일 3일부터 평균을 내고 빈 날은 채우지 않는다', () => {
    const values = dailyValues([m(MON, 100), m(addDays(MON, -3), 101), m(addDays(MON, -6), 102)])
    expect(windowAverage(values, MON)).toEqual({ avg: 101, days: 3 })
    expect(windowAverage(values, addDays(MON, 1)).days).toBe(2)
  })

  test('QA-07 같은 날 중복 측정은 대표값만 반영하고 원본은 남긴다', () => {
    const morning = m(MON, 100, { id: 'a', time: '07:00' })
    const night = m(MON, 102, { id: 'b', time: '22:00' })
    expect(dailyValues([morning, night]).get(MON)).toBe(102)
    const chosen = toggleRepresentative(ws({ measurements: [morning, night] }), 'a')
    expect(dailyValues(chosen.measurements).get(MON)).toBe(100)
    expect(chosen.measurements).toHaveLength(2)
    expect(dailyValues(toggleRepresentative(chosen, 'a').measurements).get(MON)).toBe(102)
  })

  test('이전 7일도 3일 이상이어야 비교한다', () => {
    const thisWeek = series(MON, [100, 100, 100])
    expect(trendOf(ws({ measurements: thisWeek }), MON).delta).toBeNull()
    const both = [...series(addDays(MON, -7), [101, 101, 101]), ...thisWeek]
    expect(trendOf(ws({ measurements: both }), MON).delta).toBeCloseTo(-1)
  })

  test('QA-08 하루 늘어난 체중은 경고나 제한 없이 한 주 흐름으로만 본다', () => {
    const measurements = [...series(addDays(MON, -7), [100, 100, 100]), ...series(MON, [100, 100, 100.1])]
    const trend = trendOf(ws({ measurements }), MON)
    expect(directionOf(trend.delta)).toBe('flat')
    const up = trendOf(ws({ measurements: [...series(addDays(MON, -7), [100, 100, 100]), ...series(MON, [101, 101, 101])] }), MON)
    expect(trendNote(up)).toContain('결론 내리지 않습니다')
    expect(trendNote(up)).not.toMatch(/굶|줄이|더 운동|칼로리/)
  })

  test('기준점이 없으면 첫 측정일 값을 기준으로 한다', () => {
    const trend = trendOf(ws({ measurements: [m(addDays(MON, -20), 104), ...series(MON, [101, 101, 101])] }), MON)
    expect(trend.baseline).toBe(104)
    expect(trend.sinceBaseline).toBeCloseTo(-3)
    expect(trend.lastDay).toBe(MON)
  })
})

test.describe('오늘 일지와 실천율', () => {
  function withRules() {
    let w = ws()
    w = addRule(w, '적정량 먹기', ['cruise', 'anchor', 'port'], addDays(MON, -10))
    w = addRule(w, '예정된 운동', ['cruise'], addDays(MON, -10))
    return { w, meal: w.rules[0].id, workout: w.rules[1].id }
  }

  test('QA-02 기록하지 않은 날은 실패가 아니라 미기록으로 센다', () => {
    const { w } = withRules()
    const p = practice(w, MON, MON)
    expect(p).toMatchObject({ applicable: 2, recorded: 0, unlogged: 2, rate: null, recordRate: 0 })
  })

  test('QA-03 정박일에는 운동이 분모에서 빠진다', () => {
    const { w, meal } = withRules()
    const anchored = setLog(setMode(w, MON, 'anchor'), meal, MON, 'completed')
    expect(practice(anchored, MON, MON)).toMatchObject({ applicable: 1, recorded: 1, completed: 1, rate: 1 })
  })

  test('일부는 완료에 넣지 않고 해당 없음은 분모에서 뺀다', () => {
    const { w, meal, workout } = withRules()
    const logged = setLog(setLog(w, meal, MON, 'partial'), workout, MON, 'not_applicable')
    expect(practice(logged, MON, MON)).toMatchObject({ applicable: 1, recorded: 1, partial: 1, completed: 0, rate: 0 })
  })

  test('하루 한 약속에 기록은 하나이고 지우면 미기록으로 돌아간다', () => {
    const { w, meal } = withRules()
    const twice = setLog(setLog(w, meal, MON, 'completed'), meal, MON, 'not_completed')
    expect(twice.logs).toHaveLength(1)
    expect(twice.logs[0].status).toBe('not_completed')
    expect(setLog(twice, meal, MON, null).logs).toHaveLength(0)
  })

  test('보관한 약속은 보관 전 기록만 남기고 다시 분류하지 않는다', () => {
    const { w, workout } = withRules()
    const before = setLog(w, workout, addDays(MON, -1), 'completed')
    const archived = archiveRule(before, workout, MON)
    expect(practice(archived, addDays(MON, -1), addDays(MON, -1)).completed).toBe(1)
    expect(practice(archived, MON, MON).applicable).toBe(1)
  })
})

test.describe('항로와 기항지', () => {
  const criteria = { ...noCriteria(), avgMax: 99.9, holdWeeks: 1 }

  test('데이터가 부족하면 도착을 확인할 수 없다', () => {
    const w = addPort(ws({ measurements: series(MON, [99, 99]) }), { title: '첫 번째 변화', note: '', criteria }, addDays(MON, -30))
    expect(evaluatePort(w, w.ports[0], MON).state).toBe('insufficient')
    expect(() => reachPort(w, w.ports[0].id, MON)).toThrow()
  })

  test('조건을 채워도 사용자가 확인해야 도착하고 두 번 확인해도 하나만 남는다', () => {
    const w = addPort(ws({ measurements: series(MON, [99.5, 99.4, 99.2]) }), { title: '첫 번째 변화', note: '', criteria }, addDays(MON, -30))
    expect(w.ports[0].status).toBe('sailing')
    expect(evaluatePort(w, w.ports[0], MON).state).toBe('ready')
    const reached = reachPort(w, w.ports[0].id, MON)
    expect(reached.ports[0].status).toBe('reached')
    expect(reachPort(reached, w.ports[0].id, MON).arrivals).toHaveLength(1)
  })

  test('QA-09 도착한 뒤 체중이 다시 늘어도 도착 기록은 남고 현재 상태는 따로 본다', () => {
    const w = addPort(ws({ measurements: series(MON, [99.5, 99.4, 99.2]) }), { title: '첫 번째 변화', note: '', criteria }, addDays(MON, -30))
    const reached = reachPort(w, w.ports[0].id, MON)
    const later = { ...reached, measurements: [...reached.measurements, ...series(addDays(MON, 7), [101, 101, 101])] }
    expect(later.arrivals).toHaveLength(1)
    expect(later.ports[0].status).toBe('reached')
    expect(evaluatePort(later, later.ports[0], addDays(MON, 7)).state).toBe('not_met')
  })

  test('QA-10 기항지를 고치면 이전 조건과 이력이 남는다', () => {
    const w = addPort(ws(), { title: '이전 기록을 넘어서', note: '', criteria: { ...noCriteria(), avgMax: 97 } }, MON)
    const edited = editPort(w, w.ports[0].id, { title: '이전 기록을 넘어서', note: '', criteria: { ...noCriteria(), avgMax: 98 } }, addDays(MON, 3))
    expect(edited.ports[0].version).toBe(2)
    expect(edited.ports[0].history).toEqual([{ at: addDays(MON, 3), title: '이전 기록을 넘어서', criteria: { ...noCriteria(), avgMax: 97 }, version: 1 }])
    expect(edited.ports[0].criteria.avgMax).toBe(98)
  })

  test('기간 조건은 출항일부터 센다', () => {
    const w = addPort(ws(), { title: '생활의 정착', note: '', criteria: { ...noCriteria(), minDays: 14 } }, MON)
    expect(evaluatePort(w, w.ports[0], addDays(MON, 13)).state).toBe('not_met')
    expect(evaluatePort(w, w.ports[0], addDays(MON, 14)).state).toBe('ready')
  })
})

test.describe('항로 복귀', () => {
  test('QA-04 과식 안내는 보상 행동을 요구하지 않는다', () => {
    for (const guide of Object.values(triggerGuides)) expect(guide).not.toMatch(/굶으세요|더 운동하세요|칼로리를 줄|단식하/)
    expect(triggerGuides.overate).toContain('다음 식사는 평소처럼')
  })

  test('QA-05 계획만 세운 복귀는 복귀율에 들어가지 않는다', () => {
    const opened = openReturn(ws(), 'overate', MON)
    const planned = planReturn(opened.ws, opened.id, '다음 식사를 평소처럼 먹기', MON)
    expect(returnStats(planned, MON, MON)).toEqual({ events: 1, resumed: 0, unconfirmed: 1, rate: 0 })
    const back = confirmReturn(planned, opened.id, addDays(MON, 1))
    expect(back.returns[0]).toMatchObject({ status: 'resumed', resumedAt: addDays(MON, 1) })
    expect(returnStats(back, MON, MON).rate).toBe(1)
  })

  test('계획 없이 바로 복귀 확인을 할 수 없고, 접은 복귀는 집계에서 빠진다', () => {
    const opened = openReturn(ws(), 'missed', MON)
    expect(() => confirmReturn(opened.ws, opened.id, MON)).toThrow()
    const dismissed = dismissReturn(opened.ws, opened.id)
    expect(returnStats(dismissed, MON, MON).events).toBe(0)
    expect(() => planReturn(dismissed, opened.id, '쉬기', MON)).toThrow()
  })
})

test.describe('주간 항해 회의', () => {
  test('항해 회의 요일을 찾는다', () => {
    const w = ws()
    expect(nextReviewDay(w, MON)).toBe(SUN)
    expect(nextReviewDay(w, SUN)).toBe(SUN)
    expect(reviewDue(w, SUN)).toBe(true)
    expect(reviewDue(w, MON)).toBe(false)
  })

  test('기록이 부족한 주를 부정적으로 평가하지 않는다', () => {
    const notes = snapshotNotes(weekSnapshot(ws(), SUN))
    expect(notes.join(' ')).toContain('기록이 없는 주도 항해의 일부')
    expect(notes.join(' ')).not.toMatch(/실패|부족합니다|나쁜/)
  })

  test('결정을 저장하고 유지 항해 전환은 단계를 바꾼다', () => {
    const saved = saveReview(ws(), SUN, 'switch_keep', '', SUN)
    expect(saved.settings.phase).toBe('keep')
    expect(saved.reviews[0]).toMatchObject({ start: MON, end: SUN, decision: 'switch_keep' })
    expect(reviewDue(saved, SUN)).toBe(false)
    expect(upcomingReview(saved, SUN)).toBe(addDays(SUN, 7))
    expect(() => saveReview(saved, SUN, 'keep', '', SUN)).toThrow()
  })
})

test.describe('출항 준비와 측정 기록', () => {
  test('QA-01 행동 목표와 항해 회의 요일만으로 시작한다', () => {
    const w = completeSetup(emptyWorkspace(), { purpose: '', rules: [{ title: '적정량 먹기', modes: ['cruise'] }, { title: ' ', modes: ['cruise'] }], reviewDay: 7, firstPort: '', constraints: '', weightVisible: true }, MON)
    expect(w.settings.onboarded).toBe(true)
    expect(w.rules).toHaveLength(1)
    expect(w.ports).toHaveLength(0)
    expect(() => completeSetup(emptyWorkspace(), { purpose: '', rules: [], reviewDay: 7, firstPort: '', constraints: '', weightVisible: true }, MON)).toThrow()
  })

  test('체중 범위를 벗어난 값은 저장하지 않는다', () => {
    expect(() => addMeasurement(ws(), { day: MON, time: '07:00', weightKg: 9, source: 'manual', conditions: '' })).toThrow()
    expect(addMeasurement(ws(), { day: MON, time: '07:00', weightKg: 99.94, source: 'manual', conditions: '' }).measurements[0].weightKg).toBe(99.9)
  })
})

test.describe('오늘 보드 카드', () => {
  test('QA-13 카드에 체중 수치를 올리지 않는다', () => {
    let w = addRule(ws({ measurements: series(MON, [100, 100, 100]) }), '적정량 먹기', ['cruise'], MON)
    w = setLog(w, w.rules[0].id, MON, 'completed')
    const view = hangjeokView(w, MON)
    expect(view.headline).toBe('오늘 일지 1 / 1 기록')
    expect(JSON.stringify(view)).not.toMatch(/kg/)
    expect(hangjeokView(w, SUN).headline).toContain('항해 회의')
    expect(hangjeokView(emptyWorkspace(), MON).action?.label).toBe('출항 준비')
  })
})

test.describe('항적 화면 · 로컬 체험', () => {
  test('선교에서 오늘 일지를 쓰고 정박일에는 운동이 빠진다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    await page.getByRole('navigation', { name: '내 앱' }).getByRole('link', { name: '항적' }).click()
    await expect(page).toHaveURL('/hangjeok')
    await expect(page.getByRole('region', { name: '지금 기항지' })).toContainText('첫 번째 변화')
    const dashboard = page.getByRole('region', { name: '항해 대시보드' })
    await expect(dashboard.getByRole('group', { name: '목표' })).toContainText('가벼워진 일상')
    await expect(dashboard.getByRole('group', { name: '항해 상태' })).toContainText('항로 복귀 중')
    await expect(dashboard.getByRole('list', { name: '기항지 3곳 중 1곳 도착' })).toBeVisible()
    await expect(page.getByText('항적(航跡)은 배가 지나간 뒤')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('bridge-desktop.png'), fullPage: true })

    const entries = page.getByRole('list', { name: '오늘의 약속' })
    await entries.getByRole('group', { name: '좋아하는 메인 메뉴 즐기기 기록' }).getByRole('button', { name: /일부/ }).click()
    await expect(entries.getByRole('group', { name: '좋아하는 메인 메뉴 즐기기 기록' }).getByRole('button', { name: /일부/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(entries.getByRole('group', { name: '예정된 운동 하기 기록' })).toBeVisible()
    await page.getByRole('radio', { name: '정박' }).check({ force: true })
    await expect(entries.getByRole('group', { name: '예정된 운동 하기 기록' })).toHaveCount(0)
    await expect(entries).toContainText('정박일에는 해당 없음')

    await page.setViewportSize({ width: 400, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('bridge-mobile.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  test('QA-04 항로 복귀는 보상 행동 없이 다음 행동을 고르고, 돌아온 것은 따로 확인한다', async ({ page }, testInfo) => {
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '항로 복귀' }).first().click()
    const dialog = page.getByRole('dialog', { name: '항로 복귀' })
    await dialog.getByText('계획보다 많이 먹었어요').click()
    await expect(dialog).toContainText('다음 식사는 평소처럼')
    await expect(dialog).not.toContainText(/굶으세요|칼로리를 줄|단식/)
    await expect(dialog).toContainText('가벼운 몸으로')
    await page.screenshot({ path: testInfo.outputPath('return-sheet.png') })
    await dialog.getByRole('button', { name: '이 행동으로 돌아가기' }).click()
    await expect(dialog).toHaveCount(0)
    const back = page.getByRole('region', { name: '돌아가는 중' })
    await expect(back.getByRole('listitem')).toHaveCount(2)
    await back.getByRole('listitem').first().getByRole('button', { name: '돌아왔어요' }).click()
    await expect(back.getByRole('listitem')).toHaveCount(1)
    await back.getByRole('button', { name: '돌아왔어요' }).click()
    await expect(page.getByRole('group', { name: '항해 상태' })).toContainText('순항 중')
  })

  test('항로·항적도·측정 기록·항해 회의를 오간다', async ({ page }, testInfo) => {
    await page.goto('/hangjeok/voyage')
    await expect(page.getByRole('region', { name: '도착 기록' })).toContainText('생활의 정착')
    await expect(page.getByRole('button', { name: '도착 확인' }).first()).toBeDisabled()
    await page.screenshot({ path: testInfo.outputPath('voyage.png'), fullPage: true })

    await page.getByRole('link', { name: '항적도' }).click()
    await expect(page.getByRole('img', { name: /항적도/ })).toBeVisible()
    await page.getByRole('button', { name: '표 펼치기' }).click()
    await expect(page.getByRole('table')).toContainText('100.7kg')
    await page.screenshot({ path: testInfo.outputPath('chart.png'), fullPage: true })

    await page.getByRole('link', { name: '측정 기록' }).click()
    await page.getByRole('textbox', { name: '체중 kg' }).fill('100.4')
    await page.getByRole('button', { name: '측정 저장' }).click()
    await expect(page.getByRole('list', { name: '측정 기록' })).toContainText('100.4kg')
    await expect(page.getByRole('list', { name: '측정 기록' })).toContainText('이날 대표값')

    await page.getByRole('link', { name: '항해 회의' }).click()
    const decide = page.getByRole('button', { name: '오늘 미리 회의하기' })
    const keep = page.getByText('유지 항해로 전환')
    await decide.or(keep).first().waitFor()
    if (await decide.isVisible()) await decide.click()
    await keep.click()
    await page.getByRole('button', { name: '회의 기록 저장' }).click()
    await expect(page.getByRole('region', { name: '지난 항해 회의' })).toContainText('유지 항해로 전환')
    await page.screenshot({ path: testInfo.outputPath('review.png'), fullPage: true })
    await page.getByRole('link', { name: '항로', exact: true }).click()
    await expect(page.getByRole('radio', { name: '유지 항해' })).toBeChecked()
  })

  test('대시보드 맨 위 목표에서 항로를 단계별로 설계하고 지속 가능성을 점검한다', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/hangjeok')
    const goal = page.getByRole('group', { name: '목표' })
    await expect(goal).toContainText('가벼워진 일상')
    await expect(goal.getByRole('list', { name: '기항지 3곳 중 1곳 도착' })).toBeVisible()
    await expect(goal).toContainText('살펴볼 곳 1곳')

    await goal.getByRole('button', { name: '항로 설계 고치기' }).click()
    const plan = page.getByRole('form', { name: '항로 설계' })
    await plan.getByLabel('목적지', { exact: true }).fill('계단을 가볍게 오르는 일상')
    await plan.getByLabel(/목표 체중/).fill('92')
    await plan.getByRole('button', { name: '다음' }).click()

    await expect(plan).toContainText('이미 항로에 있는 기항지 · 생활의 정착 → 첫 번째 변화 → 이전 기록을 넘어서')
    await plan.getByRole('checkbox', { name: /가벼워진 일상/ }).check()
    await plan.getByRole('button', { name: '다음' }).click()
    await expect(plan.getByRole('alert')).toContainText('평균 체중 조건')
    await expect(plan.getByText('숫자를 무엇으로 적을지 모르겠다면')).toBeVisible()
    await expect(plan).toContainText('일주일에 0.5~1kg')
    await expect(plan).toContainText('도착 기준 체중을 적어 주세요')
    await plan.getByRole('button', { name: '건강한 속도로 채우기' }).click()
    await expect(plan.getByLabel('가벼워진 일상 도착 기준 체중')).toHaveValue('98')
    await expect(plan).toContainText('최근 7일 평균 체중이 98.0kg 이하가 되면 도착을 확인할 수 있어요')
    await expect(plan).toContainText(/지금보다 2\.9kg 가벼운 곳 · 건강한 속도\(주 0\.5~1kg\)로 약 3~6주 거리/)
    await page.screenshot({ path: testInfo.outputPath('pace.png'), fullPage: true })
    await plan.getByRole('button', { name: '지금 평균에서 목적지까지 똑같이 나눠 채우기' }).click()
    await expect(plan.getByLabel('가벼워진 일상 도착 기준 체중')).toHaveValue('92')
    await plan.getByRole('button', { name: '다음' }).click()

    await plan.getByRole('radiogroup', { name: /배고픔을 참으며/ }).getByText('네').click()
    await expect(plan.getByText('살펴볼 곳 2곳')).toBeVisible()
    await expect(plan).not.toContainText(/굶|보상 운동/)
    await page.screenshot({ path: testInfo.outputPath('planner.png'), fullPage: true })
    await plan.getByRole('button', { name: '다음' }).click()
    await expect(plan).toContainText('가벼워진 일상 — 7일 평균 92.0kg 이하')
    await plan.getByRole('button', { name: '항로 저장' }).click()

    await expect(plan).toHaveCount(0)
    await expect(goal).toContainText('계단을 가볍게 오르는 일상')
    await expect(goal.getByRole('list', { name: '기항지 4곳 중 1곳 도착' })).toBeVisible()
    await expect(goal).toContainText('살펴볼 곳 2곳')
    await page.screenshot({ path: testInfo.outputPath('goal.png') })
  })

  test('출항 전에는 할 일과 출항 후 열릴 대시보드를 먼저 보여 준다', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '출항 전부터 체험하기' }).click()
    const guide = page.getByRole('region', { name: '출항 준비 안내' })
    await expect(guide).toContainText('약속을 고르고 출항하면 항해 대시보드가 열려요')
    await expect(guide.getByRole('group', { name: '출항 후 열리는 칸' })).toContainText('이번 주 약속')
    await page.screenshot({ path: testInfo.outputPath('departure-desktop.png') })

    const bar = page.getByRole('group', { name: '출항 준비 상태' })
    await expect(bar).toContainText('약속 4개')
    await expect(bar).toContainText('항해 회의 일요일')
    for (const box of await page.getByRole('region', { name: '작은 약속 고르기' }).getByRole('checkbox').all()) await box.uncheck()
    await expect(bar).toContainText('약속을 하나 이상 골라 주세요')
    await expect(bar.getByRole('button', { name: '출항하고 대시보드 열기' })).toBeDisabled()
    await page.getByRole('checkbox', { name: '밥은 부담 없는 적정량으로 먹기' }).check()
    await bar.getByRole('button', { name: '출항하고 대시보드 열기' }).click()

    await expect(guide).toHaveCount(0)
    await expect(page.getByRole('group', { name: '목표' })).toContainText('아직 목표가 없어요')
    await expect(page.getByRole('button', { name: '목표 만들기' })).toBeVisible()

    await page.setViewportSize({ width: 400, height: 860 })
    await page.reload()
    await page.getByRole('button', { name: '출항 전부터 체험하기' }).click()
    await expect(page.getByRole('region', { name: '출항 준비 안내' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('departure-mobile.png') })
  })

  test('지속 가능성은 대시보드에서 바로 다시 점검할 수 있다', async ({ page }) => {
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '다시 점검' }).click()
    const plan = page.getByRole('form', { name: '항로 설계' })
    await expect(plan.getByRole('group', { name: '이 항로, 오래 갈 수 있을까요' })).toBeVisible()
    await plan.getByRole('radiogroup', { name: /진료 중인 질환/ }).getByText('아니요').click()
    await expect(plan.getByText('이어 갈 수 있는 항로')).toBeVisible()
    await plan.getByRole('button', { name: '다음' }).click()
    await plan.getByRole('button', { name: '항로 저장' }).click()
    await expect(page.getByRole('group', { name: '목표' })).toContainText('이어 갈 수 있는 항로')
  })

  test('QA-13 체중 수치를 숨기면 선교와 항적도에서 kg이 사라진다', async ({ page }) => {
    await page.goto('/hangjeok/settings')
    await page.getByLabel(/체중 수치 숨기기/).check()
    await page.getByRole('link', { name: '선교' }).click()
    await expect(page.getByRole('region', { name: '최근 항적' })).not.toContainText('kg')
    await expect(page.getByRole('region', { name: '지금 기항지' })).not.toContainText('99.9')
    await expect(page.getByRole('region', { name: '지금 기항지' })).toContainText('기항지 범위 안')
    await expect(page.getByRole('region', { name: '항해 대시보드' })).not.toContainText('kg')
    await page.getByRole('button', { name: '항로 설계 고치기' }).click()
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('checkbox', { name: /가벼워진 일상/ }).check()
    await expect(page.getByRole('button', { name: '지금 평균에서 목적지까지 똑같이 나눠 채우기' })).toBeVisible()
    await expect(page.getByRole('form', { name: '항로 설계' })).toContainText('도착 기준 체중을 적어 주세요')
    await expect(page.getByRole('form', { name: '항로 설계' })).not.toContainText('지금 7일 평균')
    await page.getByRole('link', { name: '항적도', exact: true }).click()
    await page.getByRole('button', { name: '표 펼치기' }).click()
    await expect(page.getByRole('table')).toHaveCount(0)
  })
})

test.describe('항해 상태와 목적지', () => {
  function logged(statuses: ('completed' | 'not_completed')[]) {
    let w = addRule(ws(), '적정량 먹기', ['cruise', 'anchor', 'port'], addDays(MON, -10))
    statuses.forEach((s, i) => { w = setLog(w, w.rules[0].id, addDays(MON, -i), s) })
    return w
  }

  test('기록이 3개 미만이면 판단을 미룬다', () => {
    expect(seaStatus(logged(['completed', 'completed']), MON).state).toBe('waiting')
  })

  test('기록한 약속의 60% 이상을 지키면 순항, 아니면 비난 없이 물결로 본다', () => {
    expect(seaStatus(logged(['completed', 'completed', 'not_completed']), MON)).toMatchObject({ state: 'cruising', title: '순항 중' })
    const choppy = seaStatus(logged(['completed', 'not_completed', 'not_completed']), MON)
    expect(choppy.state).toBe('choppy')
    expect(choppy.detail).not.toMatch(/실패|부족/)
  })

  test('체중이 늘어도 항해 상태는 바뀌지 않는다', () => {
    const base = logged(['completed', 'completed', 'completed'])
    const heavier = { ...base, measurements: [...series(addDays(MON, -7), [100, 100, 100]), ...series(MON, [102, 102, 102])] }
    expect(seaStatus(heavier, MON).state).toBe('cruising')
  })

  test('복귀 중인 일이 있으면 항로 복귀 중으로 보인다', () => {
    const opened = openReturn(logged(['completed', 'completed', 'completed']), 'tired', MON)
    const planned = planReturn(opened.ws, opened.id, '제때 한 끼 챙겨 먹기', MON)
    expect(seaStatus(planned, MON)).toMatchObject({ state: 'returning', detail: '제때 한 끼 챙겨 먹기' })
  })

  test('목적지는 이름이 있어야 하고 기준점에서 목표까지의 진행을 계산한다', () => {
    expect(() => setDestination(ws(), { title: ' ', targetKg: null, note: '' })).toThrow()
    const w = setDestination(ws({ settings: { ...ws().settings, baselineKg: 104 }, measurements: series(MON, [100, 100, 100]) }), { title: '가벼워진 일상', targetKg: 90, note: '' })
    expect(w.settings.destination?.title).toBe('가벼워진 일상')
    expect(destinationProgress(w, MON)).toBeCloseTo(4 / 14)
    expect(destinationProgress(setDestination(w, { title: '가벼워진 일상', targetKg: null, note: '' }), MON)).toBeNull()
  })
})

test.describe('항로 설계와 지속 가능성 문진', () => {
  const base = { destination: { title: '가벼워진 일상', targetKg: 90, note: '' }, purpose: '', phase: 'cut' as const, answers: {} }

  test('이미 있는 기항지는 다시 고르지 않는다', () => {
    const w = addPort(ws(), { title: '생활의 정착', note: '', criteria: { ...noCriteria(), minDays: 14 } }, MON)
    expect(openChapters(w).map(c => c.key)).not.toContain('settle')
    expect(openChapters(w)).toHaveLength(chapters.length - 1)
  })

  test('체중 단계는 사용자가 요청할 때만 현재 평균에서 목적지까지 고르게 나눈다', () => {
    const picked = ['settle', 'first', 'beyond', 'light'].map(k => plannedFrom(chapters.find(c => c.key === k)!))
    expect(picked.every(p => p.avgMin === null && p.avgMax === null)).toBe(true)
    const spread = spreadTargets(101, 92, picked)
    expect(spread[0]).toMatchObject({ avgMin: null, avgMax: null, minDays: 14 })
    expect(spread[1].avgMax).toBe(98)
    expect(spread[2]).toMatchObject({ avgMin: 94, avgMax: 96, holdWeeks: 4 })
    expect(spread[3].avgMax).toBe(92)
  })

  test('계획을 한 번에 저장하고 기존 기항지와 도착 기록은 건드리지 않는다', () => {
    let w = addPort(ws({ measurements: series(MON, [100, 100, 100]) }), { title: '생활의 정착', note: '', criteria: { ...noCriteria(), minDays: 1 } }, addDays(MON, -3))
    w = reachPort(w, w.ports[0].id, MON)
    const ports = spreadTargets(100, 90, ['settle', 'first', 'life'].map(k => plannedFrom(chapters.find(c => c.key === k)!)))
    const next = applyPlan(w, { ...base, purpose: '아이와 오래 뛰어놀기', ports, answers: { rest: 'no' } }, MON)
    expect(next.ports.map(p => p.title)).toEqual(['생활의 정착', '첫 번째 변화', '새로운 생활'])
    expect(next.ports[0].status).toBe('reached')
    expect(next.arrivals).toHaveLength(1)
    expect(next.ports[1].criteria).toMatchObject({ avgMin: null, avgMax: 95 })
    expect(next.purpose.content).toBe('아이와 오래 뛰어놀기')
    expect(next.settings.destination?.targetKg).toBe(90)
    expect(next.sustain).toEqual([{ day: MON, answers: { rest: 'no' } }])
  })

  test('체중 조건이 빈 체중 단계는 저장하지 않고, 정착 단계만으로는 시작할 수 있다', () => {
    const first = plannedFrom(chapters.find(c => c.key === 'first')!)
    expect(() => applyPlan(ws(), { ...base, ports: [first] }, MON)).toThrow(/평균 체중 조건/)
    const settle = plannedFrom(chapters[0])
    expect(applyPlan(ws(), { ...base, destination: { ...base.destination, targetKg: null }, ports: [settle] }, MON).ports).toHaveLength(1)
  })

  test('문진은 점수 없이 고쳐 볼 곳만 제안하고 잘 모르겠음은 걱정으로 보지 않는다', () => {
    expect(readCheck(null).state).toBe('unanswered')
    expect(readCheck({ day: MON, answers: { meals: 'yes', rest: 'unsure', rush: 'no' } })).toMatchObject({ state: 'steady', tips: [] })
    const adjust = readCheck({ day: MON, answers: { hunger: 'yes', enjoy: 'no' } })
    expect(adjust).toMatchObject({ state: 'adjust', title: '살펴볼 곳 2곳' })
    expect(adjust.tips.join(' ')).not.toMatch(/굶|보상|칼로리|더 운동/)
  })

  test('같은 날 다시 점검하면 그날 답만 바뀌고 이전 날 점검은 남는다', () => {
    const first = applyPlan(ws(), { ...base, destination: { ...base.destination, targetKg: null }, ports: [], answers: { meals: 'no' } }, addDays(MON, -7))
    const again = applyPlan(first, { ...base, destination: { ...base.destination, targetKg: null }, ports: [], answers: { meals: 'yes' } }, MON)
    const twice = applyPlan(again, { ...base, destination: { ...base.destination, targetKg: null }, ports: [], answers: { meals: 'unsure' } }, MON)
    expect(twice.sustain?.map(c => c.answers.meals)).toEqual(['no', 'unsure'])
    expect(latestCheck(twice)?.day).toBe(MON)
    expect(isWorkspace(twice)).toBe(true)
  })
})

test.describe('건강한 속도 안내', () => {
  const pick = (...keys: string[]) => keys.map(k => plannedFrom(chapters.find(c => c.key === k)!))

  test('주 0.5~1kg 속도로 걸리는 주 수를 알려 주고 늘어나는 쪽은 계산하지 않는다', () => {
    expect(healthyWeeks(100, 97)).toEqual({ min: 3, max: 6 })
    expect(healthyWeeks(100, 100)).toBeNull()
    expect(healthyWeeks(95, 97)).toBeNull()
  })

  test('모를 때는 한 단계에 체중의 약 3%씩, 목적지보다 가볍게는 채우지 않는다', () => {
    const steps = healthySteps(100, 92, pick('settle', 'first', 'beyond', 'light', 'life'))
    expect(steps[0]).toMatchObject({ avgMin: null, avgMax: null })
    expect(steps[1].avgMax).toBe(97)
    expect(steps[2]).toMatchObject({ avgMin: 93, avgMax: 95 })
    expect(steps[3].avgMax).toBe(92)
    expect(steps[4]).toMatchObject({ avgMin: 91, avgMax: 93 })
    expect(healthySteps(100, null, pick('first', 'new')).map(p => p.avgMax)).toEqual([97, 94])
  })

  test('도착 조건을 한 문장으로 풀고 체중을 숨기면 수치를 쓰지 않는다', () => {
    const [first, beyond] = healthySteps(100, null, pick('first', 'beyond'))
    expect(arrivalSentence(first, true)).toBe('최근 7일 평균 체중이 97.0kg 이하가 되면 도착을 확인할 수 있어요')
    expect(arrivalSentence(beyond, true)).toBe('최근 7일 평균 체중이 93.0kg에서 95.0kg 사이에 4주 동안 머물면 도착을 확인할 수 있어요')
    expect(arrivalSentence(beyond, false)).not.toContain('kg')
    expect(arrivalSentence(plannedFrom(chapters[0]), true)).toContain('14일')
  })
})
