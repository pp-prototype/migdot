import { expect, test } from '@playwright/test'

test.use({ baseURL: 'http://127.0.0.1:5176' })

test('허브에서 개인 연구를 저장하고 충돌 시 변경을 덮어쓰지 않는다', async ({ page }) => {
  const uid = '22222222-2222-4222-8222-222222222222'
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: expires }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), {
    access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_at: expires, expires_in: 3600, user,
  })

  let row: { revision: string; workspace: { docs: { title: string }[] } } | undefined
  await page.route('http://127.0.0.1:54329/**', async route => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const method = request.method()
    const json = (data: unknown, status = 200) => route.fulfill({
      status,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (method === 'OPTIONS') return json({})
    if (pathname.endsWith('/user')) return json(user)
    if (pathname.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['exp-essay'] })
    if (!pathname.endsWith('/exp_essay_workspaces')) return json({ code: 'unexpected' }, 400)
    if (method === 'GET') {
      expect(searchParams.get('owner_id')).toBe('eq.' + uid)
      return json(row ? [row] : [])
    }
    if (method === 'POST') {
      const body = request.postDataJSON()
      expect(body.owner_id).toBe(uid)
      if (row) return json({ code: '23505' }, 409)
      row = body
    }
    if (method === 'PATCH') {
      expect(searchParams.get('owner_id')).toBe('eq.' + uid)
      if (!row || searchParams.get('revision') !== 'eq.' + row.revision) return json([])
      row = request.postDataJSON()
    }
    return json([{ revision: row?.revision }])
  })

  await page.goto('/')
  await page.locator('.shortcut-grid').getByRole('link', { name: /exp=essay/ }).click()
  const essay = page.frameLocator('iframe[title="exp=essay 연구 작업실"]')
  await expect(essay.getByText('MIG DOT 계정에 저장')).toBeVisible()
  await essay.getByRole('button', { name: '새 문서' }).click()
  await essay.getByLabel('문서 제목').fill('내 게임 연구')
  await essay.getByRole('button', { name: '문서 저장' }).click()
  await expect(essay.getByRole('heading', { name: '내 게임 연구' })).toBeVisible()
  expect(row?.workspace.docs[0].title).toBe('내 게임 연구')
  expect(await page.evaluate(() => localStorage.getItem('exp=essay/v1'))).toBeNull()
  await page.reload()
  await essay.getByRole("link", { name: "전체 문서", exact: true }).click()
  await expect(essay.getByRole('link', { name: /내 게임 연구/ }).first()).toBeVisible()
  await essay.getByRole('link', { name: /내 게임 연구/ }).first().click()
  await essay.getByRole('button', { name: '문서 편집' }).click()
  await essay.getByLabel('문서 제목').fill('덮어쓰면 안 되는 초안')
  if (!row) throw new Error('Missing saved row')
  row.revision = '00000000-0000-4000-8000-000000000099'
  await essay.getByRole('button', { name: '문서 저장' }).click()
  await expect(essay.getByRole('status').filter({ hasText: /다른 창에서 기록이 변경/ })).toBeVisible()
  await expect(essay.getByLabel('문서 제목')).toHaveValue('덮어쓰면 안 되는 초안')
  expect(row.workspace.docs[0].title).toBe('내 게임 연구')
  page.once('dialog', dialog => dialog.accept())
  await essay.getByRole('button', { name: '편집 화면 나가기' }).click()
  await essay.getByRole('link', { name: 'MIG DOT 홈' }).click()
  await expect(page).toHaveURL('/')
})
