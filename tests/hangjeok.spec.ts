import { bodyHistory, saveBodyValues } from "../src/modules/hangjeok/bodyHistory"
import { expect, test, type Page } from '@playwright/test'
import { addDays, drillDay, drillTime, emptyWorkspace, isWorkspace, josa, type Workspace } from '../src/modules/hangjeok/model'
import { readTakenAt } from '../src/modules/hangjeok/exif'
import { sampleWorkspace } from '../src/modules/hangjeok/samples'
import { actualPace, aimOf, milestonesOf, seriesOf } from '../src/modules/hangjeok/trend'
import {
  accept, checkDay, enlist, findings, firstPrescription, hangjeokView, judge, leftToday, measuring, nextStep, ordersOf, plan, recordMeal, recordMove, recordWeight, removeMeal, returnCall, speech, startHunger, endHunger, unplan,
  type Amount, type Slot,
} from '../src/modules/hangjeok/training'
import { drillNotice } from '../supabase/functions/_shared/today-push'

const DAY = '2026-12-24'
const START = '2026-12-01'
const at = (time: string) => Date.parse(`2026-12-24T${time}:00+09:00`)
/** Enlisted on the 1st, prescribed a 10-minute walk on the 15th. */
function trainee(patch: Parameters<typeof enlist>[1] | object = {}): Workspace {
  const form = { signature: '홍길동', slots: ['breakfast', 'lunch', 'dinner'] as Slot[], habit: 'none' as const, noMove: false, medical: false, metric: 'weight' as const, target: null, ...patch }
  const ws = enlist(emptyWorkspace(), form, START)
  return accept(ws, firstPrescription(ws.training!, '2026-12-15'))
}
const times = { breakfast: '08:00', lunch: '12:30', dinner: '19:00', snack: '15:00' }
const eat = (ws: Workspace, slot: Slot | 'snack', amount: Amount, day = DAY, time = times[slot]) => recordMeal(ws, { day, time, slot, amount, photo: null })
const walk = (ws: Workspace, minutes: number, day = DAY) => recordMove(ws, { day, kind: 'walk', minutes })
const verdict = (ws: Workspace, day = DAY, today = DAY) => judge(ws.training!, day, today)
const keepDay = (ws: Workspace, day: string) => walk(eat(eat(eat(ws, 'breakfast', 'none', day), 'lunch', 'normal', day), 'dinner', 'normal', day), 10, day)

test.describe('하루의 판정', () => {
  test('하루는 새벽 4시에 바뀌고 자정 넘은 기록은 그날 순서대로 남는다', () => {
    expect(drillDay(at('03:59'))).toBe('2026-12-23')
    expect(drillDay(at('04:00'))).toBe(DAY)
    expect(drillTime(at('01:10'))).toBe('25:10')
  })

  test('끼니를 모두 적고 처방한 만큼 움직이면 완료다', () => {
    let ws = eat(eat(trainee(), 'breakfast', 'none'), 'lunch', 'normal')
    expect(leftToday(ws.training!, DAY)).toEqual(['저녁 기록', '걷기 10분'])
    ws = walk(eat(ws, 'dinner', 'normal'), 5)
    expect(verdict(ws)).toBe('open')
    ws = walk(ws, 5)
    expect(verdict(ws)).toBe('kept')
    // Strength is written down but does not replace the prescribed cardio.
    expect(verdict(recordMove(eat(eat(eat(trainee(), 'breakfast', 'small'), 'lunch', 'small'), 'dinner', 'small'), { day: DAY, kind: 'strength', minutes: 60 }))).toBe('open')
  })

  test('점심이 많으면 남은 저녁, 간식, 걷기를 다시 쓰고, 따르면 조정 완료다', () => {
    let ws = eat(eat(trainee(), 'breakfast', 'normal'), 'lunch', 'large')
    const lines = Object.fromEntries(ordersOf(ws.training!, DAY).map(o => [o.key, o.rewrite]))
    expect(lines).toEqual({ breakfast: null, lunch: null, dinner: '평소의 반, 단백질 먼저', snack: '없음. 배고프면 버튼부터', move: '걷기 20분' })
    expect(speech(ws.training!, DAY).head).toBe('점심이 많았다. 남은 오늘을 다시 짠다.')
    ws = walk(eat(ws, 'dinner', 'small'), 10)
    expect(verdict(ws)).toBe('open')
    ws = walk(ws, 10)
    expect(verdict(ws)).toBe('adjusted')
    expect(speech(ws.training!, DAY).head).toBe('오늘도 지켰다.')
  })

  test('조정은 벌충이 아니다: 끼니를 거르면 완료가 아니고, 걷기는 한 번만 늘고 30분을 넘지 않는다', () => {
    const slip = eat(eat(trainee(), 'breakfast', 'large'), 'lunch', 'large')
    expect(checkDay(slip.training!, DAY).moveGoal).toBe(20)
    const heavy = accept(slip, { since: DAY, minutes: 25, mealStep: 1 })
    expect(checkDay(heavy.training!, DAY).moveGoal).toBe(30)
    let ws = walk(eat(slip, 'dinner', 'none'), 20)
    expect(verdict(ws)).toBe('open')
    expect(speech(ws.training!, DAY)).toMatchObject({ head: '거른 것은 조정이 아니다.', tail: '저녁은 적게라도 먹고 다시 적어라.' })
    ws = eat(ws, 'dinner', 'small')
    expect(verdict(ws)).toBe('adjusted')
    for (const o of ordersOf(slip.training!, DAY)) expect(`${o.text}${o.rewrite}`).not.toMatch(/굶|거르기|kcal|태우/)
  })

  test('조정을 어기고 남은 끼니가 없으면 놓친 날이고, 남은 끼니가 있으면 다시 짠다', () => {
    let ws = eat(eat(trainee(), 'breakfast', 'large'), 'lunch', 'large')
    expect(checkDay(ws.training!, DAY)).toMatchObject({ broken: false, adjustment: { rest: ['dinner'] } })
    ws = walk(eat(ws, 'dinner', 'large'), 30)
    expect(verdict(ws)).toBe('lost')
    expect(speech(ws.training!, DAY).tail).toBe('벌충하지 마라. 내일 바닥이 복귀다.')
    expect(verdict(ws, DAY, addDays(DAY, 1))).toBe('missed')
    // A heavy dinner alone is the first slip: the walk still wins the day back.
    expect(verdict(walk(eat(eat(eat(trainee(), 'breakfast', 'normal'), 'lunch', 'normal'), 'dinner', 'large'), 20))).toBe('adjusted')
  })

  test('간식은 한 번까지이고, 배고파 버튼에서 고른 것은 어긋난 것이 아니다', () => {
    let ws = eat(eat(trainee(), 'lunch', 'normal'), 'snack', 'small')
    expect(checkDay(ws.training!, DAY).adjustment).toBeNull()
    ws = eat(ws, 'snack', 'small', DAY, '16:30')
    expect(checkDay(ws.training!, DAY).adjustment!.rest).toEqual(['dinner'])
    expect(checkDay(removeMeal(ws, ws.training!.meals.at(-1)!.id).training!, DAY).adjustment).toBeNull()
    let hungry = startHunger(eat(trainee(), 'lunch', 'large'), DAY, at('16:00'))
    expect(startHunger(hungry, DAY, at('16:01')).training!.hungers).toHaveLength(1)
    hungry = endHunger(hungry, hungry.training!.hungers[0].id, 'snack', '두부')
    expect(checkDay(hungry.training!, DAY).broken).toBe(false)
    expect(hungry.training!.hungers[0]).toMatchObject({ outcome: 'snack', snack: '두부' })
  })

  test('늦게 적은 점심도 저녁보다 앞선 끼니로 본다', () => {
    const ws = eat(eat(trainee(), 'dinner', 'small'), 'lunch', 'large', DAY, '21:00')
    expect(checkDay(ws.training!, DAY)).toMatchObject({ broken: false, adjustment: { rest: ['dinner'] } })
  })
})

test.describe('복귀와 행사', () => {
  test('신고한 날은 놓친 날이 아니고, 다음 날 바닥은 의무다', () => {
    const next = addDays(DAY, 1)
    let ws = plan(keepDay(trainee(), '2026-12-23'), DAY, '친구 결혼식', '2026-12-23')
    ws = eat(eat(ws, 'lunch', 'large'), 'dinner', 'large')
    expect(checkDay(ws.training!, DAY).adjustment).toBeNull()
    expect(verdict(ws, DAY, next)).toBe('planned')
    expect(returnCall(ws.training!, next)).toEqual({ from: 'planned', days: 1, title: '친구 결혼식' })
    expect(speech(ws.training!, next).head).toBe('친구 결혼식, 끝났다. 오늘 복귀한다.')
    expect(verdict(ws, next, addDays(next, 1))).toBe('missed')
  })

  test('어긋난 뒤와 지난 날은 신고할 수 없고, 이어서 사흘까지만 된다', () => {
    expect(() => plan(eat(trainee(), 'lunch', 'large'), DAY, '회식', DAY)).toThrow('이미 어긋난 뒤다')
    expect(() => plan(trainee(), addDays(DAY, -1), '회식', DAY)).toThrow()
    let ws = trainee()
    for (const n of [1, 2, 4]) ws = plan(ws, addDays(DAY, n), '여행', DAY)
    expect(() => plan(ws, addDays(DAY, 3), '여행', DAY)).toThrow('이어서 3일까지만')
    expect(unplan(ws, addDays(DAY, 1), DAY).training!.planned).toHaveLength(2)
    expect(unplan(ws, addDays(DAY, 1), addDays(DAY, 1)).training!.planned).toHaveLength(3)
  })
})

test.describe('측정, 처방, 다음 걸음', () => {
  test('2주가 지나고 7일을 다 적어야 판정하고, 재는 동안은 많아도 조정하지 않는다', () => {
    let ws = enlist(emptyWorkspace(), { signature: '홍길동', slots: ['lunch', 'dinner'], habit: 'strength', noMove: false, medical: false, metric: 'weight', target: null }, START)
    for (let i = 0; i < 6; i++) ws = eat(eat(ws, 'lunch', 'normal', addDays(START, i)), 'dinner', 'large', addDays(START, i))
    expect(checkDay(ws.training!, START)).toMatchObject({ phase: 'measure', adjustment: null, done: true })
    expect(measuring(ws.training!, '2026-12-15')).toMatchObject({ day: 15, recorded: 6, ready: false })
    ws = eat(eat(ws, 'lunch', 'normal', '2026-12-08'), 'dinner', 'normal', '2026-12-08')
    expect(measuring(ws.training!, '2026-12-14').ready).toBe(false)
    expect(measuring(ws.training!, '2026-12-15').ready).toBe(true)
    expect(findings(ws.training!).head).toBe('저녁이 가장 자주 많다. 거기부터 잡는다.')
    expect(firstPrescription(ws.training!, '2026-12-15')).toEqual({ since: '2026-12-15', minutes: 5, mealStep: 1 })
  })

  test('운동이나 식사에 제한이 있으면 운동과 양과 도착일을 정하지 않는다', () => {
    const ws = eat(trainee({ noMove: true, medical: true, target: 70 }), 'lunch', 'large')
    expect(ordersOf(ws.training!, DAY).some(o => o.key === 'move')).toBe(false)
    expect(ordersOf(ws.training!, DAY).find(o => o.key === 'dinner')!.rewrite).toBe('의료진 기준대로, 거르지 않기')
    expect(aimOf(ws, DAY)).toBeNull()
  })

  test('14일 가운데 12일을 지키면 다음 걸음을 하나만 제안하고, 거절하면 2주 동안 묻지 않는다', () => {
    let ws = trainee()
    const today = '2026-12-29'
    for (let d = '2026-12-15'; d < '2026-12-26'; d = addDays(d, 1)) ws = keepDay(ws, d)
    expect(nextStep(ws.training!, today)).toBeNull()
    ws = keepDay(ws, '2026-12-26')
    expect(nextStep(ws.training!, today)).toEqual({ since: today, minutes: 10, mealStep: 2 })
    expect(nextStep({ ...ws.training!, declinedAt: today }, addDays(today, 5))).toBeNull()
    const raised = accept(ws, nextStep(ws.training!, today)!)
    // Earlier days keep the prescription they had.
    expect(judge(raised.training!, '2026-12-20', today)).toBe('kept')
  })
})

test.describe('지표와 도착 예정일', () => {
  const weights = (ws: Workspace, from: string, values: number[]) => values.reduce((w, kg, i) => recordWeight(w, addDays(from, i), '07:00', kg), ws)
  test('도착일은 복귀하지 않은 날과 행사만큼 밀리고, 하루 체중에는 움직이지 않는다', () => {
    let ws = weights(trainee({ target: 78 }), '2026-12-13', [80, 80, 80])
    for (let d = '2026-12-15'; d < DAY; d = addDays(d, 1)) if (d !== '2026-12-18') ws = keepDay(ws, d)
    const aim = aimOf(ws, DAY)!
    expect(aim).toMatchObject({ from: 80, planned: addDays('2026-12-15', 28), missed: 1, events: 0, arrival: addDays('2026-12-15', 29) })
    expect(aimOf(recordWeight(ws, DAY, '07:00', 82.5), DAY)!.arrival).toBe(aim.arrival)
  })

  test('체중은 일주일에 사흘 이상 잰 평균으로만 보고, 지난 이정표는 다시 늘어도 남는다', () => {
    expect(seriesOf(weights(trainee(), '2026-12-13', [80, 81]), 'weight')).toEqual([])
    let ws = weights(trainee({ target: 78 }), '2026-12-13', [80, 80, 80, 79.6, 79.4, 79.2, 79, 78.8])
    const reached = milestonesOf(ws, aimOf(ws, DAY)!)[0].reached
    expect(reached).not.toBeNull()
    ws = weights(ws, '2026-12-21', [81, 82, 82])
    expect(milestonesOf(ws, aimOf(ws, DAY)!)[0].reached).toBe(reached)
    expect(actualPace(ws, 'weight', DAY)).toBeNull()
  })

  test('조사를 받침에 맞춘다', () => {
    expect([josa('허리둘레', '을', '를'), josa('체중', '을', '를')]).toEqual(['허리둘레를', '체중을'])
  })
})

test.describe('빠져나갈 때만 부르는 알림', () => {
  const call = (ws: Workspace, kind: 'drill-evening' | 'drill-return', day = DAY) => drillNotice(kind, ws.training, day)
  test('저녁에는 바닥이 남은 날만, 아침에는 복귀하는 날만 부른다', () => {
    const steady = keepDay(trainee(), '2026-12-23')
    expect(call(steady, 'drill-return')).toBeNull()
    expect(call(eat(eat(steady, 'breakfast', 'none'), 'lunch', 'normal'), 'drill-evening')).toMatchObject({ app: 'hangjeok', body: '저녁 기록, 걷기 10분. 이것만 하면 오늘은 완료다.', path: '/hangjeok' })
    expect(call(keepDay(steady, DAY), 'drill-evening')).toBeNull()
    const event = plan(keepDay(trainee(), '2026-12-22'), '2026-12-23', '회식', '2026-12-22')
    expect(call(event, 'drill-return')!.body).toContain('회식, 끝났다.')
    expect(call(plan(steady, DAY, '회식', DAY), 'drill-evening')).toBeNull()
    expect(drillNotice('drill-evening', undefined, DAY)).toBeNull()
  })

  test('사흘 내리 놓치면 마지막으로 알리고 멈춘다', () => {
    const ws = keepDay(trainee(), '2026-12-20')
    expect(call(ws, 'drill-return', '2026-12-22')!.title).toBe('오늘 복귀한다')
    expect(call(ws, 'drill-return', DAY)!.title).toBe('더는 부르지 않는다')
    expect(call(ws, 'drill-evening', DAY)).toBeNull()
    expect(call(ws, 'drill-return', '2026-12-25')).toBeNull()
  })
})

/** A minimal JPEG whose EXIF holds DateTime in IFD0 and, optionally, DateTimeOriginal in the Exif IFD. */
function jpegWithExif(dateTime: string, original: string | null, little = false) {
  const bytes: number[] = []
  const u16 = (v: number) => little ? [v & 0xff, v >> 8] : [v >> 8, v & 0xff]
  const u32 = (v: number) => little ? [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24] : [v >>> 24, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff]
  const text = (s: string) => [...s].map(c => c.charCodeAt(0)).concat(0)
  // TIFF: header 8, IFD0 at 8 with 2 entries (2 + 24 + 4 = 30) → Exif IFD at 38 with 1 entry (2 + 12 + 4 = 18) → strings at 56 and 76.
  const tiff = [
    ...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8),
    ...u16(2), ...u16(0x0132), ...u16(2), ...u32(20), ...u32(56), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(38), ...u32(0),
    ...u16(original ? 1 : 0), ...(original ? [...u16(0x9003), ...u16(2), ...u32(20), ...u32(76)] : []), ...u32(0),
  ]
  while (tiff.length < 56) tiff.push(0)
  tiff.push(...text(dateTime))
  if (original) tiff.push(...text(original))
  const app1 = [...text('Exif'), 0, ...tiff]
  bytes.push(0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 0xff, ...app1, 0xff, 0xda, 0, 2)
  return new Uint8Array(bytes).buffer
}

test('JPEG EXIF에서 촬영 시각만 읽는다', () => {
  expect(readTakenAt(jpegWithExif('2026:12:01 08:00:00', '2026:11:30 21:45:10'))).toEqual({ day: '2026-11-30', time: '21:45' })
  expect(readTakenAt(jpegWithExif('2026:12:01 08:00:00', null, true))).toEqual({ day: '2026-12-01', time: '08:00' })
  expect(readTakenAt(jpegWithExif('0000:00:00 00:00:00', null))).toBeNull()
  expect(readTakenAt(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull()
  expect(readTakenAt(new Uint8Array([0xff, 0xd8, 0xff]).buffer)).toBeNull()
})

const picture = (page: Page) => page.evaluate(() => {
  const canvas = document.createElement('canvas')
  canvas.width = 2400; canvas.height = 1600
  canvas.getContext('2d')!.fillRect(0, 0, 800, 800)
  return canvas.toDataURL('image/png').split(',')[1]
}).then(data => ({ name: 'meal.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }))
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test.describe('1일 1극기 화면 · 로컬 체험', () => {
  test('오늘 화면에서 목표를 수정하고 준비 화면에서 확인한다', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/hangjeok')
    const panel = page.getByRole('region', { name: '셀프 PT 목표' })
    await panel.getByRole('button', { name: '목표 수정' }).click()
    await panel.getByLabel('목표 kg').fill('77')
    expect(await fits(page)).toBeTruthy()
    await panel.getByRole('button', { name: '목표 저장' }).click()
    await expect(panel.getByText('목표 77.0kg')).toBeVisible()
    await page.getByRole('link', { name: '준비', exact: true }).click()
    await expect(page.getByLabel('목표 kg')).toHaveValue('77')
  })

  test('많이 먹은 점심 뒤 다시 짠 하루를 마치면 조정 완료가 된다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 400, height: 860 })
    await page.goto('/hangjeok')
    await expect(page.getByRole('heading', { name: '점심이 많았다. 남은 오늘을 다시 짠다.' })).toBeVisible()
    const dinner = page.getByRole('button', { name: '저녁 적기', exact: true })
    await page.screenshot({ path: testInfo.outputPath('dashboard-mobile.png'), fullPage: true })
    const box = (await dinner.boundingBox())!
    expect(box.y + box.height).toBeLessThan(860 - 76)
    await dinner.click()
    await page.getByLabel('저녁 사진').setInputFiles(await picture(page))
    await expect(page.getByRole('img', { name: '고른 사진' })).toBeVisible()
    await page.getByRole('button', { name: '적음', exact: true }).click()
    await page.getByRole('button', { name: '걷기 적기' }).click()
    await page.getByRole('button', { name: '20분', exact: true }).click()
    await expect(page.getByRole('heading', { name: '오늘도 지켰다.' })).toBeVisible()
    await expect(page.getByText('조정 완료', { exact: true })).toBeVisible()
    expect(await fits(page)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('won-mobile.png'), fullPage: true })
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await expect(page.getByRole('img', { name: /저녁$/ })).toHaveAttribute('src', /^blob:/)
    await expect(page.getByRole('list', { name: '이정표' })).toContainText('통과')
    expect(await fits(page)).toBe(true)
    expect(errors).toEqual([])
  })

  test('운동 제한을 선택하면 일정 없이 첫 프로그램을 시작한다', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '입소 전' }).click()
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('button', { name: '운동 제한이 있어요' }).click()
    await page.getByRole('button', { name: '있어요', exact: true }).click()
    await page.getByRole('button', { name: '다음' }).click()
    await expect(page.getByRole('group', { name: '운동 요일' })).toHaveCount(0)
    await expect(page.getByText('운동 제외')).toBeVisible()
    expect(await fits(page)).toBeTruthy()
    await page.screenshot({ path: testInfo.outputPath('program-preview.png'), fullPage: true })
    await page.getByLabel('이름').fill('홍길동')
    await page.getByRole('button', { name: '프로그램 시작' }).click()
    await expect(page.getByText('측정 1일째')).toBeVisible()
    await expect(page.getByRole('list', { name: '오늘 처방' })).not.toContainText('운동')
  })

  test('개인 일정을 설정하고 첫 프로그램을 시작한 뒤 측정이 끝나면 처방을 받는다', async ({ page }) => {
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '입소 전' }).click()
    await page.getByRole('button', { name: '아침', exact: true }).click()
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('button', { name: '근력만' }).click()
    await page.getByRole('button', { name: '없어요', exact: true }).click()
    await page.getByLabel('목표 kg', { exact: false }).fill('50')
    await page.getByRole('button', { name: '다음' }).click()
    await expect(page.getByRole('alert')).toContainText('의료진과 먼저 정하세요')
    await page.getByLabel('목표 kg', { exact: false }).fill('78')
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('group', { name: '운동 요일' }).getByRole('button', { name: '일', exact: true }).click()
    await expect(page.getByText('주 1일 · 일')).toBeVisible()
    await page.getByLabel('이름').fill('홍길동')
    await page.getByRole('button', { name: '프로그램 시작' }).click()
    await expect(page.getByText('측정 1일째')).toBeVisible()
    await expect(page.getByRole('list', { name: '오늘 처방' }).getByRole('listitem')).toHaveCount(4)
    await expect(page.getByText('운동 일정 · 일', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: '판정하는 날' }).click()
    await expect(page.getByRole('heading', { name: /저녁이 가장 자주 많다/ })).toBeVisible()
    await page.getByRole('button', { name: '처방을 받는다' }).click()
    await expect(page.getByRole('list', { name: '오늘 처방' })).toContainText('걷기 10분')
  })

  test('배고파를 누르면 10분을 기다린 뒤에 정해 둔 간식을 고른다', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T16:00:00+09:00') })
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '배고파', exact: true }).click()
    await expect(page.getByRole('heading', { name: '물 한 잔. 그리고 10분.' })).toBeVisible()
    await expect(page.getByRole('button', { name: '아직 배고프다' })).toHaveCount(0)
    await page.clock.runFor(10 * 60_000 + 1000)
    await page.getByRole('button', { name: '아직 배고프다' }).click()
    await page.getByRole('button', { name: '두부' }).click()
    await expect(page.getByRole('button', { name: '배고파', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: '점심이 많았다. 남은 오늘을 다시 짠다.' })).toBeVisible()
  })

  test('몸 수치를 숨기면 기록에서 kg이 사라지고, 행사를 신고할 수 있다', async ({ page }) => {
    await page.goto('/hangjeok/setup')
    await page.getByLabel('몸 수치 숨기기').check()
    await page.getByRole('link', { name: '오늘', exact: true }).click()
    const summary = page.getByRole('region', { name: '셀프 PT 목표' })
    await expect(summary).toContainText('몸 수치 숨김')
    await expect(summary).not.toContainText('kg')
    await page.getByRole('link', { name: '준비', exact: true }).click()
    await page.getByRole('button', { name: '신고하기' }).click()
    await page.getByLabel('무슨 일').fill('회식')
    await page.getByRole('button', { name: '신고', exact: true }).click()
    await expect(page.getByRole('listitem').filter({ hasText: '회식' })).toBeVisible()
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await expect(page.getByRole('img', { name: '체중 7일 평균의 흐름' })).toBeVisible()
    expect(await page.locator('main').innerText()).not.toMatch(/\d+\.\dkg/)
  })

  test('WebP를 만들지 못하는 브라우저(Safari, 아이폰)에서는 JPEG로 줄여 올린다', async ({ page }) => {
    await page.addInitScript(() => {
      const toBlob = HTMLCanvasElement.prototype.toBlob
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) { return toBlob.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality) }
    })
    await page.goto('/hangjeok/records')
    await page.getByLabel('사진 더하기').setInputFiles(await picture(page))
    const img = page.getByRole('img', { name: /사진$/ })
    await expect(img).toBeVisible()
    const made = await img.evaluate(async (el: HTMLImageElement) => { const blob = await (await fetch(el.src)).blob(); const b = await createImageBitmap(blob); return { type: blob.type, width: b.width, height: b.height } })
    expect(made).toEqual({ type: 'image/jpeg', width: 1600, height: 1067 })
    await page.getByRole('button', { name: '지우기', exact: true }).click()
    await page.getByRole('button', { name: '정말 지우기' }).click()
    await expect(img).toHaveCount(0)
  })
})

test('카드에는 체중을 올리지 않고, 예시는 단계마다 읽을 수 있는 모양이다', () => {
  for (const stage of ['before', 'measure', 'verdict', 'train'] as const) {
    const ws = sampleWorkspace(DAY, stage)
    expect(isWorkspace(ws)).toBe(true)
    expect(JSON.stringify(hangjeokView(ws, DAY))).not.toContain('kg')
  }
  expect(hangjeokView(sampleWorkspace(DAY, 'verdict'), DAY).action.label).toBe('판정 듣기')
})

const uid = '22222222-2222-4222-8222-222222222222'
test.describe('1일 1극기 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })
  test('항적의 체중, 사진, 목표를 이어받아 입소하고 옛 기록은 그대로 남긴다', async ({ page }) => {
    const today = drillDay(Date.now())
    const legacy = {
      ...emptyWorkspace(), rules: [{ id: 'r', title: '밥 적정량' }], logs: [{ ruleId: 'r', day: '2026-12-20', status: 'completed' }], ports: [{ id: 'p', title: '첫 변화' }],
      settings: { onboarded: true, reviewDay: 7, weightVisible: true, showDailyPoints: true, phase: 'cut', baselineKg: 90, constraints: '', destination: { title: '가벼운 일상', targetKg: 80, note: '' } },
      measurements: [1, 2, 3].map(back => ({ id: `m${back}`, day: addDays(today, -back), time: '07:00', weightKg: 88, source: 'scale', conditions: '', representative: false })),
      photos: [{ id: 'ph', path: `${uid}/old.webp`, takenAt: '2026-12-18', takenTime: null, width: 10, height: 10, note: '', onSlide: true, addedAt: '2026-12-18' }],
    }
    const png = await picture(page)
    let analysisCalls = 0
    const store = { row: { revision: 'r0', workspace: legacy as unknown as Workspace }, fail: false }
    const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
    const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
    await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
    await page.route('http://127.0.0.1:54329/**', async route => {
      const req = route.request(); const url = new URL(req.url()); const path = url.pathname
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'content-type': 'application/json' }
      const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
      if (req.method() === 'OPTIONS') return json({})
      if (path.endsWith('/user')) return json(user)
      if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['hangjeok'] })
      if (path === '/rest/v1/hangjeok_workspaces') {
        if (req.method() === 'PATCH') {
          if (store.fail) return json({ message: 'Broken' }, 500)
          if (url.searchParams.get('revision') !== `eq.${store.row.revision}`) return json([])
          store.row = req.postDataJSON()
        }
        return json([store.row])
      }
      if (path.endsWith('/ai-gateway')) {
        analysisCalls++
        const body = req.postDataJSON()
        expect(body.job).toBe('hangjeok-meal')
        expect(Object.keys(body.input)).toEqual(['jpeg'])
        expect(body.input.jpeg).toMatch(/^\/9j\//)
        expect(body.input.jpeg.length).toBeLessThanOrEqual(38000)
        if (analysisCalls === 1) return json({ error: 'upstream' }, 502)
        return json({ answer: { dishes: '달걀, 밥', protein: true, veg: false, carb: true } })
      }
      if (path.includes('/object/sign/') && req.method() === 'POST') return json(req.postDataJSON().paths.map((key: string) => ({ path: key, signedURL: '/object/sign/meal.png?token=mock' })))
      if (path.endsWith('/meal.png')) return route.fulfill({ headers: { ...headers, 'content-type': 'image/png' }, body: png.buffer })
      if (path.includes('/object/hangjeok-photos/')) return json({ Key: 'test' })
      return json({ code: 'unexpected' }, 400)
    })
    await page.goto('/hangjeok')
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('button', { name: '안 한다', exact: true }).click()
    await page.getByRole('button', { name: '없어요', exact: true }).click()
    await expect(page.getByLabel('목표 kg', { exact: false })).toHaveValue('80')
    await page.getByRole('button', { name: '다음' }).click()
    await page.getByRole('group', { name: '운동 요일' }).getByRole('button', { name: '일', exact: true }).click()
    await expect(page.getByText('주 1일 · 일')).toBeVisible()
    await page.getByLabel('이름').fill('홍길동')
    await page.getByRole('button', { name: '프로그램 시작' }).click()
    await expect(page.getByText('측정 1일째')).toBeVisible()
    const saved = store.row.workspace
    expect(saved.training).toMatchObject({ workoutDays: [7], enlistedAt: today, goal: { metric: 'weight', target: 80 } })
    for (const key of ['rules', 'logs', 'ports', 'settings', 'measurements', 'photos'] as const) expect(saved[key]).toEqual((legacy as unknown as Workspace)[key])

    // A failed save says so and leaves the board as it was.
    store.fail = true
    const lunch = page.getByRole('list', { name: '오늘 처방' }).getByRole('button', { name: /점심/ })
    await lunch.click()
    await page.getByRole('button', { name: '보통', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('저장하지 못했다')
    await expect(lunch).toContainText('적기')
    store.fail = false
    await page.getByLabel('점심 사진').setInputFiles(await picture(page))
    await page.getByRole('button', { name: '보통', exact: true }).click()
    await expect(lunch).toContainText('보통')
    await page.getByText('AI 식단 검토', { exact: false }).first().click()
    expect(analysisCalls).toBe(0)
    await page.getByRole('button', { name: '사진 분석' }).click()
    await expect(page.getByText(/사진을 분석하지 못했어요/)).toBeVisible()
    await expect(lunch).toContainText('보통')
    await page.getByRole('button', { name: '사진 분석' }).click()
    await expect(page.getByLabel('음식 이름')).toHaveValue('달걀, 밥')
    expect(store.row.workspace.training!.meals[0].dishes).toBeUndefined()
    await page.getByLabel('음식 이름').fill('달걀, 잡곡밥')
    await page.getByRole('button', { name: '검토 내용 저장' }).click()
    await expect(page.getByText('확인한 내용을 저장했어요.')).toBeVisible()
    expect(store.row.workspace.training!.meals[0]).toMatchObject({ dishes: '달걀, 잡곡밥', foods: ['protein', 'carb'], amount: 'normal' })
    await page.reload()
    await expect(page.getByRole('list', { name: '오늘 처방' })).toContainText('보통')
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await page.getByText('식단 사진 검토', { exact: true }).click()
    await page.locator('summary').filter({ hasText: '달걀, 잡곡밥' }).click()
    await expect(page.getByLabel('음식 이름')).toHaveValue('달걀, 잡곡밥')
    expect(analysisCalls).toBe(2)
  })
})

test('모바일 셀프 PT에서 세트 합계와 리포트가 저장·삭제에 맞춰 바뀐다', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/hangjeok')
  await page.getByRole('link', { name: '셀프 PT', exact: true }).click()
  await page.getByLabel('운동 종목', { exact: true }).fill('벤치프레스')
  await page.getByLabel('1세트 중량').fill('60')
  await page.getByLabel('1세트 횟수').fill('8')
  await page.getByText('＋ 세트 추가').click()
  await page.getByText('＋ 세트 추가').click()
  await page.getByLabel('이 종목에 쓴 시간').fill('15')
  await page.getByRole('button', { name: '운동 저장 · 1,440 kg' }).click()
  await expect(page.getByText('벤치프레스 · 3세트 저장 완료.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '오늘', exact: true }).click()
  await expect(page.getByRole('region', { name: '기간별 평가' })).toContainText('15분')
  await page.getByText('최근 운동일 세트 불러오기').click()
  await expect(page.getByLabel('3세트 중량')).toHaveValue('60')
  expect(await fits(page)).toBeTruthy()
  await page.screenshot({ path: testInfo.outputPath('pt.png'), fullPage: true })
  await page.getByRole('button', { name: '지우기' }).click()
  await expect(page.getByText('최근 운동일 세트 불러오기')).toHaveCount(0)
})

test('인바디의 일부 항목만 수정해도 기존 체중과 다른 측정값이 남는다', () => {
  const ws = recordWeight(trainee(), DAY, '09:00', 81)
  const measured = saveBodyValues(ws, DAY, DAY, '09:30', { weightKg: 80, fatKg: 18, muscleKg: 33 })
  const corrected = saveBodyValues(measured, DAY, DAY, '10:00', { weightKg: 79, fatPct: 22.8 })
  expect(corrected.measurements.map(m => m.weightKg)).toEqual([81, 79])
  expect(bodyHistory(corrected).get(DAY)).toMatchObject({ weightKg: 79, fatKg: 18, muscleKg: 33, fatPct: 22.8 })
  expect(() => saveBodyValues(corrected, DAY, DAY, '10:01', { muscleKg: 70 })).toThrow(/합이 체중/)
  expect(() => saveBodyValues(corrected, addDays(DAY, 1), DAY, '09:00', { fatPct: 12 })).toThrow(/측정일/)
})

test('셀프 PT 눈바디 사진과 두 측정일의 변화 및 숨김', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/hangjeok/pt')
  await page.getByRole('link', { name: /눈바디/ }).click()
  const panel = page.getByRole('region', { name: '변화 비교' })
  const today = await page.getByLabel('기록 날짜').inputValue()
  for (const [day, muscle, fat] of [[addDays(today, -7), '32.2', '24.5'], [today, '32.7', '23.6']]) {
    await page.getByLabel('기록 날짜').fill(day)
    await page.getByLabel('골격근량 (kg)').fill(muscle)
    await page.getByLabel('체지방률 (%)').fill(fat)
    await page.getByRole('button', { name: '측정값 저장' }).click()
    await expect(page.getByText(day + ' 측정값을 저장했어요.')).toBeVisible()
    await page.getByLabel('정면 사진 추가').setInputFiles(await picture(page))
    await expect(panel.getByRole('img', { name: new RegExp(day) }).first()).toBeVisible()
  }
  await expect(panel.getByText('7일간의 변화')).toBeVisible()
  await expect(panel.getByText('+0.5', { exact: true })).toBeVisible()
  await expect(panel.getByText('-0.9%p')).toBeVisible()
  await panel.getByLabel('측정 추이').selectOption('muscleKg')
  await expect(panel.getByText(/최근 2회/)).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('body.png'), fullPage: true })
  await panel.getByRole('button', { name: '측면' }).click()
  await expect(panel.getByRole('img')).toHaveCount(0)
  await page.getByRole('link', { name: '준비', exact: true }).click()
  await page.getByLabel('몸 수치 숨기기').check()
  await page.getByRole('link', { name: '셀프 PT', exact: true }).click()
  await page.getByRole('link', { name: /눈바디/ }).click()
  await expect(panel.getByText(/몸 수치 숨김/)).toBeVisible()
  await expect(panel.getByRole('table')).toHaveCount(0)
  await expect(page.getByLabel('골격근량 (kg)')).toHaveAttribute('placeholder', '선택')
})

test('모바일 세로 식단 사진은 선택과 저장 후 모두 전체 비율로 보인다', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/hangjeok')
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 1600
    const ctx = canvas.getContext('2d')!
    for (const [i, color] of ['#fc5', '#298', '#84c', '#d63'].entries()) {
      ctx.fillStyle = color
      ctx.fillRect(0, i * 400, 900, 400)
    }
    return canvas.toDataURL().split(',')[1]
  })
  await page.getByRole('button', { name: '저녁 적기', exact: true }).click()
  await page.getByLabel('저녁 사진', { exact: true }).setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
  const preview = page.getByRole('img', { name: '고른 사진' })
  await expect(preview).toHaveCSS('object-fit', 'contain')
  await expect.poll(async () => (await preview.boundingBox())?.height ?? 0).toBeGreaterThan(150)
  await preview.scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('portrait.png') })
  await preview.click()
  const viewer = page.getByRole('dialog', { name: '사진 크게 보기' })
  await expect(viewer.getByRole('img')).toHaveCSS('object-fit', 'contain')
  await viewer.getByRole('button', { name: '닫기' }).click()
  await expect(viewer).toHaveCount(0)
  await page.getByRole('button', { name: '보통', exact: true }).click()
  await page.getByText('AI 식단 검토', { exact: false }).first().click()
  await page.getByRole('button', { name: '저녁 식단 사진 크게 보기' }).click()
  await expect.poll(() => viewer.locator('img').evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([563, 1000])
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await page.getByRole('link', { name: '기록', exact: true }).click()
  await page.getByRole('button', { name: /저녁 크게 보기/ }).click()
  await expect(viewer).toBeVisible()
  expect(await fits(page)).toBe(true)
})
