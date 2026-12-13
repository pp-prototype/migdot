import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { emptyWorkspace, type Project, type Workspace } from '../src/modules/goal-keeper/model'
import { addLink, applyLinked, linkFor, pendingLinkIds, type TaskLink } from '../src/modules/goal-keeper/links'
import type { LinkedTask } from '../src/modules/execution-tracker/ports'

const TODAY = '2026-12-13'
function project(id: string, checks: string[] = []): Project {
  return { id, goalId: null, areaId: null, title: `프로젝트 ${id}`, state: 'active', due: null, checks }
}
function link(taskId: string, projectId: string, patch: Partial<TaskLink> = {}): TaskLink {
  return { taskId, projectId, sentOn: TODAY, text: '할 일', status: 'open', ...patch }
}
function ws(projects: Project[], links: TaskLink[] = []): Workspace {
  return { ...emptyWorkspace(), projects, links }
}
const task = (id: string, patch: Partial<LinkedTask> = {}): LinkedTask => ({ id, ref: 'p', status: 'open', completedOn: null, ...patch })

test.describe('골키퍼 → 익스큐셔너 연결 규칙', () => {
  test('보낸 연결은 열린 상태로 남고 오늘 그 프로젝트의 연결로 찾는다', () => {
    const next = addLink(ws([project('p')]), { taskId: 't1', projectId: 'p', sentOn: TODAY, text: '체크리스트' })
    expect(next.links).toEqual([{ taskId: 't1', projectId: 'p', sentOn: TODAY, text: '체크리스트', status: 'open' }])
    expect(linkFor(next, 'p', TODAY)?.taskId).toBe('t1')
    expect(linkFor(next, 'p', '2026-12-14')).toBeUndefined()
    expect(linkFor(next, 'other', TODAY)).toBeUndefined()
  })

  test('연결 목록이 없던 기록도 읽는다', () => {
    const old = { ...emptyWorkspace(), projects: [project('p')] }
    expect(linkFor(old, 'p', TODAY)).toBeUndefined()
    expect(pendingLinkIds(old, TODAY)).toEqual([])
    expect(applyLinked(old, [], TODAY)).toBeNull()
  })

  test('완료된 과업은 완료한 날의 7일 칸을 한 번만 채운다', () => {
    const start = ws([project('p', ['2026-12-10'])], [link('t1', 'p', { sentOn: '2026-12-11' })])
    const applied = applyLinked(start, [task('t1', { status: 'completed', completedOn: '2026-12-12' })], TODAY)!
    expect(applied.projects[0].checks).toEqual(['2026-12-10', '2026-12-12'])
    expect(applied.links![0]).toMatchObject({ status: 'completed', appliedOn: '2026-12-12' })
    // The user unticks the day: the next sync must not tick it again.
    const unticked = { ...applied, projects: [{ ...applied.projects[0], checks: ['2026-12-10'] }] }
    expect(applyLinked(unticked, [task('t1', { status: 'completed', completedOn: '2026-12-12' })], TODAY)).toBeNull()
  })

  test('이미 체크한 날이면 칸은 그대로 두고 반영만 기록한다', () => {
    const start = ws([project('p', [TODAY])], [link('t1', 'p')])
    const applied = applyLinked(start, [task('t1', { status: 'completed', completedOn: TODAY })], TODAY)!
    expect(applied.projects[0].checks).toEqual([TODAY])
    expect(applied.links![0].appliedOn).toBe(TODAY)
  })

  test('7일보다 오래전에 완료한 과업은 칸을 채우지 않는다', () => {
    const start = ws([project('p')], [link('t1', 'p', { sentOn: '2026-11-30' })])
    const applied = applyLinked(start, [task('t1', { status: 'completed', completedOn: '2026-12-06' })], TODAY)!
    expect(applied.projects[0].checks).toEqual([])
    expect(applied.links![0].appliedOn).toBe('2026-12-06')
    const edge = applyLinked(start, [task('t1', { status: 'completed', completedOn: '2026-12-07' })], TODAY)!
    expect(edge.projects[0].checks).toEqual(['2026-12-07'])
  })

  test('취소된 과업은 체크하지 않고 상태만 바꾼다', () => {
    const start = ws([project('p')], [link('t1', 'p')])
    const applied = applyLinked(start, [task('t1', { status: 'cancelled' })], TODAY)!
    expect(applied.projects[0].checks).toEqual([])
    expect(applied.links![0]).toMatchObject({ status: 'cancelled' })
    expect(applied.links![0].appliedOn).toBeUndefined()
    expect(pendingLinkIds({ ...applied, links: [{ ...applied.links![0], sentOn: '2026-12-12' }] }, TODAY)).toEqual([])
  })

  test('다시 열린 과업은 반영한 체크를 되돌리지 않는다', () => {
    const start = ws([project('p', [TODAY])], [link('t1', 'p', { status: 'completed', appliedOn: TODAY })])
    const applied = applyLinked(start, [task('t1', { status: 'open' })], TODAY)!
    expect(applied.projects[0].checks).toEqual([TODAY])
    expect(applied.links![0]).toMatchObject({ status: 'open', appliedOn: TODAY })
  })

  test('바뀐 것이 없으면 저장하지 않도록 null을 돌려준다', () => {
    const start = ws([project('p')], [link('t1', 'p')])
    expect(applyLinked(start, [task('t1')], TODAY)).toBeNull()
    expect(applyLinked(start, [], TODAY)).toBeNull()
  })

  test('상태를 확인할 연결: 반영 전이거나 오늘 보낸 것', () => {
    const links = [
      link('waiting', 'p', { sentOn: '2026-12-01' }),
      link('applied-old', 'p', { sentOn: '2026-12-01', status: 'completed', appliedOn: '2026-12-02' }),
      link('applied-today', 'q', { status: 'completed', appliedOn: TODAY }),
      link('cancelled-old', 'p', { sentOn: '2026-12-01', status: 'cancelled' }),
    ]
    expect(pendingLinkIds(ws([project('p'), project('q')], links), TODAY)).toEqual(['waiting', 'applied-today'])
  })

  test('지워진 프로젝트의 연결은 반영만 기록한다', () => {
    const start = ws([], [link('t1', 'gone')])
    const applied = applyLinked(start, [task('t1', { status: 'completed', completedOn: TODAY })], TODAY)!
    expect(applied.projects).toEqual([])
    expect(applied.links![0].appliedOn).toBe(TODAY)
  })
})

test.describe('메인 오늘 보드 · 로컬 체험', () => {
  test('권한 있는 앱 카드를 맨 위에 보여 주고 대표 행동으로 이동한다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    const board = page.getByRole('region', { name: '오늘' })
    await expect(board.getByRole('article')).toHaveCount(3)
    await expect(board.getByRole('article', { name: '익스큐셔너' })).toContainText('남은 과업 3개')
    await expect(board.getByRole('article', { name: '골. 키퍼' })).toContainText('오늘 할 일 적은 프로젝트')
    await expect(board.getByRole('article', { name: 'Habit Ninja' })).toContainText('남은 루틴 1 / 3')
    await expect(board.getByRole('article', { name: '메타 월렛' })).toHaveCount(0)
    await expect(board.getByText('미리보기')).toHaveCount(3)
    const apps = page.locator('.apps-section')
    await expect(apps.getByRole('link', { name: /포스트잇 러너/ })).toBeVisible()
    expect((await board.boundingBox())!.y).toBeLessThan((await apps.boundingBox())!.y)
    await page.screenshot({ path: testInfo.outputPath('today-desktop.png'), fullPage: true })
    await page.setViewportSize({ width: 400, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('today-mobile.png') })
    await board.getByRole('article', { name: 'Habit Ninja' }).getByRole('link', { name: '루틴 체크' }).click()
    await expect(page).toHaveURL('/habit-ninja')
    expect(errors).toEqual([])
  })

  test('골키퍼 오늘 할 일을 익스큐셔너로 보내면 보낸 상태가 된다', async ({ page }, testInfo) => {
    await page.goto('/goal-keeper/goals/launch')
    const send = page.getByRole('button', { name: '출시 준비 오늘 할 일을 익스큐셔너에 보내기' })
    await expect(send).toBeVisible()
    await send.click()
    await expect(page.getByText('실행 중', { exact: true })).toBeVisible()
    await expect(send).toHaveCount(0)
    // An unsaved edit goes out with the send and is kept.
    const line = page.getByLabel('베타 운영 오늘 할 일')
    await line.fill('피드백 세 건 답장')
    await page.getByRole('button', { name: '베타 운영 오늘 할 일을 익스큐셔너에 보내기' }).click()
    await expect(page.getByText('실행 중', { exact: true })).toHaveCount(2)
    await expect(line).toHaveValue('피드백 세 건 답장')
    const routine = page.getByRole('group', { name: '출시 준비 최근 7일 실행' }).locator('xpath=ancestor::div[2]')
    await routine.screenshot({ path: testInfo.outputPath('keeper-send-desktop.png') })
    await page.setViewportSize({ width: 400, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await routine.screenshot({ path: testInfo.outputPath('keeper-send-mobile.png') })
  })
})

const uid = '22222222-2222-4222-8222-222222222222'
const seoulToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now())

/** Real executioner SQL in PGlite; the Goal Keeper row is kept in memory like PostgREST would. */
async function cloud(page: Page) {
  const db = await PGlite.create()
  for (const file of ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220001_execution_routine_goals.sql', 'supabase/migrations/202611220002_execution_habit_coaching.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611270002_habit_ninja_day_independence.sql', 'supabase/migrations/202611270003_execution_task_sessions.sql', 'supabase/migrations/202612040004_execution_overrun_guard.sql', 'supabase/migrations/202612050001_goal_keeper.sql', 'supabase/migrations/202612130002_execution_task_sources.sql']) await db.exec(await readFile(file, 'utf8'))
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
      if (path.endsWith('/change_execution_workspace')) {
        const body = req.postDataJSON()
        return json((await db.query<{ data: unknown }>('select public.change_execution_workspace($1,$2,$3::jsonb) as data', [body.expected_revision, body.command, JSON.stringify(body.payload)])).rows[0].data)
      }
      if (path.endsWith('/send_execution_task')) {
        const body = req.postDataJSON()
        return json((await db.query<{ id: string }>('select public.send_execution_task($1,$2::jsonb) as id', [body.task_title, JSON.stringify(body.source)])).rows[0].id)
      }
      if (path === '/rest/v1/execution_tasks') {
        const ids = (url.searchParams.get('id') ?? '').replace(/^in\.\(|\)$/g, '').split(',').filter(Boolean)
        return json((await db.query('select id,status,completed_at,source_ref from public.execution_tasks where id = any($1::uuid[])', [ids])).rows)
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
      const board = page.getByRole('region', { name: '오늘' })
      await expect(board.getByRole('article', { name: '익스큐셔너' })).toContainText('오늘 과업이 아직 없어요')
      await expect(board.getByRole('article', { name: 'Habit Ninja' })).toContainText('아직 루틴이 없어요')
      const keeperCard = board.getByRole('article', { name: '골. 키퍼' })
      await expect(keeperCard).toContainText('불러오지 못했어요')
      keeper.fail = false
      await keeperCard.getByRole('button', { name: '다시 시도' }).click()
      await expect(keeperCard).toContainText('오늘 할 일 적은 프로젝트 2 / 2')
    } finally { await db.close() }
  })

  test('보낸 과업을 익스큐셔너에서 완료하면 골키퍼 7일 칸이 한 번 채워진다', async ({ page }) => {
    const { db, keeper, today } = await cloud(page)
    try {
      await page.goto('/goal-keeper/goals/g1')
      await page.getByRole('button', { name: '랜딩 페이지 오늘 할 일을 익스큐셔너에 보내기' }).click()
      await expect(page.getByText('실행 중', { exact: true })).toBeVisible()
      const sent = await db.query<{ id: string; title: string; source_module: string; source_ref: string; source_label: string }>('select id,title,source_module,source_ref,source_label from public.execution_tasks')
      expect(sent.rows).toMatchObject([{ title: '첫 화면 문구 쓰기', source_module: 'goal-keeper', source_ref: 'p1', source_label: '랜딩 페이지' }])
      expect(keeper.row.workspace.links).toMatchObject([{ taskId: sent.rows[0].id, projectId: 'p1', sentOn: today, status: 'open' }])

      await page.goto('/execution-tracker')
      const card = page.locator('li').filter({ hasText: '첫 화면 문구 쓰기' })
      await expect(card).toContainText('골. 키퍼에서 보냄 · 랜딩 페이지')
      await card.getByRole('button', { name: '과업 완료' }).click()
      await expect(page.getByText('집행 완료. 과업을 마쳤습니다.')).toBeVisible()

      await page.goto('/goal-keeper/goals/g1')
      await expect(page.getByText('실행 완료', { exact: true })).toBeVisible()
      const todayCell = page.getByRole('group', { name: '랜딩 페이지 최근 7일 실행' }).getByRole('button', { name: /\(오늘\)/ })
      await expect(todayCell).toHaveAttribute('aria-pressed', 'true')
      expect(keeper.row.workspace.links![0]).toMatchObject({ status: 'completed', appliedOn: today })
      // Unticking sticks: the next sync must not tick the day again.
      await todayCell.click()
      await expect(todayCell).toHaveAttribute('aria-pressed', 'false')
      await page.reload()
      await expect(page.getByText('실행 완료', { exact: true })).toBeVisible()
      await expect(todayCell).toHaveAttribute('aria-pressed', 'false')

      await page.goto('/')
      await expect(page.getByRole('article', { name: '익스큐셔너' })).toContainText('오늘 과업을 모두 마쳤어요')
    } finally { await db.close() }
  })

  test('익스큐셔너에서 오늘을 마감했으면 이유를 알려 주고 보내지 않는다', async ({ page }) => {
    const { db, keeper } = await cloud(page)
    try {
      await db.exec(`insert into public.execution_days(owner_id,day,closed,reflection,tomorrow) values('${uid}',(now() at time zone 'Asia/Seoul')::date,true,'','')`)
      await page.goto('/goal-keeper/goals/g1')
      await page.getByRole('button', { name: '인터뷰 오늘 할 일을 익스큐셔너에 보내기' }).click()
      await expect(page.getByRole('alert')).toHaveText('익스큐셔너에서 오늘을 다시 열어야 보낼 수 있어요.')
      expect((await db.query('select 1 from public.execution_tasks')).rows).toHaveLength(0)
      expect(keeper.row.workspace.links ?? []).toEqual([])
    } finally { await db.close() }
  })
})
