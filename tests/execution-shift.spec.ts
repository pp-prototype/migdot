import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { applyLocal, carriedOver, dueAt, dutyView, parseDuty, ruling, sampleDuty, speech, standing, suggestDue, weekOf, workday, type Duty } from '../src/modules/execution-tracker/shift'
import { shiftNotice, type ShiftCall } from '../supabase/functions/_shared/today-push'

const at = (time: string) => Date.parse(`2026-12-24T${time}:00+09:00`)
const empty = (now: number): Duty => ({ ...sampleDuty(now), shifts: [], charges: [], sittings: [], blocks: [], tasks: [] })

test.describe('근무 규칙', () => {
  test('근무일은 새벽 4시에 바뀌고 자정 넘은 마감은 같은 근무일이다', () => {
    expect(workday(at('03:59'))).toBe('2026-12-23')
    expect(workday(at('04:00'))).toBe('2026-12-24')
    expect(dueAt('2026-12-24', '01:30')).toBe(new Date('2026-12-25T01:30:00+09:00').toISOString())
    expect(suggestDue(at('10:20'))).toBe('12:00')
    expect(suggestDue(at('10:20'), 2)).toBe('18:00')
    expect(suggestDue(at('23:10'))).toBe('01:00')
  })

  test('출근, 유예, 복귀, 퇴근이 화면의 말과 요약을 바꾼다', () => {
    let d = empty(at('10:00'))
    expect(standing(d).stage).toBe('off')
    expect(dutyView(d).action.label).toBe('출근하기')
    d = applyLocal(d, 'clock_in', { charges: [{ id: 'a', title: '기획안', due: '18:00' }] }, at('10:00'))
    d = applyLocal(d, 'start', { id: 's', charge_id: 'a', minutes: 50 }, at('10:01'))
    expect(standing(d).stage).toBe('sitting')
    d = applyLocal(d, 'block', { id: 'b', state: '막힘', remedy: '목차 쓰기', minutes: 10 }, at('10:20'))
    expect(standing(d).stage).toBe('parked')
    expect(d.sittings[0].ended_at).not.toBeNull()
    expect(speech(d, at('17:20'))).toBe('집행 유예 10분이 끝났다. 7시간째 미복귀. 18:00 마감까지 40분. 복귀하라.')
    expect(dutyView(d, at('10:35')).headline).toBe('유예 05:00 초과')
    d = applyLocal(d, 'return', { id: 'b' }, at('10:28'))
    expect(speech(d, at('10:29'))).toContain('복귀를 인정한다')
    expect(() => applyLocal(d, 'clock_out', { resolutions: {} }, at('18:10'))).toThrow()
    d = applyLocal(d, 'clock_out', { resolutions: { a: 'carried' } }, at('18:10'))
    expect(standing(d).stage).toBe('judged')
    expect(carriedOver(d).map(c => c.title)).toEqual(['기획안'])
  })

  test('퇴근을 찍지 않은 날은 다음 날 먼저 판결한다', () => {
    let d = applyLocal(empty(at('10:00')), 'clock_in', { charges: [{ id: 'a', title: '기획안', due: '18:00' }] }, at('10:00'))
    const next = at('10:00') + 86400000
    d = { ...d, today: workday(next) }
    expect(standing(d).stage).toBe('forgotten')
    d = applyLocal(d, 'clock_out', { resolutions: { a: 'dropped' } }, next)
    expect(d.shifts[0].late).toBe(true)
    expect(standing(d).stage).toBe('off')
    expect(weekOf(d, '2026-12-21')).toMatchObject({ days: 1, kept: 0, sealed: 0, total: 1 })
    expect(ruling(weekOf(d, '2026-12-21')).head).toBe('근태 일부 성립')
  })

  test('형식이 어긋난 응답은 받지 않는다', () => {
    const d = sampleDuty(at('10:00'))
    expect(parseDuty(d)).toBe(d)
    expect(() => parseDuty({ ...d, today: '2026-13-40' })).toThrow()
    expect(() => parseDuty({ ...d, charges: [{ ...d.charges[0], status: 'gone' }] })).toThrow()
  })

  test('폰으로 부르는 말은 늦을수록 세지고 두 시간에 멈춘다', () => {
    const call = (over: number): ShiftCall => ({ owner_id: 'o', kind: 'park', ref: 'b', title: '목차 쓰기', parked_minutes: 10, over_minutes: over, due_title: '기획안', due_minutes: 40 })
    expect(shiftNotice(call(0))).toMatchObject({ title: '집행 유예 10분이 끝났다', path: '/execution-tracker' })
    expect(shiftNotice(call(5)).body).toContain('15분째 미복귀. ‘기획안’ 마감까지 40분.')
    expect(shiftNotice(call(120)).title).toBe('마지막 통보')
    expect(new Set([0, 5, 10, 15, 30].map(over => shiftNotice(call(over)).tag)).size).toBe(5)
  })
})

test.describe('로컬 체험', () => {
  test('넘어온 마감으로 출근해 봉인하고 퇴근 판결을 받는다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.clock.install({ time: new Date(at('10:20')) })
    await page.goto('/execution-tracker')
    await expect(page.getByLabel('마감 1', { exact: true })).toHaveValue('시안 피드백 정리')
    await page.getByRole('button', { name: '마감 더 적기' }).click()
    await page.getByLabel('마감 2', { exact: true }).fill('기획안 검토')
    await page.getByLabel('마감 2 시각').fill('09:00')
    await page.getByRole('button', { name: '잠그고 출근' }).click()
    await expect(page.getByRole('alert')).toContainText('시각이 이미 지났다')
    await page.getByLabel('마감 2 시각').fill('15:00')
    await page.getByRole('button', { name: '잠그고 출근' }).click()
    await page.getByRole('button', { name: '시작 선고' }).click()
    await expect(page.getByRole('timer')).toHaveText(/^(50:00|49:\d\d)$/)
    await page.getByRole('button', { name: '끝냈다. 봉인' }).click()
    await expect(page.getByRole('img', { name: /집행 완료/ })).toHaveCount(1)
    await page.getByRole('button', { name: '퇴근', exact: true }).click()
    await page.getByRole('button', { name: '판결받고 퇴근' }).click()
    await expect(page.getByText('마감 2건 중 1건 집행. 출근과 퇴근을 모두 찍었다.')).toBeVisible()
    await page.getByRole('link', { name: '기록', exact: true }).click()
    await expect(page.getByRole('heading', { name: '주간 판결' })).toBeVisible()
    await page.getByText('표로 보기').click()
    await expect(page.getByRole('table').getByRole('row').first()).toContainText('실제 복귀')
    expect(errors).toEqual([])
  })

  test('폰에서는 상태마다 다음 행동이 첫 화면에 있다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await page.clock.install({ time: new Date(at('10:20')) })
    await page.goto('/execution-tracker')
    const step = async (name: string) => { const button = page.getByRole('button', { name, exact: true }); await expect(button).toBeInViewport({ ratio: 1 }); await button.click() }
    await step('잠그고 출근')
    await step('시작 선고')
    await step('막혔다')
    await page.getByLabel('지금 상태 한 줄').fill('구성이 안 잡힌다')
    await page.getByLabel('떠오르는 방안 한 줄').fill('목차 세 줄만 쓴다')
    await step('10분 집행 유예')
    await page.clock.fastForward(12 * 60000)
    await expect(page.getByRole('timer', { name: '초과한 시간' })).toHaveText(/^\+02:0\d$/)
    await step('복귀한다')
    await expect(page.getByRole('button', { name: '시작 선고' })).toBeInViewport({ ratio: 1 })
  })
})

const uid = '44444444-4444-4444-8444-444444444444'
/** The page against the real SQL: every migration the access test applies, without its test files. */
async function cloud(page: Page) {
  const db = await PGlite.create()
  const script = await readFile('scripts/test-access-db.mjs', 'utf8')
  const files = [...new Set([...script.matchAll(/'\.\.\/(supabase\/(?:migrations\/[^']+|tests\/(?:bootstrap|storage-stub)\.sql))'/g)].map(match => match[1]))]
  for (const file of files) await db.exec((await readFile(file, 'utf8')).replace(/^\\.*$/gm, ''))
  await db.exec(`insert into auth.users(id,email) values('${uid}','shift@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const user = { id: uid, email: 'shift@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: expires }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: expires, user })
  const controls = { loseResponse: false, missing: false }
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(), path = new URL(req.url()).pathname
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' }, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (path.endsWith('/user')) return json(user)
    if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['execution-tracker'] })
    if (controls.missing) return json({ code: 'PGRST202', message: 'missing' }, 404)
    try {
      if (path.endsWith('/get_execution_shift')) return json((await db.query<{ data: unknown }>('select public.get_execution_shift() as data')).rows[0].data)
      if (path.endsWith('/change_execution_shift')) {
        const body = req.postDataJSON()
        const { data } = (await db.query<{ data: unknown }>('select public.change_execution_shift($1,$2::jsonb) as data', [body.command, JSON.stringify(body.payload)])).rows[0]
        if (controls.loseResponse) { controls.loseResponse = false; return json({ message: 'gateway' }, 503) }
        return json(data)
      }
    } catch (error) { return json({ code: (error as { code: string }).code, message: (error as Error).message }, 400) }
    return json({ code: 'unexpected' }, 400)
  })
  const count = async (table: string) => Number((await db.query<{ n: number }>(`select count(*) as n from public.${table}`)).rows[0].n)
  return { db, controls, count }
}

test.describe('실제 SQL', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('하루를 저장하고 새로고침해 이으며, 응답이 유실돼도 한 번만 기록한다', async ({ page }) => {
    const { db, controls, count } = await cloud(page)
    try {
      await page.goto('/execution-tracker')
      await page.getByLabel('마감 1', { exact: true }).fill('기획안 초안')
      await page.getByRole('button', { name: '마감 더 적기' }).click()
      await page.getByLabel('마감 2', { exact: true }).fill('견적 회신')
      await page.getByRole('button', { name: '잠그고 출근' }).click()
      await expect(page.getByRole('heading', { name: '기획안 초안' })).toBeVisible()
      controls.loseResponse = true
      await page.getByRole('button', { name: '시작 선고' }).click()
      await expect(page.getByRole('alert')).toContainText('저장 결과를 확인하지 못했습니다')
      await page.getByRole('button', { name: '다시 보내기' }).click()
      await expect(page.getByRole('timer')).toBeVisible()
      expect(await count('execution_sittings')).toBe(1)
      await page.getByRole('button', { name: '막혔다' }).click()
      await page.getByLabel('지금 상태 한 줄').fill('구성이 안 잡힌다')
      await page.getByLabel('떠오르는 방안 한 줄').fill('목차 세 줄만 쓴다')
      await page.getByRole('button', { name: '10분 집행 유예' }).click()
      await expect(page.getByRole('timer', { name: '남은 유예' })).toBeVisible()
      await page.reload()
      await expect(page.getByText('목차 세 줄만 쓴다')).toBeVisible()
      await page.getByLabel('떠오른 것 한 줄').fill('새 앱 아이디어')
      await page.getByRole('button', { name: '세워 두기' }).click()
      await expect(page.getByText('세워 두었다. 퇴근한 뒤에 본다.')).toBeVisible()
      await page.getByRole('button', { name: '복귀한다' }).click()
      await expect(page.getByText('복귀 인정', { exact: true })).toBeVisible()
      const first = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: '기획안 초안' }) })
      await first.getByRole('button', { name: '봉인', exact: true }).click()
      await expect(first.getByRole('img', { name: /집행 완료/ })).toBeVisible()
      await page.getByRole('button', { name: '퇴근', exact: true }).click()
      await page.getByRole('button', { name: '판결받고 퇴근' }).click()
      await expect(page.getByText('새 앱 아이디어')).toBeVisible()
      await page.getByRole('button', { name: '치우기' }).click()
      await expect(page.getByText('새 앱 아이디어')).toHaveCount(0)
      const { rows } = await db.query('select title,status,resolution from public.execution_charges order by title')
      expect(rows).toEqual([{ title: '견적 회신', status: 'unexecuted', resolution: 'carried' }, { title: '기획안 초안', status: 'sealed', resolution: null }])
    } finally { await db.close() }
  })

  test('마이그레이션이 없으면 적용할 파일을 알려 준다', async ({ page }) => {
    const { db, controls } = await cloud(page)
    try {
      controls.missing = true
      await page.goto('/execution-tracker')
      await expect(page.getByRole('alert')).toContainText('202612240004_execution_shifts.sql')
    } finally { await db.close() }
  })
})
