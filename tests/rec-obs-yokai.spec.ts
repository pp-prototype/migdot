import { expect, test, type Page } from '@playwright/test'
import { PRESETS } from '../local/rec-obs/studio/layout.mjs'

// 월하 요괴담: a moonlit yokai-hunt UI. The panels are CSS and complete on their own; character pictures come later
// from assets/manifest.json and are optional. Nothing may cover the game or the chat source while playing.
const page1080 = { width: 1920, height: 1080 }
const overlay = (mode = 'wide') => `/_rec-obs/styles/yokai/overlay.html?embed&chat&mode=${mode}`

async function show(page: Page, data: Record<string, unknown>) {
  await page.evaluate(d => window.postMessage({ type: 'rec-obs:data', data: d }, location.origin), data)
}
const flames = (page: Page) => page.locator('#flames i')
const lit = (page: Page) => page.locator('#flames i.on')
const overlaps = (a: { x: number; y: number; width: number; height: number }, [x, y, w, h]: number[]) =>
  a.x < x + w && a.x + a.width > x && a.y < y + h && a.y + a.height > y

test.use({ viewport: page1080 })

test('draws every panel with CSS and its web fonts, without any picture', async ({ page }) => {
  await page.route('**/_rec-obs/styles/yokai/assets/*.png', route => route.fulfill({ status: 404, body: 'missing' }))
  await page.goto(overlay())
  await show(page, { game: '천하제일상 거상', goal: '신수 레벨 200', run: '12', best: '기린 전직', current: 7, total: 10, notes: '- 메모' })
  await expect(page.locator('h1[data-field=game]')).toHaveText('천하제일상 거상')
  await expect(page.locator('#goal')).toHaveText('신수 레벨 200')
  await expect(page.locator('#run')).toHaveText('12')
  await expect(page.locator('#best')).toHaveText('기린 전직')
  await expect(page.locator('#notes')).toHaveText('- 메모')
  const fonts = await page.evaluate(() => document.fonts.ready.then(() =>
    ['800 40px "Nanum Myeongjo"', '800 40px "Shippori Mincho B1"', '700 22px "Gowun Batang"'].map(font => document.fonts.check(font))))
  expect(fonts).toEqual([true, true, true])
  for (const chara of ['#charaHead', '#charaFoot', '#charaPeek']) await expect(page.locator(chara)).toBeHidden()
  expect(await page.locator('#stage').getAttribute('class')).not.toContain('asset-')
  await expect(page.locator('#scene .moon')).toBeVisible()
  await expect(page.locator('#chatTag')).toHaveText('LIVE CHAT')
  await expect(page.locator('.state-badge')).toHaveText('ON AIR')
  await expect(page.locator('.mode b')).toHaveText('PLAY')
})

test('lights one soul flame per step, and twenty flames by percent past twenty steps', async ({ page }) => {
  await page.route('**/_rec-obs/styles/yokai/assets/plate-*.png', route => route.fulfill({ status: 404, body: 'missing' }))
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', current: 7, total: 10 })
  await expect(flames(page)).toHaveCount(10)
  await expect(lit(page)).toHaveCount(7)
  await expect(page.locator('.count')).toHaveText('7 / 10')

  await show(page, { game: 'PokeRogue', current: 98, total: 200 })
  await expect(flames(page)).toHaveCount(20)
  await expect(lit(page), '49% of 20 flames').toHaveCount(10)

  await show(page, { game: 'PokeRogue', current: 12, total: 10 })
  await expect(lit(page), 'never more flames than exist').toHaveCount(10)

  await show(page, { game: 'PokeRogue', current: 3, total: 0 })
  await expect(page.locator('#progress')).toBeHidden()
  await expect(flames(page)).toHaveCount(0)
})

test('keeps one row of ten flames on the 16:9 plate, by percent past ten steps', async ({ page }) => {
  await page.goto(overlay())
  await expect(page.locator('#stage')).toHaveClass(/\basset-plate-side\b/)
  await show(page, { game: 'PokeRogue', current: 9, total: 30 })
  await expect(flames(page)).toHaveCount(10)
  await expect(lit(page), '30% of 10 flames').toHaveCount(3)
  await show(page, { game: 'PokeRogue', current: 7, total: 10 })
  await expect(lit(page)).toHaveCount(7)
})

test('fits long text in both modes and falls back on empty fields', async ({ page }) => {
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', run: '1', total: 0, notes: '' })
  await expect(page.locator('#goal')).toHaveText('목표 미정')
  await expect(page.locator('#best')).toHaveText('기록 없음')
  await expect(page.locator('#noteBlock')).toBeHidden()

  for (const mode of ['wide', 'retro']) {
    await page.goto(overlay(mode))
    await show(page, { game: '가'.repeat(40), goal: '나'.repeat(65), run: '123456789012', best: '다'.repeat(60), current: 200, total: 200, notes: '라'.repeat(100) })
    // 16:9 has the painted plate: the best record is clamped to two lines there instead of shrinking further.
    for (const selector of mode === 'wide' ? ['h1[data-field=game]', '#run'] : ['h1[data-field=game]', '#run', '#best']) {
      const fits = await page.locator(selector).evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
      expect(fits, `${selector} fits its box (${mode})`).toBe(true)
    }
    const log = page.locator('#log')
    if (mode === 'wide') expect(await log.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'nothing spills out of the painted record panel').toBe(true)
    const side = (await page.locator('#side').boundingBox())!
    const box = (await log.boundingBox())!
    expect(box.y + box.height, `record box stays in the column (${mode})`).toBeLessThanOrEqual(side.y + side.height + 1)
  }
})

// A clear is a sword stroke: CLEAR +1 on the game's top strip, an ink trail on the top bar and the real new count as a
// damage number in the portrait window, "필살" at the goal. Only the 72px strip may touch the game area.
for (const mode of ['wide', 'retro'] as const) {
  test(`pops the real count as a damage number and keeps the trail on the bar (${mode})`, async ({ page }) => {
    await page.clock.install()
    await page.goto(overlay(mode))
    const hit = page.locator('#hit'), clear = page.locator('.clear')
    await show(page, { game: 'PokeRogue', current: 6, total: 10 })
    await expect(page.locator('.count')).toHaveText('6 / 10')
    await expect(hit).toBeHidden()
    await expect(clear, 'the first data is not a clear').toBeHidden()

    await show(page, { game: 'PokeRogue', current: 7, total: 10 })
    await expect(clear).toBeVisible()
    await expect(hit).toBeVisible()
    await expect(page.locator('#hitNum')).toHaveText('7')
    await expect(page.locator('#hitLabel')).toHaveText('베기')
    await expect(page.locator('#flames i').nth(6)).toHaveClass(/\bnew\b/)
    const fx = (await page.locator('#fxHead').boundingBox())!
    for (const keep of [PRESETS[mode].game, PRESETS[mode].chat]) expect(overlaps(fx, keep), `trail stays off [${keep}]`).toBe(false)
    expect((await clear.boundingBox())!.height).toBeLessThanOrEqual(72)
    await page.clock.runFor(4100)
    await expect(hit).toBeHidden()
    await expect(clear).toBeHidden()
    await expect(page.locator('#flames i.new')).toHaveCount(0)

    await show(page, { game: 'PokeRogue', current: 10, total: 10 })
    await expect(page.locator('#hitNum')).toHaveText('10')
    await expect(page.locator('#hitLabel')).toHaveText('필살')
    await expect(hit).toHaveClass(/\bcrit\b/)

    await show(page, { game: 'PokeRogue', current: 8, total: 10 })
    await page.clock.runFor(4100)
    await expect(clear, 'going down is not a clear').toBeHidden()
  })
}

// The characters from assets/manifest.json stay off the game and the chat source, and so does the LIVE CHAT tag that
// moves onto the chat panel's top edge beside the shrine maiden. The portrait replaces the CSS night.
for (const mode of ['wide', 'retro'] as const) {
  test(`keeps characters and the chat tag off the game and the chat source (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', current: 3, total: 10 })
    for (const id of ['chara-head', 'chara-foot', 'chara-peek', 'scene-portrait']) await expect(page.locator('#stage')).toHaveClass(new RegExp(`\\basset-${id}\\b`))
    await expect(page.locator('#scene .moon')).toBeHidden()
    for (const selector of ['#charaHead', '#charaFoot', '#charaPeek', '#chatTag']) {
      await expect(page.locator(selector)).toBeVisible()
      const box = (await page.locator(selector).boundingBox())!
      for (const keep of [PRESETS[mode].game, PRESETS[mode].chat]) expect(overlaps(box, keep), `${selector} stays off [${keep}]`).toBe(false)
    }
  })
}

// The background plate (16:9 only) sits in four pieces around the game; only the chat window piece holds the chat source.
for (const mode of ['wide', 'retro'] as const) {
  test(`lays the painted plate around the game in 16:9 only (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', current: 3, total: 10 })
    for (const id of ['plate-head', 'plate-side', 'plate-chat', 'plate-foot']) await expect(page.locator('#stage')).toHaveClass(new RegExp(`\\basset-${id}\\b`))
    const plates = ['#plateHead', '#plateSide', '#plateChat', '#plateFoot']
    if (mode === 'retro') {
      for (const plate of plates) await expect(page.locator(plate)).toBeHidden()
      await expect(page.locator('#log')).not.toHaveCSS('background-image', 'none')
      return
    }
    for (const plate of plates) {
      await expect(page.locator(plate)).toBeVisible()
      const box = (await page.locator(plate).boundingBox())!
      expect(overlaps(box, PRESETS.wide.game), `${plate} stays off the game`).toBe(false)
      if (plate !== '#plateChat') expect(overlaps(box, PRESETS.wide.chat), `${plate} stays off the chat source`).toBe(false)
    }
    await expect(page.locator('#log')).toHaveCSS('background-image', 'none')
  })
}

test('shows only the pictures that load and keeps the rest on CSS', async ({ page }) => {
  await page.route('**/_rec-obs/styles/yokai/assets/*.png', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    if (name === 'chara-head.png') return route.continue()
    if (name === 'scene-portrait.png') return route.fulfill({ contentType: 'image/png', body: 'not a png' })
    return route.fulfill({ status: 404, body: 'missing' })
  })
  await page.goto(overlay())
  await expect(page.locator('#stage')).toHaveClass(/\basset-chara-head\b/)
  await expect(page.locator('#charaHead')).toBeVisible()
  for (const chara of ['#charaFoot', '#charaPeek']) await expect(page.locator(chara)).toBeHidden()
  await expect(page.locator('#scene .moon'), 'a broken portrait leaves the CSS night').toBeVisible()
})

test('shows the moonlit break and away screens with their labels', async ({ page }) => {
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
  await expect(page.locator('.state-screen')).toBeVisible()
  await expect(page.locator('#stage')).toHaveClass(/\basset-break-scene\b/)
  await expect(page.locator('.state-screen')).toHaveCSS('background-image', /break-scene/)
  await expect(page.locator('.pause-card strong')).toHaveText('잠시 쉬어 가는 밤')
  await expect(page.locator('.state-art[data-art=break]'), 'the break scene replaces the pixel art').toBeHidden()
  await expect(page.locator('.state-badge')).toHaveText('BREAK')
  await show(page, { game: 'PokeRogue', broadcast: 'AFK' })
  await expect(page.locator('.pause-card strong')).toHaveText('자리를 비웠습니다')
  await expect(page.locator('.mode b')).toHaveText('AWAY')
  await expect(page.locator('.state-badge')).toHaveText('AWAY')
})
