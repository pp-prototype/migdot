import { expect, test, type Page } from '@playwright/test'

const uid = '33333333-3333-4333-8333-333333333333'
const key = 'recobs_' + 'a1'.repeat(32)

async function signIn(page: Page) {
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: expires }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), {
    access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_at: expires, expires_in: 3600, user,
  })
  return user
}

type Row = Record<string, unknown>
async function mockSupabase(page: Page, state: { overlay: Row | null; devices: Row[]; saves: Row[]; allowedStyles?: string[]; noSpriteColumn?: boolean }) {
  const user = await signIn(page)
  await page.route('http://127.0.0.1:54329/**', async route => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const method = request.method()
    const json = (data: unknown, status = 200) => route.fulfill({
      status,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
    const single = (request.headers().accept ?? '').includes('vnd.pgrst.object')
    if (method === 'OPTIONS') return json({})
    if (pathname.endsWith('/user')) return json(user)
    if (pathname.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'member', module_ids: ['rec-obs'] })
    if (pathname.endsWith('/rec_obs_overlays')) {
      if (method === 'GET') {
        expect(searchParams.get('owner_id')).toBe('eq.' + uid)
        if (state.noSpriteColumn && searchParams.get('select')?.split(',').includes('sprite')) {
          return json({ code: '42703', details: null, hint: null, message: 'column rec_obs_overlays.sprite does not exist' }, 400)
        }
        return json(state.overlay ? (single ? state.overlay : [state.overlay]) : (single ? null : []))
      }
      const body = request.postDataJSON()
      expect(searchParams.get('on_conflict')).toBe('owner_id')
      if (state.noSpriteColumn && 'sprite' in body) {
        return json({ code: 'PGRST204', details: null, hint: null, message: "Could not find the 'sprite' column of 'rec_obs_overlays' in the schema cache" }, 400)
      }
      if (state.allowedStyles && !state.allowedStyles.includes(String(body.style))) {
        return json({ code: '23514', details: null, hint: null, message: 'new row for relation "rec_obs_overlays" violates check constraint "rec_obs_overlays_style_check"' }, 400)
      }
      state.saves.push(body)
      state.overlay = { ...body, updated_at: '2026-12-04T02:00:00+00:00' }
      return json(single ? { updated_at: '2026-12-04T02:00:00+00:00' } : [{ updated_at: '2026-12-04T02:00:00+00:00' }], 201)
    }
    if (pathname.endsWith('/rpc/rec_obs_create_device')) {
      expect(request.postDataJSON()).toEqual({ device_label: '거실 방송 PC' })
      state.devices.push({ id: 'device-2', label: '거실 방송 PC', created_at: '2026-12-04T03:00:00Z', last_seen_at: null })
      return json(key)
    }
    if (pathname.endsWith('/rec_obs_devices')) {
      if (method === 'DELETE') {
        state.devices = state.devices.filter(device => 'eq.' + device.id !== searchParams.get('id'))
        return json(null, 204)
      }
      return json(state.devices)
    }
    return json({ code: 'unexpected', pathname }, 400)
  })
}

test.describe('REC-OBS with an account', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('explains a save rejected because the style migration is missing', async ({ page }) => {
    const state = { overlay: { style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '거상', goal: '', run: '1', best: '', logo: true, current: null, total: null, notes: '', updated_at: '2026-12-04T01:00:00+00:00' } as Row, devices: [], saves: [] as Row[], allowedStyles: ['journal', 'tape', 'mmo', 'lab'] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await page.getByRole('radio', { name: /사이버 RTS/ }).check()
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByText('202612140001_rec_obs_yokai_styles.sql')).toBeVisible()
    expect(state.saves).toHaveLength(0)
    await page.getByRole('radio', { name: /Tape REC/ }).check()
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
  })

  test('edits the broadcast record, previews it, and saves to the account', async ({ page }) => {
    const state = { overlay: { mode: 'wide', broadcast: 'PLAYING', game: '천하제일상 거상', goal: '신수 레벨 200', run: '13', best: '기린 전직', logo: true, current: 196, total: 200, notes: '- 메모', updated_at: '2026-12-04T01:00:00+00:00' } as Row, devices: [], saves: [] as Row[] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')

    await expect(page.getByLabel('게임명')).toHaveValue('천하제일상 거상')
    const preview = page.frameLocator('iframe[title="오버레이 미리보기"]')
    await expect(page.getByRole('radio', { name: /Pixel Journal/ })).toBeChecked()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'journal')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('천하제일상 거상')

    await page.getByLabel('게임명').fill('PokeRogue')
    await page.getByLabel('방송 상태').selectOption('BREAK')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('PokeRogue')
    await expect(preview.locator('#stage')).toHaveAttribute('data-state', 'break')
    await expect(preview.getByText('잠시 쉬는 중')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: '저장하지 않은 변경' })).toBeVisible()

    // Switching style reloads the preview with that style's page and keeps the values.
    await page.getByRole('radio', { name: /Tape REC/ }).check()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'tape')
    await expect(preview.locator('#label h1')).toHaveText('PokeRogue')
    await expect(preview.locator('#bluescreen')).toBeVisible()
    await expect(preview.locator('.tc [data-field=elapsed]')).toHaveText(/^01:42:\d\d$/)

    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves).toHaveLength(1)
    expect(state.saves[0]).toMatchObject({ owner_id: uid, style: 'tape', game: 'PokeRogue', broadcast: 'BREAK', current: 196, total: 200, logo: true, sprite: null })

    await page.getByLabel('화면 비율').selectOption('retro')
    await expect(preview.locator('#stage')).toHaveClass(/retro/)
    await page.getByRole('radio', { name: /고전 MMO/ }).check()
    await expect(preview.locator('#stage')).toHaveClass(/retro/)
    await expect(preview.locator('.exp-text')).toHaveText('196 / 200 (98.00%)')
    for (const [name, id] of [['사이버 RTS', 'rts'], ['도트 해피니스', 'dot']]) {
      await page.getByRole('radio', { name: new RegExp(name) }).check()
      await expect(preview.locator('html')).toHaveAttribute('data-style', id)
      await expect(preview.locator('h1[data-field=game], h1 [data-field=game]').first()).toHaveText('PokeRogue')
      await expect(preview.locator('#stage')).toHaveAttribute('data-state', 'break')
      await expect(preview.locator('.state-screen')).toBeVisible()
      await expect(preview.locator('.state-art[data-art=break]')).toBeVisible()
      await expect(preview.locator('.state-art[data-art=afk]')).toBeHidden()
    }

    // 월하 요괴담 shows its teahouse break scene instead of the pixel art.
    await page.getByRole('radio', { name: /월하 요괴담/ }).check()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'yokai')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('PokeRogue')
    await expect(preview.locator('.pause-card strong')).toHaveText('잠시 쉬어 가는 밤')
    await expect(preview.locator('.state-art[data-art=break]')).toBeHidden()

    // 팬시 유니버스 draws the shop's TV wall here and keeps the state art only as a fallback for a missing scene.
    await page.getByRole('radio', { name: /팬시 유니버스/ }).check()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'fancy')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('PokeRogue')
    await expect(preview.locator('.state-screen')).toBeVisible()
    await expect(preview.locator('.pause-card strong')).toHaveText('잠시 쉬는 중')

    // The top bar badge follows the state and flashes when it changes; AFK swaps the dialogue.
    // Pixel Journal draws a town scene here and keeps the state art only as a fallback for a missing scene.
    await page.getByRole('radio', { name: /Pixel Journal/ }).check()
    await expect(preview.locator('.state-badge')).toHaveText('쉬는 중')
    await page.getByLabel('방송 상태').selectOption('AFK')
    await expect(preview.locator('.state-badge')).toHaveText('자리 비움')
    await expect(preview.locator('.state-badge')).toHaveClass(/flash/)
    await expect(preview.locator('.state-screen')).toBeVisible()
    await expect(preview.locator('.pause-card strong')).toHaveText('자리 비움')
    await page.getByLabel('방송 상태').selectOption('PLAYING')
    await expect(preview.locator('.state-badge')).toHaveText('플레이 중')
    await expect(preview.locator('.state-screen')).toBeHidden()

    // The character sprite is picked from the built-in catalog; none by default.
    const sprites = page.getByRole('group', { name: '캐릭터 애니메이션' })
    await expect(sprites.getByRole('radio', { name: '없음' })).toBeChecked()
    await expect(preview.locator('#sprite')).toBeHidden()
    await sprites.getByRole('radio', { name: /비파 소녀/ }).check()
    await expect(preview.locator('#sprite')).toBeVisible()
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ sprite: 'pipa-girl' })
    await sprites.getByRole('radio', { name: '없음' }).check()
    await expect(preview.locator('#sprite')).toBeHidden()
  })

  test('still loads before the sprite migration and explains the failed save', async ({ page }) => {
    const state = { overlay: { style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '거상', goal: '', run: '1', best: '', logo: true, current: null, total: null, notes: '', updated_at: '2026-12-04T01:00:00+00:00' } as Row, devices: [], saves: [] as Row[], noSpriteColumn: true }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await expect(page.getByLabel('게임명')).toHaveValue('거상')
    await page.getByLabel('게임명').fill('PokeRogue')
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByText('202612120001_rec_obs_sprite.sql')).toBeVisible()
    expect(state.saves).toHaveLength(0)
  })

  test('Launch is enabled only in the browser that linked the computer', async ({ page, context }) => {
    const state = { overlay: null, devices: [{ id: 'device-1', label: '예전 PC', created_at: '2026-12-01T00:00:00Z', last_seen_at: '2026-12-01T01:00:00Z' }] as Row[], saves: [] as Row[] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')

    const launch = page.getByRole('button', { name: 'Launch' })
    await expect(launch).toBeDisabled()
    await expect(page.getByText('연결된 컴퓨터의 브라우저에서만 실행할 수 있습니다.')).toBeVisible()

    await page.getByLabel('이 컴퓨터 연결').fill('거실 방송 PC')
    await page.getByRole('button', { name: '연결 키 발급' }).click()
    const command = page.getByLabel('설치 명령')
    await expect(command).toContainText(`npm run rec-obs:setup -- --key ${key} --url http://127.0.0.1:54329 --publishable sb_publishable_ui_test`)
    await expect(launch).toBeEnabled()
    await expect(page.getByRole('list', { name: '연결된 컴퓨터' }).getByText('이 브라우저', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '설치를 마쳤습니다' }).click()
    await expect(command).toHaveCount(0)

    // Another device (for example a phone) has no marker for this account.
    const phone = await context.browser()!.newPage({ viewport: { width: 400, height: 860 } })
    await mockSupabase(phone, state)
    await phone.goto('/rec-obs')
    await expect(phone.getByRole('list', { name: '연결된 컴퓨터' }).getByText('거실 방송 PC')).toBeVisible()
    await expect(phone.getByRole('button', { name: 'Launch' })).toBeDisabled()
    await phone.close()

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('listitem').filter({ hasText: '거실 방송 PC' }).getByRole('button', { name: '삭제' }).click()
    await expect(page.getByRole('list', { name: '연결된 컴퓨터' }).getByText('거실 방송 PC')).toHaveCount(0)
    await expect(launch).toBeDisabled()
  })
})

test('local preview shows the trial without saving or Launch', async ({ page }) => {
  await page.goto('/rec-obs')
  await expect(page.getByRole('heading', { name: '방송 오버레이' })).toBeVisible()
  await expect(page.getByText('체험 모드입니다.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Launch' })).toBeDisabled()
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled()
  await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('h1[data-field=game]')).toHaveText('REC-OBS 체험')
})
