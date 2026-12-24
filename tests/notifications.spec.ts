import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test.describe('메인 알림 설정 · 로컬 체험', () => {
  test('오늘 보드에서 알림 설정을 열고 권한 있는 앱의 기본 일정을 본다', async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/')
    await page.getByRole('region', { name: '오늘', exact: true }).getByRole('link', { name: '알림 설정' }).click()
    await expect(page).toHaveURL('/notifications')
    await expect(page.getByRole('heading', { name: '알림', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['아침 오늘 요약', '목표 설계실 판정', '익스큐셔너 봉인 전 마감', '메타 월렛 주간 보고', '메타 월렛 월급날', '포스트잇 러너 멈춘 보드', '1일 1극기 저녁 바닥', '1일 1극기 복귀'])
    await expect(page.getByRole('combobox', { name: '익스큐셔너 봉인 전 마감 시' })).toHaveValue('17')
    await expect(page.getByRole('combobox', { name: '아침 오늘 요약 분' })).toHaveValue('00')
    await expect(page.getByRole('switch', { name: '목표 설계실 판정' })).toBeChecked()
    await expect(page.getByRole('switch', { name: '목표 설계실 판정' })).toBeDisabled()
    await expect(page.getByRole('button', { name: '알림 켜기' })).toBeDisabled()
    await expect(page.getByText('체험 모드에서는 기본 일정만 보여 주고 바꿀 수 없어요.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('notifications-desktop.png'), fullPage: true })
    await page.setViewportSize({ width: 400, height: 860 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('notifications-mobile.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  test('앱 안의 알림 설정은 메인 알림 화면으로 간다', async ({ page }) => {
    await page.goto('/habit-ninja/reminders')
    await expect(page).toHaveURL('/notifications')
    await page.goto('/execution-tracker/reminders')
    await expect(page).toHaveURL('/notifications')
    await page.goto('/habit-ninja')
    await page.getByRole('navigation', { name: 'Habit Ninja 메뉴' }).getByRole('link', { name: '알림 설정' }).click()
    await expect(page).toHaveURL('/notifications')
  })

  test('앱마다 자기 파비콘을 쓰고 메인으로 오면 MIG DOT 아이콘으로 돌아간다', async ({ page }) => {
    const icon = () => page.locator('link[rel="icon"]')
    // Apps show their picture's 64px tile (scripts/app-art.mjs) instead of the glyph SVG.
    await page.goto('/goal-keeper')
    await expect(icon()).toHaveAttribute('href', '/icons/goal-keeper-64.png')
    await expect(icon()).toHaveAttribute('type', 'image/png')
    await page.goto('/execution-tracker')
    await expect(icon()).toHaveAttribute('href', '/executioner/favicon.png')
    await expect(icon()).toHaveAttribute('type', 'image/png')
    await page.goto('/')
    await expect(icon()).toHaveAttribute('href', '/favicon-64.png')
    for (const path of ['/icons/goal-keeper.svg', '/icons/habit-ninja-192.png', '/favicon-64.png', '/pwa-icon-maskable-512.png', '/icons/reverse-frame-diver-128.png', '/icons/meta-wallet-badge.png', '/icons/mig-dot-badge.png', '/icons/execution-tracker-badge.png']) {
      expect((await page.request.get(path)).status(), path).toBe(200)
    }
  })
})

const uid = '22222222-2222-4222-8222-222222222222'

/** Real push SQL in PGlite behind the Supabase routes the page calls. */
async function cloud(page: Page) {
  const db = await PGlite.create()
  for (const file of ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611250001_meta_wallet_workspace.sql', 'supabase/migrations/202612050001_goal_keeper.sql', 'supabase/migrations/202612130004_today_push.sql', 'supabase/migrations/202612240006_meta_wallet_report_push.sql', 'supabase/migrations/202612240007_goal_verdict_push.sql']) await db.exec(await readFile(file, 'utf8'))
  await db.exec(`insert into auth.users(id,email) values('${uid}','tester@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
  const controls = { failSave: false }
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(); const path = new URL(req.url()).pathname
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' }
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (path.endsWith('/user')) return json(user)
    if (path.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['execution-tracker', 'goal-keeper', 'meta-wallet'] })
    try {
      if (path === '/rest/v1/push_preferences') return json((await db.query(`select kind, enabled, send_at::text from public.push_preferences where owner_id = '${uid}'`)).rows)
      const body = req.method() === 'POST' ? req.postDataJSON() : {}
      if (path.endsWith('/set_push_preference')) {
        if (controls.failSave) return json({ message: 'Broken' }, 500)
        await db.query('select public.set_push_preference($1,$2,$3::time)', [body.push_kind, body.is_enabled, body.at_time])
        return json(null)
      }
      if (path.endsWith('/enable_push')) { await db.query('select public.enable_push($1,$2,$3)', [body.push_endpoint, body.encryption_key, body.browser_secret]); return json(null) }
      if (path.endsWith('/disable_push')) { await db.query('select public.disable_push($1)', [body.push_endpoint]); return json(null) }
      if (path.endsWith('/has_push_subscription')) return json((await db.query<{ on: boolean }>('select public.has_push_subscription($1) as on', [body.push_endpoint])).rows[0].on)
    } catch (err) { return json({ code: (err as { code: string }).code, message: (err as Error).message }, 400) }
    return json({ code: 'unexpected' }, 400)
  })
  return { db, controls }
}

test.describe('메인 알림 설정 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('알림마다 켜기와 시각을 바꾸면 저장되고 새로고침 뒤에도 남는다', async ({ page }) => {
    const { db, controls } = await cloud(page)
    try {
      await page.goto('/notifications')
      await expect(page.getByRole('heading', { level: 3 })).toHaveText(['아침 오늘 요약', '목표 설계실 판정', '익스큐셔너 봉인 전 마감', '메타 월렛 주간 보고', '메타 월렛 월급날'])
      await page.getByRole('combobox', { name: '메타 월렛 주간 보고 시' }).selectOption('21')
      await expect(page.getByRole('status').filter({ hasText: '저장했어요.' })).toBeVisible()
      await page.getByRole('combobox', { name: '메타 월렛 주간 보고 분' }).selectOption('30')
      await expect(page.getByRole('combobox', { name: '메타 월렛 주간 보고 분' })).toBeEnabled()
      await page.getByRole('switch', { name: '목표 설계실 판정' }).click()
      await expect(page.getByRole('switch', { name: '목표 설계실 판정' })).not.toBeChecked()
      await expect(page.getByRole('switch', { name: '목표 설계실 판정' })).toBeEnabled()
      expect((await db.query('select kind, enabled, send_at::text as at from public.push_preferences order by kind')).rows)
        .toEqual([{ kind: 'goal-verdict', enabled: false, at: '19:00:00' }, { kind: 'wallet-report', enabled: true, at: '21:30:00' }])

      await page.reload()
      await expect(page.getByRole('combobox', { name: '메타 월렛 주간 보고 시' })).toHaveValue('21')
      await expect(page.getByRole('combobox', { name: '메타 월렛 주간 보고 분' })).toHaveValue('30')
      await expect(page.getByRole('switch', { name: '목표 설계실 판정' })).not.toBeChecked()
      await expect(page.getByRole('switch', { name: '아침 오늘 요약' })).toBeChecked()

      controls.failSave = true
      await page.getByRole('combobox', { name: '아침 오늘 요약 시' }).selectOption('07')
      await expect(page.getByRole('alert')).toHaveText('알림 설정을 저장하지 못했어요. 다시 시도해 주세요.')
      await expect(page.getByRole('combobox', { name: '아침 오늘 요약 시' })).toHaveValue('08')
    } finally { await db.close() }
  })

  test('기기 알림을 켜고 새로고침한 뒤 끄면 구독이 해제된다', async ({ page }) => {
    const { db } = await cloud(page)
    try {
      await page.context().grantPermissions(['notifications'])
      await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { value: 'granted' })
        const endpoint = 'https://fcm.googleapis.com/fcm/send/local-ui-test'
        const subscription = {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) } }),
          unsubscribe: async () => { sessionStorage.removeItem('test-push-endpoint'); return true },
        }
        PushManager.prototype.getSubscription = async () =>
          sessionStorage.getItem('test-push-endpoint') ? subscription as PushSubscription : null
        PushManager.prototype.subscribe = async () => {
          sessionStorage.setItem('test-push-endpoint', endpoint)
          return subscription as PushSubscription
        }
      })
      await page.goto('/notifications')
      await page.getByRole('button', { name: '알림 켜기' }).click()
      await expect(page.getByRole('button', { name: '알림 끄기' })).toBeEnabled()
      await expect(page.getByText('이 기기에서 아래 알림을 받습니다.')).toBeVisible()
      expect((await db.query('select owner_id from public.execution_push_subscriptions')).rows).toEqual([{ owner_id: uid }])
      await page.reload()
      await expect(page.getByRole('button', { name: '알림 끄기' })).toBeEnabled()
      await page.getByRole('button', { name: '알림 끄기' }).click()
      await expect(page.getByRole('button', { name: '알림 켜기' })).toBeEnabled()
      expect((await db.query('select id from public.execution_push_subscriptions')).rows).toHaveLength(0)
    } finally { await db.close() }
  })
})
