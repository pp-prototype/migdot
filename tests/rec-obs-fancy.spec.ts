import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { PRESETS } from '../local/rec-obs/studio/layout.mjs'

// 팬시 유니버스: an urban action game UI in a video rental shop with character stickers on the edges.
// Pictures are optional and come from assets/manifest.json; a missing or broken file must leave the CSS drawing
// (or hide a sticker), never break the overlay. Stickers must never cover the game or the chat source.
const page1080 = { width: 1920, height: 1080 }
const overlay = (mode = 'wide') => `/_rec-obs/styles/fancy/overlay.html?embed&chat&mode=${mode}`
const assets = '**/_rec-obs/styles/fancy/assets/'

async function show(page: Page, data: Record<string, unknown>) {
  await page.evaluate(d => window.postMessage({ type: 'rec-obs:data', data: d }, location.origin), data)
}
const cells = (page: Page) => page.locator('#cells i')
const lit = (page: Page) => page.locator('#cells i.on')

test.use({ viewport: page1080 })

test('draws with CSS when no art exists yet, with its web fonts', async ({ page }) => {
  await page.route(`${assets}*.png`, route => route.fulfill({ status: 404, body: 'missing' }))
  await page.goto(overlay())
  await show(page, { game: '천하제일상 거상', goal: '신수 레벨 200', run: '12', best: '기린 전직', current: 7, total: 10, notes: '- 메모' })
  await expect(page.locator('h1[data-field=game]')).toHaveText('천하제일상 거상')
  await expect(page.locator('#goal')).toHaveText('신수 레벨 200')
  const fonts = await page.evaluate(() => document.fonts.ready.then(() =>
    ['900 30px Paperlogy', 'italic 800 32px "Barlow Condensed"', 'italic 700 30px "DSEG7 Classic"'].map(font => document.fonts.check(font))))
  expect(fonts).toEqual([true, true, true])
  expect(await page.locator('#stage').getAttribute('class')).not.toContain('asset-')
  for (const sticker of ['#stickerHead', '#stickerFoot', '#stickerPeek']) await expect(page.locator(sticker)).toBeHidden()
  await expect(page.locator('#scene')).not.toHaveCSS('background-image', /scene-shop/)
  await expect(page.locator('#notes')).toHaveText('- 메모')
  await expect(page.locator('.state-badge')).toHaveText('ON AIR')
  await expect(page.locator('.mode b')).toHaveText('PLAY')
})

test('uses each art file that loads and skips the broken ones', async ({ page }) => {
  const png = await readFile('public/_rec-obs/styles/fancy/assets/sticker-blade.png')
  await page.route(`${assets}*.png`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    if (name === 'sticker-blade.png') return route.fulfill({ contentType: 'image/png', body: png })
    if (name === 'scene-shop.png') return route.fulfill({ contentType: 'image/png', body: 'not a png' })
    return route.fulfill({ status: 404, body: 'missing' })
  })
  await page.goto(overlay())
  await expect(page.locator('#stage')).toHaveClass(/\basset-sticker-blade\b/)
  await expect(page.locator('#stickerHead')).toBeVisible()
  expect(await page.locator('#stage').getAttribute('class')).not.toContain('asset-scene-shop')
  await expect(page.locator('#scene')).not.toHaveCSS('background-image', /scene-shop/)
  await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
  await expect(page.locator('.state-badge')).toHaveText('BREAK')
  await expect(page.locator('.mode b')).toHaveText('PAUSE')
  await expect(page.locator('.pause-card strong')).toHaveText('잠시 쉬는 중')
  await expect(page.locator('.state-art[data-art=break]'), 'pixel art stands in for the missing scene').toBeVisible()
})

test('lights one TV cell per step, and twenty cells by percent past twenty steps', async ({ page }) => {
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', current: 7, total: 10 })
  await expect(cells(page)).toHaveCount(10)
  await expect(lit(page)).toHaveCount(7)
  await expect(page.locator('.count')).toHaveText('7 / 10')

  await show(page, { game: 'PokeRogue', current: 0, total: 20 })
  await expect(cells(page)).toHaveCount(20)
  await expect(lit(page)).toHaveCount(0)

  await show(page, { game: 'PokeRogue', current: 98, total: 200 })
  await expect(cells(page)).toHaveCount(20)
  await expect(lit(page), '49% of 20 cells').toHaveCount(10)
  await expect(page.locator('.count')).toHaveText('98 / 200')

  await show(page, { game: 'PokeRogue', current: 12, total: 10 })
  await expect(lit(page), 'never more cells than exist').toHaveCount(10)

  await show(page, { game: 'PokeRogue', current: 3, total: 0 })
  await expect(page.locator('#progress')).toBeHidden()
  await expect(cells(page)).toHaveCount(0)
})

test('fits long text and falls back on empty fields', async ({ page }) => {
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', run: '1', total: 0, notes: '' })
  await expect(page.locator('#goal')).toHaveText('목표 미정')
  await expect(page.locator('#best')).toHaveText('기록 없음')
  await expect(page.locator('#noteBlock')).toBeHidden()

  for (const mode of ['wide', 'retro']) {
    await page.goto(overlay(mode))
    await show(page, { game: '가'.repeat(40), goal: '나'.repeat(40), run: '123456789012', best: '다'.repeat(60), current: 200, total: 200, notes: '라'.repeat(200) })
    for (const selector of ['h1[data-field=game]', '#run', '#best']) {
      const fits = await page.locator(selector).evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
      expect(fits, `${selector} fits its box (${mode})`).toBe(true)
    }
    // The VHS case may squeeze the diorama, but never past the side column.
    const side = (await page.locator('#side').boundingBox())!
    const log = (await page.locator('#log').boundingBox())!
    expect(log.y + log.height, `case stays in the column (${mode})`).toBeLessThanOrEqual(side.y + side.height + 1)
  }
})

test('shows CLEAR +1 for a few seconds only when the progress count goes up', async ({ page }) => {
  await page.clock.install()
  await page.goto(overlay())
  const clear = page.locator('.clear')
  await show(page, { game: 'PokeRogue', current: 3, total: 10 })
  await expect(page.locator('.count')).toHaveText('3 / 10')
  await expect(clear, 'the first data is not a clear').toBeHidden()

  await show(page, { game: 'PokeRogue', current: 4, total: 10 })
  await expect(clear).toBeVisible()
  await expect(page.locator('#cells i.new')).toHaveCount(1)
  await expect(page.locator('#cells i').nth(3)).toHaveClass(/\bnew\b/)
  await page.clock.runFor(4100)
  await expect(clear).toBeHidden()
  await expect(page.locator('#cells i.new')).toHaveCount(0)

  await show(page, { game: 'PokeRogue', current: 2, total: 10 })
  await expect(page.locator('.count')).toHaveText('2 / 10')
  await expect(clear, 'going down is not a clear').toBeHidden()
})

// A clear is a finishing hit: slashes and tracers on the bars and a damage number (the new count) in the diorama.
// The number turns CRITICAL at the goal. None of it is a made-up value, and none of it covers the game or the chat.
for (const mode of ['wide', 'retro'] as const) {
  test(`pops the real count as a damage number and keeps the effects on the bars (${mode})`, async ({ page }) => {
    await page.clock.install()
    await page.goto(overlay(mode))
    const hit = page.locator('#hit')
    await show(page, { game: 'PokeRogue', current: 6, total: 10 })
    await expect(page.locator('.count')).toHaveText('6 / 10')
    await expect(hit).toBeHidden()
    for (const fx of ['#fxHead', '#fxFoot']) await expect(page.locator(fx)).toBeHidden()

    await show(page, { game: 'PokeRogue', current: 7, total: 10 })
    await expect(hit).toBeVisible()
    await expect(page.locator('#hitNum')).toHaveText('7')
    await expect(page.locator('#hitLabel')).toHaveText('HIT')
    await expect(hit).not.toHaveClass(/\bcrit\b/)
    const [gx, gy, gw, gh] = PRESETS[mode].game
    const keep = [PRESETS[mode].chat]
    for (const fx of ['#fxHead', '#fxFoot']) {
      await expect(page.locator(fx)).toBeVisible()
      const box = (await page.locator(fx).boundingBox())!
      keep.push([gx, gy, gw, gh])
      for (const [x, y, w, h] of keep) {
        const overlaps = box.x < x + w && box.x + box.width > x && box.y < y + h && box.y + box.height > y
        expect(overlaps, `${fx} stays off [${x}, ${y}, ${w}, ${h}]`).toBe(false)
      }
    }
    await page.clock.runFor(4100)
    await expect(hit).toBeHidden()

    await show(page, { game: 'PokeRogue', current: 10, total: 10 })
    await expect(page.locator('#hitNum')).toHaveText('10')
    await expect(page.locator('#hitLabel')).toHaveText('CRITICAL')
    await expect(hit).toHaveClass(/\bcrit\b/)
  })
}

for (const mode of ['wide', 'retro'] as const) {
  test(`keeps stickers off the game and the chat source (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', current: 3, total: 10 })
    for (const sticker of ['#stickerHead', '#stickerPeek', '#stickerFoot']) await expect(page.locator(sticker)).toBeVisible()
    const keep = [PRESETS[mode].game, PRESETS[mode].chat]
    for (const sticker of ['#stickerHead', '#stickerPeek', '#stickerFoot']) {
      const box = await page.locator(sticker).boundingBox()
      expect(box, `${sticker} is drawn`).not.toBeNull()
      for (const [x, y, w, h] of keep) {
        const overlaps = box!.x < x + w && box!.x + box!.width > x && box!.y < y + h && box!.y + box!.height > y
        expect(overlaps, `${sticker} stays off [${x}, ${y}, ${w}, ${h}]`).toBe(false)
      }
    }
  })
}

// Break art comes in two layers: the scene framed from its centre and the cut-in sticker bottom right inside the game
// area, beside the dialogue. AFK dims the same scene under NO SIGNAL.
for (const mode of ['wide', 'retro'] as const) {
  test(`frames the break art inside the game area and dims it for AFK (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
    await expect(page.locator('#stage')).toHaveClass(/\basset-break-cutin\b/)
    await expect(page.locator('#stage')).toHaveClass(/\basset-break-scene\b/)
    await expect(page.locator('.state-screen')).toHaveCSS('background-position', /^50% 100%/)
    await expect(page.locator('.state-art[data-art=break]')).toBeHidden()
    const box = (await page.locator('.break-cutin').boundingBox())!
    const card = (await page.locator('.pause-card').boundingBox())!
    const [x, y, w, h] = PRESETS[mode].game
    expect(box.x >= x && box.y >= y && box.x + box.width <= x + w + 1 && box.y + box.height <= y + h + 1, 'cut-in stays in the game area').toBe(true)
    expect(box.x, 'cut-in leaves the dialogue readable').toBeGreaterThanOrEqual(card.x + card.width - 1)
    await expect(page.locator('.no-signal')).toBeHidden()

    await show(page, { game: 'PokeRogue', broadcast: 'AFK' })
    await expect(page.locator('.no-signal')).toBeVisible()
    await expect(page.locator('.pause-card strong')).toHaveText('자리 비움')
    await expect(page.locator('.mode b')).toHaveText('STANDBY')
    await expect(page.locator('.state-badge')).toHaveText('AWAY')
  })
}

// The sprite from the shared catalog stands on the bottom bar like Pixel Journal's.
test('shows the chosen catalog sprite on the bottom bar', async ({ page }) => {
  const png = await readFile('public/_rec-obs/styles/fancy/assets/sticker-gunner.png')
  await page.route('**/_rec-obs/sprites/catalog.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({
    sprites: [{ id: 'test-a', name: 'A', file: 'test-a.png', frames: 4, frameMs: 100, frameWidth: 120, frameHeight: 150 }],
  }) }))
  await page.route('**/_rec-obs/sprites/*.png', route => route.fulfill({ contentType: 'image/png', body: png }))
  await page.goto(overlay())
  const sprite = page.locator('#sprite')
  await show(page, { game: 'PokeRogue', sprite: '' })
  await expect(sprite).toBeHidden()
  await show(page, { game: 'PokeRogue', sprite: 'test-a' })
  await expect(sprite).toBeVisible()
  await expect(sprite.locator('i')).toHaveCSS('animation-timing-function', 'steps(4)')
  const box = (await sprite.boundingBox())!
  const foot = (await page.locator('#footer').boundingBox())!
  expect(box.y + box.height, 'stands on the bar').toBeGreaterThan(foot.y)
  expect(box.y + box.height, 'feet stay on the bar edge').toBeLessThan(foot.y + foot.height / 2)
  await show(page, { game: 'PokeRogue', sprite: 'test-a', broadcast: 'BREAK' })
  await expect(sprite, 'leaves the break dialogue clear').toBeHidden()
})
