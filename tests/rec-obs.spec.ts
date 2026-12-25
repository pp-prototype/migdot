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
type State = { overlay: Row | null; devices: Row[]; saves: Row[]; games?: Row[]; gameSaves?: Row[]; noGamesTable?: boolean; noMilestonesColumn?: boolean; noClearColumns?: boolean; allowedStyles?: string[]; noSpriteColumn?: boolean }
async function mockSupabase(page: Page, state: State) {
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
        if (state.noMilestonesColumn && searchParams.get('select')?.split(',').includes('milestones')) {
          return json({ code: '42703', details: null, hint: null, message: 'column rec_obs_overlays.milestones does not exist' }, 400)
        }
        const lacking = state.noClearColumns && ['finale_at', 'live_since', 'live_active'].find(column => searchParams.get('select')?.split(',').includes(column))
        if (lacking) return json({ code: '42703', details: null, hint: null, message: `column rec_obs_overlays.${lacking} does not exist` }, 400)
        if (state.noSpriteColumn && searchParams.get('select')?.split(',').includes('sprite')) {
          return json({ code: '42703', details: null, hint: null, message: 'column rec_obs_overlays.sprite does not exist' }, 400)
        }
        return json(state.overlay ? (single ? state.overlay : [state.overlay]) : (single ? null : []))
      }
      const body = request.postDataJSON()
      expect(searchParams.get('on_conflict')).toBe('owner_id')
      if (state.noMilestonesColumn && 'milestones' in body) {
        return json({ code: 'PGRST204', details: null, hint: null, message: "Could not find the 'milestones' column of 'rec_obs_overlays' in the schema cache" }, 400)
      }
      if (state.noClearColumns && 'finale_at' in body) {
        return json({ code: 'PGRST204', details: null, hint: null, message: "Could not find the 'finale_at' column of 'rec_obs_overlays' in the schema cache" }, 400)
      }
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
    if (pathname.endsWith('/rec_obs_games')) {
      if (state.noGamesTable) return json({ code: 'PGRST205', details: null, hint: null, message: "Could not find the table 'public.rec_obs_games' in the schema cache" }, 404)
      state.games ??= []
      if (state.noClearColumns && (searchParams.get('select')?.includes('cleared_at') || 'cleared_at' in (request.postDataJSON() ?? {}))) {
        return json({ code: '42703', details: null, hint: null, message: 'column rec_obs_games.cleared_at does not exist' }, 400)
      }
      if (method === 'GET') return json([...state.games].sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at))))
      const body = request.postDataJSON() as Row
      const stamped = { ...body, updated_at: new Date().toISOString() }
      state.gameSaves?.push({ method, ...body })
      if (method === 'PATCH') {
        const from = (searchParams.get('game') ?? '').replace(/^eq\./, '')
        const found = state.games.filter(game => game.game === from)
        state.games = state.games.map(game => game.game === from ? { ...game, ...stamped } : game)
        return json(found.map(() => ({ game: body.game })))
      }
      expect(searchParams.get('on_conflict')).toBe('owner_id,game')
      state.games = [...state.games.filter(game => game.game !== body.game), stamped]
      return json(null, 201)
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

const board = (game: string, extra: Row = {}): Row => ({ game, goal: '', run: '1', best: '', current: null, total: null, notes: '', next_note: '', updated_at: '2026-12-01T00:00:00Z', ...extra })
const onAir = (extra: Row = {}): Row => ({ style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '거상', goal: '', run: '1', best: '', logo: true, current: null, total: null, notes: '', updated_at: '2026-12-04T01:00:00+00:00', ...extra })
const save = (page: Page) => page.getByRole('button', { name: '저장', exact: true }).click()
const openSetup = (page: Page, name: RegExp) => page.locator('summary').filter({ hasText: name }).click()

test.describe('REC-OBS with an account', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('the board restores the last game and speaks its memo once, at the top', async ({ page }) => {
    const state: State = {
      overlay: onAir({ game: '천하제일상 거상', goal: '신수 레벨 200', run: '13', best: '기린 전직', current: 196, total: 200, notes: '- 메모' }),
      games: [board('천하제일상 거상', { goal: '신수 레벨 200', run: '13', best: '기린 전직', current: 196, total: 200, notes: '- 메모', next_note: '보스 전 레벨 확인', updated_at: '2026-12-04T01:00:00Z' })],
      devices: [], saves: [], gameSaves: [],
    }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')

    const line = page.getByRole('heading', { level: 1 })
    await expect(line).toContainText('『천하제일상 거상』 마지막 회차 13')
    await expect(line).toContainText('지난 메모: 보스 전 레벨 확인')
    await expect(page.getByRole('button', { name: /천하제일상 거상/ })).toHaveAttribute('aria-pressed', 'true')

    const preview = page.frameLocator('iframe[title="오버레이 미리보기"]')
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'journal')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('천하제일상 거상')

    // Mid-broadcast edits sit at the top: state, run and progress steppers.
    await page.getByRole('button', { name: '회차 1 더하기' }).click()
    await expect(page.getByLabel('회차', { exact: true })).toHaveValue('14')
    await page.getByRole('button', { name: '현재 진행 1 더하기' }).click()
    await expect(page.getByLabel('현재 진행', { exact: true })).toHaveValue('197')
    await page.getByRole('radio', { name: '쉬는 중' }).check()
    await expect(preview.locator('#stage')).toHaveAttribute('data-state', 'break')
    await expect(preview.getByText('잠시 쉬는 중')).toBeVisible()
    await page.getByLabel(/다음 방송 메모/).fill('기린 2차 전직 퀘스트')
    await expect(page.getByRole('status').filter({ hasText: '저장하지 않은 변경' })).toBeVisible()

    await save(page)
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ owner_id: uid, game: '천하제일상 거상', run: '14', current: 197, broadcast: 'BREAK', sprite: null })
    expect(state.saves.at(-1)).not.toHaveProperty('nextNote')
    expect(state.gameSaves!.at(-1)).toMatchObject({ method: 'POST', owner_id: uid, game: '천하제일상 거상', run: '14', current: 197, next_note: '기린 2차 전직 퀘스트' })
    // The memo never reaches the overlay row, and the Launch line now reads what was just saved.
    await expect(line).toContainText('마지막 회차 14')
    await expect(line).toContainText('지난 메모: 기린 2차 전직 퀘스트')
  })

  test('a written milestone goes on air at once, pops in the preview and can be taken off', async ({ page }) => {
    const state: State = { overlay: onAir({ game: '별의 탑', run: '12' }), games: [board('별의 탑', { run: '12' })], devices: [], saves: [], gameSaves: [] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    const preview = page.frameLocator('iframe[title="오버레이 미리보기"]')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('별의 탑')

    const input = page.getByLabel(/마일스톤 붙이기/)
    await input.fill('50층 수문장 격파')
    await input.press('Enter')
    await expect(input).toHaveValue('')
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)!.milestones).toEqual([expect.objectContaining({ text: '50층 수문장 격파', at: expect.any(String), id: expect.any(String) })])
    expect(state.gameSaves!.at(-1)!.milestones).toEqual(state.saves.at(-1)!.milestones)
    await expect(preview.locator('#questPopText')).toHaveText('50층 수문장 격파')
    await expect(preview.locator('#questLog')).toBeVisible()
    await expect(page.getByRole('list', { name: '붙인 마일스톤' }).getByRole('listitem')).toHaveCount(1)

    await page.getByRole('button', { name: "'50층 수문장 격파' 떼기" }).click()
    await expect(page.getByRole('list', { name: '붙인 마일스톤' })).toHaveCount(0)
    await expect.poll(() => state.saves.at(-1)!.milestones).toEqual([])
    await expect(preview.locator('#questLog')).toBeHidden()
  })

  test('switching games restores that game and puts it on air; a new game starts blank', async ({ page }) => {
    const state: State = {
      overlay: onAir({ game: '별의 탑', run: '12', current: 47, total: 100, best: '47층' }),
      games: [
        board('별의 탑', { run: '12', current: 47, total: 100, best: '47층', next_note: '포션 채우기', updated_at: '2026-12-04T00:00:00Z' }),
        board('마을 농장', { goal: '첫 겨울', run: '3', current: 21, total: 28, best: '호박 금상', next_note: '사과나무 심기', updated_at: '2026-12-02T00:00:00Z' }),
      ],
      devices: [], saves: [], gameSaves: [],
    }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    const games = page.getByRole('navigation', { name: '게임' })
    await expect(games.getByRole('button')).toHaveText([/별의 탑/, /마을 농장/, '+ 새 게임'])

    // Unsaved edits are asked about before switching.
    await page.getByLabel('회차', { exact: true }).fill('13')
    page.once('dialog', dialog => dialog.dismiss())
    await games.getByRole('button', { name: /마을 농장/ }).click()
    await expect(page.getByLabel('회차', { exact: true })).toHaveValue('13')
    page.once('dialog', dialog => dialog.accept())
    await games.getByRole('button', { name: /마을 농장/ }).click()

    await expect(page.getByLabel('회차', { exact: true })).toHaveValue('3')
    await expect(page.getByLabel('최고 기록')).toHaveValue('호박 금상')
    await expect(page.getByLabel(/다음 방송 메모/)).toHaveValue('사과나무 심기')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('지난 메모: 사과나무 심기')
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ game: '마을 농장', goal: '첫 겨울', run: '3', current: 21, total: 28, best: '호박 금상', broadcast: 'PLAYING' })
    await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('h1[data-field=game]')).toHaveText('마을 농장')

    await games.getByRole('button', { name: '+ 새 게임' }).click()
    await page.getByLabel('새 게임 이름').fill('별의 탑')
    await expect(page.getByText('이미 있는 게임입니다.')).toBeVisible()
    await page.getByLabel('새 게임 이름').fill('PokeRogue')
    await page.getByRole('button', { name: '시작' }).click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ game: 'PokeRogue', run: '1', best: '', current: null, total: null })
    await expect(games.getByRole('button')).toHaveText([/PokeRogue/, /마을 농장/, /별의 탑/, '+ 새 게임'])
    await expect(page.getByRole('heading', { level: 1 })).toContainText('남긴 메모 없음')

    // Renaming moves the board instead of leaving a copy behind.
    await page.locator('summary').filter({ hasText: '게임명과 목표' }).click()
    await page.getByLabel('게임명').fill('PokeRogue Endless')
    await save(page)
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.gameSaves!.at(-1)).toMatchObject({ method: 'PATCH', game: 'PokeRogue Endless' })
    expect(state.games!.map(game => game.game).sort()).toEqual(['PokeRogue Endless', '마을 농장', '별의 탑'])
  })

  test('saves the overlay and explains the missing games migration', async ({ page }) => {
    const state: State = { overlay: onAir(), devices: [], saves: [], noGamesTable: true, noMilestonesColumn: true }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await expect(page.getByRole('alert')).toContainText('202612240001_rec_obs_games.sql')
    await expect(page.getByRole('alert')).toContainText('202612240002_rec_obs_milestones.sql')
    await page.getByLabel('회차', { exact: true }).fill('2')
    await save(page)
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ game: '거상', run: '2' })
    expect(state.saves.at(-1)).not.toHaveProperty('milestones')
  })

  test('offers Journal, Fancy and Yokai, and explains a save rejected by an old style check', async ({ page }) => {
    const state: State = { overlay: onAir(), devices: [], saves: [], games: [], allowedStyles: ['journal', 'tape', 'mmo', 'lab'] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await openSetup(page, /방송 꾸미기/)
    const styles = page.getByRole('group', { name: '오버레이 스타일' })
    await expect(styles.getByRole('radio')).toHaveCount(3)
    await expect(styles.getByRole('radio', { name: /Tape REC/ })).toHaveCount(0)
    await styles.getByRole('radio', { name: /월하 요괴담/ }).check()
    await save(page)
    await expect(page.getByText('202612140001_rec_obs_yokai_styles.sql')).toBeVisible()
    expect(state.saves).toHaveLength(0)
  })

  test('a style no longer offered stays selectable while it is on air', async ({ page }) => {
    const state: State = { overlay: onAir({ style: 'tape' }), devices: [], saves: [], games: [] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await openSetup(page, /방송 꾸미기/)
    await expect(page.getByRole('radio', { name: /Tape REC/ })).toBeChecked()
    await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('html')).toHaveAttribute('data-style', 'tape')
  })

  test('styles, ratio and character are set in the folded setup and keep the values', async ({ page }) => {
    const state: State = { overlay: onAir({ game: 'PokeRogue', broadcast: 'BREAK', current: 196, total: 200 }), devices: [], saves: [], games: [] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    const preview = page.frameLocator('iframe[title="오버레이 미리보기"]')
    await expect(page.getByRole('radio', { name: /Pixel Journal/ })).toBeHidden()
    await openSetup(page, /방송 꾸미기/)

    await page.getByRole('radio', { name: /월하 요괴담/ }).check()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'yokai')
    await expect(preview.locator('h1[data-field=game]')).toHaveText('PokeRogue')
    await expect(preview.locator('.pause-card strong')).toHaveText('잠시 쉬어 가는 밤')

    await page.getByRole('radio', { name: /팬시 유니버스/ }).check()
    await expect(preview.locator('html')).toHaveAttribute('data-style', 'fancy')
    await expect(preview.locator('.state-screen')).toBeVisible()
    await expect(preview.locator('.pause-card strong')).toHaveText('잠시 쉬는 중')

    await page.getByRole('button', { name: /4:3/ }).click()
    await expect(preview.locator('#stage')).toHaveClass(/retro/)

    // The top bar badge follows the state and flashes when it changes; AFK swaps the dialogue.
    await page.getByRole('radio', { name: /Pixel Journal/ }).check()
    await expect(preview.locator('.state-badge')).toHaveText('쉬는 중')
    await page.getByRole('radio', { name: '자리 비움' }).check()
    await expect(preview.locator('.state-badge')).toHaveText('자리 비움')
    await expect(preview.locator('.state-badge')).toHaveClass(/flash/)
    await expect(preview.locator('.pause-card strong')).toHaveText('자리 비움')
    await page.getByRole('radio', { name: '플레이 중' }).check()
    await expect(preview.locator('.state-screen')).toBeHidden()

    const sprites = page.getByRole('group', { name: '캐릭터 애니메이션' })
    await expect(sprites.getByRole('radio', { name: '없음' })).toBeChecked()
    await sprites.getByRole('radio', { name: /비파 소녀/ }).check()
    await expect(preview.locator('.sprite-side')).toBeVisible()
    await save(page)
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    expect(state.saves.at(-1)).toMatchObject({ style: 'journal', mode: 'retro', broadcast: 'PLAYING', sprite: 'pipa-girl' })
  })

  test('the ratio is one press under the preview: saved at once, without the edits still being typed', async ({ page }) => {
    const state: State = { overlay: onAir({ game: 'PokeRogue' }), devices: [], saves: [], games: [] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    const group = page.getByRole('group', { name: '게임 화면 비율' })
    await expect(group.getByRole('button', { name: /16:9/ })).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('회차', { exact: true }).fill('99')
    await group.getByRole('button', { name: /4:3/ }).click()
    await expect.poll(() => state.saves.at(-1)).toMatchObject({ mode: 'retro', game: 'PokeRogue' })
    expect(state.saves.at(-1)!.run).not.toBe('99')
    await expect(group.getByRole('button', { name: /4:3/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('#stage')).toHaveClass(/retro/)
    await expect(page.getByLabel('회차', { exact: true })).toHaveValue('99')
    await expect(page.getByRole('button', { name: '저장', exact: true })).toBeEnabled()
  })

  test('still loads before the sprite migration and explains the failed save', async ({ page }) => {
    const state: State = { overlay: onAir(), devices: [], saves: [], games: [], noSpriteColumn: true }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await expect(page.getByLabel('회차', { exact: true })).toHaveValue('1')
    await page.getByLabel('회차', { exact: true }).fill('2')
    await save(page)
    await expect(page.getByText('202612120001_rec_obs_sprite.sql')).toBeVisible()
    expect(state.saves).toHaveLength(0)
  })

  test('reaching the final goal suggests the mark; marking it plays the finale and keeps a collection board', async ({ page }) => {
    const state: State = {
      overlay: onAir({ game: '별의 탑', goal: '100층 정상', run: '12', current: 99, total: 100, milestones: [{ id: 'm1', text: '50층 수문장', at: '2026-12-10T12:00:00Z' }] }),
      games: [board('별의 탑', { goal: '100층 정상', run: '12', current: 99, total: 100, milestones: [{ id: 'm1', text: '50층 수문장', at: '2026-12-10T12:00:00Z' }] })],
      devices: [], saves: [], gameSaves: [],
    }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    // Below the final number the mark stays quiet.
    await expect(page.getByRole('button', { name: '목표를 이뤘다면 달성 찍기' })).toBeVisible()
    await page.getByRole('button', { name: '현재 진행 1 더하기' }).click()
    await expect(page.getByText('최종 목표에 닿았습니다.')).toBeVisible()
    await page.getByRole('button', { name: '목표 달성 찍기' }).click()

    const collection = page.getByRole('region', { name: '『별의 탑』 모음판' })
    await expect(collection).toBeVisible()
    await expect(collection.getByRole('list', { name: '모은 마일스톤' }).getByRole('listitem')).toHaveText([/50층 수문장/, /목표 달성 · 100층 정상/])
    await expect(collection).toContainText('2개')
    const sent = state.saves.at(-1)!
    expect(sent.current).toBe(100)
    expect(typeof sent.finale_at).toBe('string')
    expect(state.gameSaves!.at(-1)!.cleared_at).toBe(sent.finale_at)
    await expect(page.getByRole('button', { name: /별의 탑/ })).toContainText('클리어')

    // The preview plays the same finale viewers see.
    const preview = page.frameLocator('iframe[title="오버레이 미리보기"]')
    await expect(preview.locator('#stage')).toHaveClass(/finale-on/)
    await expect(preview.locator('#finale [data-finale=game]')).toHaveText('별의 탑')
    await expect(preview.locator('#finale .finale-list li')).toHaveCount(2)

    const before = sent.finale_at
    await collection.getByRole('button', { name: '피날레 다시 띄우기' }).click()
    await expect.poll(() => state.saves.at(-1)!.finale_at).not.toBe(before)
    await collection.getByRole('button', { name: '이 게임 다시 열기' }).click()
    await expect(collection).toHaveCount(0)
    await expect.poll(() => state.gameSaves!.at(-1)!.cleared_at).toBeNull()
  })

  test('chapters list the milestones stuck since OBS went live, from every game in the broadcast', async ({ page }) => {
    const since = new Date(Date.now() - 50 * 60_000)
    const at = (minutes: number) => new Date(since.getTime() + minutes * 60_000).toISOString()
    const state: State = {
      overlay: onAir({ game: '별의 탑', live_since: since.toISOString(), live_active: true, milestones: [{ id: 'old', text: '어제 일', at: '2026-12-01T00:00:00Z' }, { id: 'b', text: '30층 돌파', at: at(30) }] }),
      games: [
        board('별의 탑', { milestones: [{ id: 'old', text: '어제 일', at: '2026-12-01T00:00:00Z' }, { id: 'b', text: '30층 돌파', at: at(30) }] }),
        board('마을 농장', { milestones: [{ id: 'a', text: '첫 수확', at: at(12) }] }),
      ],
      devices: [], saves: [], gameSaves: [],
    }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await openSetup(page, /유튜브 챕터/)
    await expect(page.getByRole('textbox', { name: '유튜브 챕터' })).toHaveValue('00:00 방송 시작\n12:00 마을 농장 · 첫 수확\n30:00 별의 탑 · 30층 돌파')
    await expect(page.locator('summary').filter({ hasText: /유튜브 챕터/ })).toContainText('방송 중 · 3개')
  })

  test('before the clear migration the board still saves and names the file', async ({ page }) => {
    const state: State = { overlay: onAir({ current: 5, total: 5 }), games: [board('거상', { current: 5, total: 5 })], devices: [], saves: [], gameSaves: [], noClearColumns: true }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')
    await expect(page.getByRole('alert')).toContainText('202612240003_rec_obs_clear_and_live.sql')
    await page.getByRole('button', { name: '목표 달성 찍기' }).click()
    await expect.poll(() => state.saves.length).toBe(1)
    expect('finale_at' in state.saves[0]).toBe(false)
    await expect(page.getByRole('status').filter({ hasText: '저장했습니다' })).toBeVisible()
  })

  test('Launch is enabled only in the browser that linked the computer', async ({ page, context }) => {
    const state: State = { overlay: null, games: [], devices: [{ id: 'device-1', label: '예전 PC', created_at: '2026-12-01T00:00:00Z', last_seen_at: '2026-12-01T01:00:00Z' }] as Row[], saves: [] as Row[] }
    await mockSupabase(page, state)
    await page.goto('/rec-obs')

    const launch = page.getByRole('button', { name: 'Launch' })
    await expect(launch).toBeDisabled()
    await expect(page.getByText('방송 컴퓨터로 연결한 브라우저에서만 실행합니다.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('첫 기록판입니다.')

    await openSetup(page, /방송 컴퓨터/)
    await page.getByLabel('이 컴퓨터 연결').fill('거실 방송 PC')
    await page.getByRole('button', { name: '연결 키 발급' }).click()
    const command = page.getByLabel('설치 명령')
    await expect(command).toContainText(`npm run rec-obs:setup -- --key ${key} --url http://127.0.0.1:54329 --publishable sb_publishable_ui_test`)
    await expect(launch).toBeEnabled()
    await expect(page.getByText('거실 방송 PC', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('list', { name: '연결된 컴퓨터' }).getByText('이 브라우저', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '설치를 마쳤습니다' }).click()
    await expect(command).toHaveCount(0)

    // Another device (for example a phone) has no marker for this account.
    const phone = await context.browser()!.newPage({ viewport: { width: 400, height: 860 } })
    await mockSupabase(phone, state)
    await phone.goto('/rec-obs')
    await expect(phone.getByRole('button', { name: 'Launch' })).toBeDisabled()
    await openSetup(phone, /방송 컴퓨터/)
    await expect(phone.getByRole('list', { name: '연결된 컴퓨터' }).getByText('거실 방송 PC')).toBeVisible()
    await phone.close()

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('listitem').filter({ hasText: '거실 방송 PC' }).getByRole('button', { name: '삭제' }).click()
    await expect(page.getByRole('list', { name: '연결된 컴퓨터' }).getByText('거실 방송 PC')).toHaveCount(0)
    await expect(launch).toBeDisabled()
  })
})

test('the trial shows a cleared game as its collection board', async ({ page }) => {
  await page.goto('http://127.0.0.1:5177/rec-obs')
  await page.getByRole('button', { name: /마을 농장 이야기/ }).click()
  const collection = page.getByRole('region', { name: '『마을 농장 이야기』 모음판' })
  await expect(collection.getByRole('listitem')).toHaveCount(5)
  await expect(collection).toContainText('19일')
})

test('local preview shows the trial board without saving or Launch', async ({ page }) => {
  await page.goto('/rec-obs')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('『별의 탑』 마지막 회차 12')
  await expect(page.getByText('체험 모드입니다.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Launch' })).toBeDisabled()
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled()
  await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('h1[data-field=game]')).toHaveText('별의 탑')
  // Switching works in the trial too, without saving.
  await page.getByRole('button', { name: /마을 농장 이야기/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('지난 메모: 봄이 오면 2회차로 다시')
  await expect(page.frameLocator('iframe[title="오버레이 미리보기"]').locator('h1[data-field=game]')).toHaveText('마을 농장 이야기')
})
