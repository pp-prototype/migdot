import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { emptyWorkspace, type Workspace } from '../src/modules/goal-keeper/model'

test.describe('메인 오늘 보드 · 로컬 체험', () => {
  test('권한 있는 앱 카드를 맨 위에 보여 주고 대표 행동으로 이동한다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    const board = page.getByRole('region', { name: '오늘', exact: true })
    await expect(board.getByRole('article')).toHaveCount(4)
    await expect(board.getByRole('article', { name: '익스큐셔너' })).toContainText('아직 출근 전이다')
    await expect(board.getByRole('article', { name: '골. 키퍼' })).toContainText('오늘 할 일 적은 프로젝트')
    // Habit Ninja is retired: no card on the board.
    await expect(board.getByRole('article', { name: 'Habit Ninja' })).toHaveCount(0)
    await expect(board.getByRole('article', { name: '1일 1극기' })).toContainText('남은 오늘을 다시 짠다')
    await expect(board.getByRole('article', { name: '1일 1극기' })).not.toContainText('kg')
    await expect(board.getByRole('article', { name: '메타 월렛' })).toContainText('이번 주 놀 돈 80,000원')
    await expect(board.getByText('미리보기')).toHaveCount(4)
    const apps = page.locator('.apps-section')
    await expect(apps.getByRole('link', { name: /포스트잇 러너/ })).toBeVisible()
    expect((await board.boundingBox())!.y).toBeLessThan((await apps.boundingBox())!.y)
    await page.screenshot({ path: testInfo.outputPath('today-desktop.png'), fullPage: true })
    await page.setViewportSize({ width: 400, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('today-mobile.png') })
    expect(errors).toEqual([])
  })
})

const uid = '22222222-2222-4222-8222-222222222222'
const seoulToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now())

/** Real executioner SQL in PGlite; the Goal Keeper row is kept in memory like PostgREST would. */
async function cloud(page: Page) {
  const db = await PGlite.create()
  for (const file of ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220001_execution_routine_goals.sql', 'supabase/migrations/202611220002_execution_habit_coaching.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611270002_habit_ninja_day_independence.sql', 'supabase/migrations/202611270003_execution_task_sessions.sql', 'supabase/migrations/202612040004_execution_overrun_guard.sql', 'supabase/migrations/202612050001_goal_keeper.sql']) await db.exec(await readFile(file, 'utf8'))
  await db.exec(`insert into auth.users(id,email) values('${uid}','tester@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const today = seoulToday()
  const goal = { id: 'g1', areaId: null, title: '첫 고객 열 명', why: '', start: '2026-11-01', end: null, state: 'active', reviewDay: null, activatedAt: '2026-11-01', overLimitReason: null, directions: [], closed: null }
  const projects = [
    { id: 'p1', goalId: 'g1', areaId: null, title: '랜딩 페이지', state: 'active', due: null, checks: [], plan: { day: today, text: '첫 화면 문구 쓰기' } },
    { id: 'p2', goalId: 'g1', areaId: null, title: '인터뷰', state: 'active', due: null, checks: [], plan: { day: today, text: '두 명에게 연락' } },
  ]
  const keeper = { row: { revision: 'r0', workspace: { ...emptyWorkspace(), goals: [goal], projects } } as { revision: string; workspace: Workspace }, fail: false }
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'content-type': 'application/json' }
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (path.endsWith('/user')) return json(user)
    if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['execution-tracker', 'goal-keeper'] })
    try {
      if (path.endsWith('/get_execution_workspace')) return json((await db.query<{ data: unknown }>('select public.get_execution_workspace() as data')).rows[0].data)
      if (path.endsWith('/get_execution_shift')) return json({ now: new Date().toISOString(), today, settings: { playlist_url: '', shortcut_name: '' }, shifts: [], charges: [], sittings: [], blocks: [], ideas: [], tasks: [] })
      if (path.endsWith('/change_execution_workspace')) {
        const body = req.postDataJSON()
        return json((await db.query<{ data: unknown }>('select public.change_execution_workspace($1,$2,$3::jsonb) as data', [body.expected_revision, body.command, JSON.stringify(body.payload)])).rows[0].data)
      }
    } catch (err) { return json({ code: (err as { code: string }).code, message: (err as Error).message }, 400) }
    if (path === '/rest/v1/goal_keeper_workspaces') {
      if (keeper.fail) return json({ message: 'Broken' }, 500)
      if (req.method() === 'PATCH') {
        if (url.searchParams.get('revision') !== `eq.${keeper.row.revision}`) return json([])
        keeper.row = req.postDataJSON()
      }
      return json([keeper.row])
    }
    return json({ code: 'unexpected' }, 400)
  })
  return { db, keeper, today }
}

test.describe('메인 오늘 보드 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('카드 하나가 실패해도 다른 카드는 그대로 보이고 다시 시도할 수 있다', async ({ page }) => {
    const { db, keeper } = await cloud(page)
    try {
      keeper.fail = true
      await page.goto('/')
      const board = page.getByRole('region', { name: '오늘', exact: true })
      await expect(board.getByRole('article', { name: '익스큐셔너' })).toContainText('아직 출근 전이다')
      await expect(board.getByRole('article', { name: 'Habit Ninja' })).toHaveCount(0)
      const keeperCard = board.getByRole('article', { name: '골. 키퍼' })
      await expect(keeperCard).toContainText('불러오지 못했어요')
      keeper.fail = false
      await keeperCard.getByRole('button', { name: '다시 시도' }).click()
      await expect(keeperCard).toContainText('오늘 할 일 적은 프로젝트 2 / 2')
    } finally { await db.close() }
  })
})
