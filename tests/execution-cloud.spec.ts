import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import type { Workspace } from '../src/modules/execution-tracker/workspace'

test.use({ baseURL: 'http://127.0.0.1:5176' })
const uid = '22222222-2222-4222-8222-222222222222'
async function setup(page: Page) {
  const db = await PGlite.create()
  for (const file of ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220001_execution_routine_goals.sql', 'supabase/migrations/202611220002_execution_habit_coaching.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611270002_habit_ninja_day_independence.sql', 'supabase/migrations/202611270003_execution_task_sessions.sql', 'supabase/migrations/202612040004_execution_overrun_guard.sql']) await db.exec(await readFile(file, 'utf8'))
  await db.exec(`insert into auth.users(id,email) values('${uid}','tester@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
  const controls = { conflict: false, failRead: false, loseResponse: false }
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(); const path = new URL(req.url()).pathname
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' }
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (path.endsWith('/user')) return json(user)
    if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['execution-tracker'] })
    if (path.endsWith('/get_execution_workspace')) {
      if (controls.failRead) return json({ code: 'unavailable' }, 503)
      const result = await db.query<{ data: unknown }>('select public.get_execution_workspace() as data')
      return json(result.rows[0].data)
    }
    if (path.endsWith('/change_execution_workspace')) {
      if (controls.conflict) { controls.conflict = false; await db.exec(`update public.execution_workspaces set revision=revision+1 where owner_id='${uid}'`) }
      try {
        const body = req.postDataJSON()
        const result = await db.query<{ data: unknown }>('select public.change_execution_workspace($1,$2,$3::jsonb) as data', [body.expected_revision, body.command, JSON.stringify(body.payload)])
        if (controls.loseResponse) { controls.loseResponse = false; return json({ code: 'unavailable' }, 503) }
        return json(result.rows[0].data)
      } catch (err) { return json({ code: (err as { code: string }).code }, 409) }
    }
    return json({ code: 'unexpected' }, 400)
  })
  return { db, controls }
}

test('실제 SQL로 루틴을 저장하고 새로고침해 복원한다', async ({ page }) => {
  const { db } = await setup(page)
  try {
    await page.goto('/habit-ninja')
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: '루틴 등록', exact: true }).click()
    await dialog.getByLabel('루틴 이름').fill('책 한 쪽 읽기')
    await dialog.getByText('목표와 시작 신호 · 선택').click()
    await dialog.getByLabel('목표', { exact: true }).fill('매일 읽을 시간을 만들기')
    await dialog.getByLabel('기대 결과').fill('일주일에 인상 깊은 문장 하나를 남긴다')
    await dialog.getByLabel('시작 신호').fill('저녁 양치를 마치면')
    await dialog.getByLabel('가장 작은 실천').fill('책 한 문장 읽기')
    await expect(dialog.getByRole('spinbutton')).toHaveCount(0)
    await expect(dialog.getByRole('combobox')).toHaveCount(0)
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    const routine = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: '책 한 쪽 읽기' }) })
    await expect(routine.getByText('오늘 기록 전')).toBeVisible()
    await expect(routine.getByText('레벨 1', { exact: true })).toBeVisible()
    await expect(routine.getByText('레벨 2까지 7일')).toBeVisible()
    await expect(page.getByText('기록하지 않은 루틴 1개', { exact: false })).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 기록' }).click()
    await expect(routine.getByText('오늘 실천 완료')).toBeVisible()
    await expect(routine.getByText('누적 1 XP · 1일 실천')).toBeVisible()
    await page.reload()
    await expect(routine.getByText('매일 읽을 시간을 만들기')).toBeVisible()
    await expect(routine.getByText('일주일에 인상 깊은 문장 하나를 남긴다')).toBeVisible()
    await expect(routine.getByText('레벨 2까지 6일')).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 취소' }).click()
    await expect(routine.getByText('레벨 2까지 7일')).toBeVisible()
    const result = await db.query<{ data: Workspace }>('select public.get_execution_workspace() as data')
    const { today, routines } = result.rows[0].data
    await db.query('update public.execution_routines set created_on=$1,target_days=1 where id=$2', [shift(today, -18), routines[0].id])
    for (const offset of [-18, -15, -11, -8, -3, -1]) {
      await db.query('insert into public.execution_routine_checks(owner_id,routine_id,day) values($1,$2,$3)', [uid, routines[0].id, shift(today, offset)])
    }
    await page.reload()
    await expect(routine.getByText('누적 6 XP · 6일 실천')).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 기록' }).click()
    await expect(page.getByRole('status').filter({ hasText: '레벨 2 달성' })).toBeVisible()
    await expect(routine.getByText('첫 7일 달성')).toBeVisible()
    await page.reload()
    await expect(routine.getByText('레벨 2', { exact: true })).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 취소' }).click()
    await expect(routine.getByText('레벨 1', { exact: true })).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 기록' }).click()
    await expect(routine.getByText('누적 7 XP · 7일 실천')).toBeVisible()
    await page.goto('/habit-ninja')
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 취소' }).click()
    await expect(routine.getByText('오늘 기록 전')).toBeVisible()
    await routine.getByRole('button', { name: '책 한 쪽 읽기 실천 기록' }).click()
    await expect(page.locator('[data-dashes]')).toHaveAttribute('data-dashes', '1')
  } finally { await db.close() }
})

function shift(day: string, count: number) {
  const value = new Date(`${day}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + count); return value.toISOString().slice(0, 10)
}

test('루틴 상세 기록을 복원하고 반복과 난이도에 따라 실천을 제안한다', async ({ page }) => {
  const { db } = await setup(page)
  try {
    const title = '점심 뒤 걷기'
    const fixture = await db.query<{ data: Workspace }>(
      'select public.change_execution_workspace(0,$1,$2::jsonb) as data',
      ['create_routine', JSON.stringify({ title, goal: '꾸준히 움직이기', expected_outcome: '가까운 거리를 걸어서 다니기', target_days: 1 })],
    )
    const { today, routines: [routine] } = fixture.rows[0].data
    await page.goto('/habit-ninja')
    const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title }) })
    await expect(card.getByRole('heading', { name: '가볍게 시작하기' })).toBeVisible()
    await card.getByRole('button', { name: /실천 계획 수정/ }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('목표와 시작 신호 · 선택').click()
    await dialog.getByLabel('시작 신호').fill('점심 식사를 마치면')
    await dialog.getByLabel('가장 작은 실천').fill('건물 밖까지 걷기')
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(card.getByRole('heading', { name: '같은 신호에서 반복하기' })).toBeVisible()

    await db.query('update public.execution_routines set created_on=$1,plan_since=$1 where id=$2', [shift(today, -13), routine.id])
    for (const offset of [-11, -8, -6, -4, -2, -1]) {
      await db.query('insert into public.execution_routine_checks(owner_id,routine_id,day,effort,plan_revision) select $1,id,$3,$4,plan_revision from public.execution_routines where id=$2', [uid, routine.id, shift(today, offset), 'easy'])
    }
    await page.reload()
    const details = card.getByRole('button', { name: `${title} 상세 기록` })
    await details.click()
    await dialog.getByLabel('실천 내용').fill('건물 한 바퀴. 오후에 기분이 나아졌다.')
    await dialog.getByLabel('난이도').selectOption('easy')
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(card.getByRole('heading', { name: '다음 단계 시도하기' })).toBeVisible()
    await expect(card.getByText('누적 7 XP · 7일 실천')).toBeVisible()
    await page.reload()
    await expect(card.getByText('건물 한 바퀴. 오후에 기분이 나아졌다.')).toBeVisible()
    await details.click()
    await expect(dialog.getByLabel('난이도')).toHaveValue('easy')
    await dialog.getByLabel('난이도').selectOption('hard')
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(card.getByRole('heading', { name: '작게 다시 시작하기' })).toBeVisible()
    await expect(card.getByText('누적 7 XP · 7일 실천')).toBeVisible()
    await page.getByRole('link', { name: '실천 기록', exact: true }).click()
    await expect(page.getByText('건물 한 바퀴. 오후에 기분이 나아졌다.')).toBeVisible()
    await expect(page.getByText('버거웠어요')).toBeVisible()
    await page.getByRole('link', { name: '오늘', exact: true }).click()
    await card.getByRole('button', { name: /실천 계획 수정/ }).click()
    await dialog.getByLabel('가장 작은 실천').fill('현관까지 걷기')
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(card.getByText('현관까지 걷기')).toBeVisible()
    await expect(card.getByRole('heading', { name: '같은 신호에서 반복하기' })).toBeVisible()
    await expect(card.getByText('건물 한 바퀴. 오후에 기분이 나아졌다.')).toBeVisible()
  } finally { await db.close() }
})

test('충돌·응답 유실에서 입력을 유지하고 확인 전 중복 저장을 막는다', async ({ page }) => {
  const { db, controls } = await setup(page)
  try {
    await page.goto('/habit-ninja')
    await page.getByRole('button', { name: '루틴 등록', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('루틴 이름').fill('유실되면 안 되는 입력')
    // A committed write whose response is lost must be checked before retrying.
    controls.loseResponse = true
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(dialog.getByText(/저장 결과를 확인하지 못했습니다/)).toBeVisible()
    await expect(dialog.getByLabel('루틴 이름')).toHaveValue('유실되면 안 되는 입력')
    await expect(dialog.getByRole('button', { name: '저장', exact: true })).toBeDisabled()
    await dialog.getByRole('button', { name: '최신 기록 불러오기' }).click()
    await expect(dialog.getByRole('button', { name: '저장', exact: true })).toBeEnabled()
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page.getByRole('heading', { name: '유실되면 안 되는 입력' })).toHaveCount(1)
  } finally { await db.close() }
})
