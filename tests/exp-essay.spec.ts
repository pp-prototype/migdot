import { expect, test } from '@playwright/test'

test.use({ baseURL: 'http://127.0.0.1:5176' })

test('포스트잇에서 발견을 뽑아 계정에 저장하고 충돌 시 변경을 덮어쓰지 않는다', async ({ page }) => {
  const uid = '22222222-2222-4222-8222-222222222222'
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: expires }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), {
    access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_at: expires, expires_in: 3600, user,
  })

  let row: { revision: string; workspace: { cards: { text: string; source: { number: number } | null; chapter: number | null }[]; games: { id: string; postitTopic?: string }[] } } | undefined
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
    if (pathname.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['exp-essay', 'post-it-learner'] })
    if (pathname.endsWith('/learning_topics')) return json([{ id: 'topic-ds', name: '다크소울 방송 일기' }])
    if (pathname.endsWith('/learning_notes')) {
      expect(searchParams.get('topic_id')).toBe('eq.topic-ds')
      return json([{ id: 'note-7', topic_id: 'topic-ds', registration_number: 7, title: '가고일 잡음', body: '12트 만에 잡았다', tag: '보스', created_at: '2026-11-30T14:00:00.000Z', photo_jpeg: '/9j/AQ==', photo_paths: [`${uid}/one.webp`] }])
    }
    if (pathname.endsWith('/object/sign/post-it-learner-photos')) return json([{ path: `${uid}/one.webp`, error: null, signedURL: `/object/sign/post-it-learner-photos/${uid}/one.webp?token=t` }])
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
  await page.locator('.app-grid').getByRole('link', { name: /exp=essay/ }).click()
  const essay = page.frameLocator('iframe[title="exp=essay 연구 작업실"]')
  await expect(essay.getByText('MIG DOT 계정에 저장')).toBeVisible()
  await essay.getByRole('navigation', { name: '연구 대상' }).getByRole('link', { name: '다크 소울즈 1' }).click()
  await essay.getByLabel('이 게임의 방송 일기가 담긴 주제').selectOption('topic-ds')
  await essay.getByRole('button', { name: '연결' }).click()
  await expect(essay.getByRole('heading', { name: '가고일 잡음' })).toBeVisible()
  await expect(essay.getByRole('img', { name: '포스트잇 첨부 사진', includeHidden: true })).toHaveCount(2)
  await essay.getByLabel('이 포스트잇에서 발견한 것 한 가지').fill('두 번째 가고일이 나오면 공략 정보의 가치가 생긴다.')
  await essay.getByText('가설', { exact: true }).click()
  await essay.getByLabel('기획서 장').selectOption('2')
  await essay.getByRole('button', { name: '발견 추가' }).click()
  await expect(essay.locator('.card').filter({ hasText: '두 번째 가고일' })).toBeVisible()
  expect(row?.workspace.games.find(game => game.id === 'game-4')?.postitTopic).toBe('topic-ds')
  expect(row?.workspace.cards[0]).toMatchObject({ text: '두 번째 가고일이 나오면 공략 정보의 가치가 생긴다.', chapter: 2, source: { number: 7 } })
  expect(await page.evaluate(() => localStorage.getItem('exp=essay/v1'))).toBeNull()

  await page.reload()
  await essay.getByRole('navigation', { name: '연구 대상' }).getByRole('link', { name: '다크 소울즈 1' }).click()
  await essay.getByRole('link', { name: '기획서', exact: true }).click()
  await expect(essay.locator('#chapter-2').getByText('가설 1')).toBeVisible()
  await essay.locator('#chapter-2').getByRole('button', { name: '수정' }).click()
  await essay.getByRole('textbox', { name: '발견', exact: true }).fill('덮어쓰면 안 되는 수정')
  if (!row) throw new Error('Missing saved row')
  row.revision = '00000000-0000-4000-8000-000000000099'
  await essay.getByRole('button', { name: '저장', exact: true }).click()
  await expect(essay.getByRole('status').filter({ hasText: /다른 창에서 기록이 변경/ })).toBeVisible()
  await expect(essay.getByRole('textbox', { name: '발견', exact: true })).toHaveValue('덮어쓰면 안 되는 수정')
  expect(row.workspace.cards[0].text).toBe('두 번째 가고일이 나오면 공략 정보의 가치가 생긴다.')
  await essay.getByRole('button', { name: '닫기' }).first().click()
  await essay.getByRole('link', { name: 'MIG DOT 홈' }).click()
  await expect(page).toHaveURL('/')
})
