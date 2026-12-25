import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { PRESETS } from '../local/rec-obs/studio/layout.mjs'

// Pixel Journal: a fantasy MMORPG HUD over a small town with character stickers on the panel edges.
// Pictures are optional and come from assets/manifest.json; a missing or broken file must leave the CSS drawing
// (or hide a sticker), never break the overlay. Stickers must never cover the game or the chat source.
const page1080 = { width: 1920, height: 1080 }
const overlay = (mode = 'wide') => `/_rec-obs/styles/journal/overlay.html?embed&chat&mode=${mode}`
const assets = '**/_rec-obs/styles/journal/assets/'

async function show(page: Page, data: Record<string, unknown>) {
  await page.evaluate(d => window.postMessage({ type: 'rec-obs:data', data: d }, location.origin), data)
}

test.use({ viewport: page1080 })

test('draws with CSS when no art exists yet, with the Galmuri web font', async ({ page }) => {
  await page.route(`${assets}*.png`, route => route.fulfill({ status: 404, body: 'missing' }))
  await page.goto(overlay())
  await show(page, { game: '천하제일상 거상', goal: '신수 레벨 200', run: '13', best: '기린 전직', current: 98, total: 200, notes: '- 메모' })
  await expect(page.locator('h1[data-field=game]')).toHaveText('천하제일상 거상')
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('24px Galmuri11')))).toBe(true)
  expect(await page.locator('#stage').getAttribute('class')).not.toContain('asset-')
  await expect(page.locator('#log')).toHaveCSS('border-top-width', '1px')
  await expect(page.locator('#header [data-progress]')).toBeVisible()
  await expect(page.locator('[data-item=best]')).toHaveCSS('border-top-width', '1px')
  for (const sticker of ['#stickerHead', '#stickerFoot', '#stickerPeek']) await expect(page.locator(sticker)).toBeHidden()
  await expect(page.locator('#notes')).toHaveText('- 메모')
})

test('uses each art file that loads and skips the broken ones', async ({ page }) => {
  const png = await readFile('public/_rec-obs/styles/journal/assets/sticker-wizard.png')
  await page.route(`${assets}*.png`, route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    if (name === 'sticker-wizard.png') return route.fulfill({ contentType: 'image/png', body: png })
    if (name === 'scene-town.png') return route.fulfill({ contentType: 'image/png', body: 'not a png' })
    return route.fulfill({ status: 404, body: 'missing' })
  })
  await page.goto(overlay())
  await expect(page.locator('#stage')).toHaveClass(/\basset-sticker-wizard\b/)
  await expect(page.locator('#stickerHead')).toBeVisible()
  expect(await page.locator('#stage').getAttribute('class')).not.toContain('asset-scene-town')
  await expect(page.locator('#scene')).not.toHaveCSS('background-image', /scene-town/)
  await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
  await expect(page.locator('.state-badge')).toHaveText('쉬는 중')
  await expect(page.locator('.pause-card strong')).toHaveText('잠시 쉬는 중')
})

test('fits text at whole multiples of the pixel font and hides progress without a total', async ({ page }) => {
  await page.goto(overlay())
  await show(page, { game: 'PokeRogue', run: '1', total: 0, notes: '' })
  await expect(page.locator('h1[data-field=game]')).toHaveCSS('font-size', '24px')
  await expect(page.locator('#header [data-progress]')).toBeHidden()
  await expect(page.locator('#log [data-progress]')).toBeHidden()
  await expect(page.locator('#goal')).toHaveText('목표 미정')
  await expect(page.locator('#noteBlock')).toBeHidden()

  await show(page, { game: '가'.repeat(40), run: '123456789012', best: '다'.repeat(60), current: 200, total: 200 })
  await expect(page.locator('h1[data-field=game]')).toHaveCSS('font-size', '20px')
  await expect(page.locator('#log [data-field=percent]')).toHaveText('100%')
  for (const selector of ['h1[data-field=game]', '#run', '#best']) {
    const fits = await page.locator(selector).evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
    expect(fits, `${selector} fits its box`).toBe(true)
  }
  // The status window may squeeze the town scene, but never past the side column.
  const side = await page.locator('#side').boundingBox()
  const log = await page.locator('#log').boundingBox()
  expect(log!.y + log!.height).toBeLessThanOrEqual(side!.y + side!.height + 1)
})

test('shows LEVEL UP for a few seconds only when the progress count goes up', async ({ page }) => {
  await page.clock.install()
  await page.goto(overlay())
  const levelup = page.locator('.levelup:not(.newbest)')
  await show(page, { game: 'PokeRogue', current: 3, total: 10 })
  await expect(page.locator('#log [data-field=progress]')).toHaveText('3 / 10')
  await expect(levelup, 'the first data is not a level up').toBeHidden()

  await show(page, { game: 'PokeRogue', current: 4, total: 10 })
  await expect(levelup).toBeVisible()
  await expect(page.locator('#stage')).toHaveClass(/\bleveling\b/)
  await page.clock.runFor(4100)
  await expect(levelup).toBeHidden()

  await show(page, { game: 'PokeRogue', current: 2, total: 10 })
  await expect(page.locator('#log [data-field=progress]')).toHaveText('2 / 10')
  await expect(levelup, 'going down is not a level up').toBeHidden()
})

test('shows NEW RECORD when the best record changes in the same game, not when switching games', async ({ page }) => {
  await page.clock.install()
  await page.goto(overlay())
  const banner = page.locator('.newbest')
  await show(page, { game: '별의 탑', best: '47층' })
  await expect(page.locator('#best')).toHaveText('47층')
  await expect(banner, 'the first data is not a record').toBeHidden()

  await show(page, { game: '별의 탑', best: '48층' })
  await expect(banner).toBeVisible()
  await expect(page.locator('#stage')).toHaveClass(/\bnew-best\b/)
  await expect(page.locator('#best'), 'the changed value pops').toHaveClass(/\bbump\b/)
  await page.clock.runFor(4100)
  await expect(banner).toBeHidden()

  await show(page, { game: '마을 농장', best: '호박 금상' })
  await expect(page.locator('#best')).toHaveText('호박 금상')
  await expect(banner, 'restoring another game is not a record').toBeHidden()
})

// Milestones are written by hand in MIG DOT. A new one pops as a system window over the game, then folds into the
// quest log in the game's top-right corner (the player's choice), which keeps the latest three.
for (const mode of ['wide', 'retro'] as const) {
  test(`pops a new milestone and keeps the latest three in the quest log (${mode})`, async ({ page }) => {
    await page.clock.install()
    await page.goto(overlay(mode))
    const at = '2026-12-24T12:00:00Z'
    const m = (id: string, text: string) => ({ id, text, at })
    const log = page.locator('#questLog')
    const pop = page.locator('#questPop')

    await show(page, { game: '별의 탑', milestones: [] })
    await expect(log, 'no log until something is stuck').toBeHidden()

    await show(page, { game: '별의 탑', milestones: [m('a', '첫 보스 클리어'), m('b', '30층 돌파')] })
    await expect(pop).toBeVisible()
    await expect(page.locator('#questPopText')).toHaveText('30층 돌파')
    await page.clock.runFor(3700)
    await expect(pop).toBeHidden()
    await expect(log).toBeVisible()
    await expect(page.locator('#questCount')).toHaveText('2')
    await expect(page.locator('[data-item=scroll]')).toHaveAttribute('data-count', '2')

    await show(page, { game: '별의 탑', milestones: [m('a', '첫 보스 클리어'), m('b', '30층 돌파'), m('c', '40층 돌파'), m('d', '50층 수문장 격파')] })
    await expect(page.locator('#questPopText')).toHaveText('50층 수문장 격파')
    await expect(page.locator('#questList li span')).toHaveText(['50층 수문장 격파', '40층 돌파', '30층 돌파'])

    // The log sits in the game's top-right corner and stays clear of the chat source.
    const box = (await log.boundingBox())!
    const [x, y, w] = PRESETS[mode].game
    expect(box.x + box.width, 'right edge of the game').toBeLessThanOrEqual(x + w)
    expect(box.x + box.width, 'near the right edge').toBeGreaterThan(x + w - 40)
    expect(box.y, 'near the top of the game').toBeLessThan(y + 40)
    const [cx, cy, cw, ch] = PRESETS[mode].chat
    expect(box.x + box.width <= cx || box.x >= cx + cw || box.y + box.height <= cy || box.y >= cy + ch, 'off the chat').toBe(true)

    // Restoring another game shows its log without a pop; a removed milestone leaves quietly.
    await page.clock.runFor(3700)
    await show(page, { game: '마을 농장', milestones: [m('x', '호박 축제 금상')] })
    await expect(pop).toBeHidden()
    await expect(page.locator('#questList li span')).toHaveText(['호박 축제 금상'])
    await show(page, { game: '마을 농장', milestones: [] })
    await expect(log).toBeHidden()
    await expect(page.locator('[data-item=scroll]')).not.toHaveAttribute('data-count', /./)

    await show(page, { game: '마을 농장', broadcast: 'BREAK', milestones: [m('y', '겨울 나기')] })
    await expect(log, 'hidden on the break screen').toBeHidden()
  })
}

for (const mode of ['wide', 'retro'] as const) {
  test(`keeps stickers off the game and the chat source (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', current: 3, total: 10 })
    await show(page, { game: 'PokeRogue', current: 4, total: 10 })
    await expect(page.locator('#stickerCheer')).toBeVisible()
    const keep = [PRESETS[mode].game, PRESETS[mode].chat]
    for (const sticker of ['#stickerHead', '#stickerPeek', '#stickerCheer']) {
      const box = await page.locator(sticker).boundingBox()
      expect(box, `${sticker} is drawn`).not.toBeNull()
      for (const [x, y, w, h] of keep) {
        const overlaps = box!.x < x + w && box!.x + box!.width > x && box!.y < y + h && box!.y + box!.height > y
        expect(overlaps, `${sticker} stays off [${x}, ${y}, ${w}, ${h}]`).toBe(false)
      }
    }
    await show(page, { game: 'PokeRogue', current: 4, total: 10, broadcast: 'PLAYING' })
    await page.waitForTimeout(4200)
    const foot = await page.locator('#stickerFoot').boundingBox()
    const [x, y, w, h] = PRESETS[mode].game
    expect(foot!.y >= y + h || foot!.x >= x + w, '#stickerFoot stays below the game').toBe(true)
  })
}

// Final break art comes in two layers so each aspect can frame it: the scene is centred, the cut-in sticker sits
// bottom right inside the game area and under the dialogue. Without the cut-in the scene stays anchored bottom right.
for (const mode of ['wide', 'retro'] as const) {
  test(`frames the layered break art inside the game area (${mode})`, async ({ page }) => {
    const png = await readFile('public/_rec-obs/styles/journal/assets/sticker-priest.png')
    const scene = await readFile('public/_rec-obs/styles/journal/assets/break-scene.png')
    let cutin = false
    await page.route(`${assets}*.png`, route => {
      const name = new URL(route.request().url()).pathname.split('/').pop()
      if (name === 'break-scene.png') return route.fulfill({ contentType: 'image/png', body: scene })
      if (name === 'break-cutin.png' && cutin) return route.fulfill({ contentType: 'image/png', body: png })
      return route.fulfill({ status: 404, body: 'missing' })
    })
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
    await expect(page.locator('#stage')).toHaveClass(/\basset-break-scene\b/)
    await expect(page.locator('.break-cutin')).toBeHidden()
    await expect(page.locator('.state-screen')).toHaveCSS('background-position', /^100% 100%/)

    cutin = true
    await page.goto(overlay(mode))
    await show(page, { game: 'PokeRogue', broadcast: 'BREAK' })
    await expect(page.locator('#stage')).toHaveClass(/\basset-break-cutin\b/)
    await expect(page.locator('.state-screen')).toHaveCSS('background-position', /^50% 100%/)
    const box = (await page.locator('.break-cutin').boundingBox())!
    const card = (await page.locator('.pause-card').boundingBox())!
    const [x, y, w, h] = PRESETS[mode].game
    expect(box.x >= x && box.y >= y && box.x + box.width <= x + w + 1 && box.y + box.height <= y + h + 1, 'cut-in stays in the game area').toBe(true)
    expect(box.x, 'cut-in leaves the dialogue readable').toBeGreaterThanOrEqual(card.x + card.width - 1)
  })
}

// The sprite: a small looping character perched on the bottom bar's top-left edge; in 4:3, where the game fills its slot,
// it stands in the status window instead. data.sprite names one entry of the
// shared catalog (public/_rec-obs/sprites/catalog.json); empty hides it. Frames and timing come from the catalog, so a
// character with another frame count needs no CSS change. An unknown id or a strip that fails to load shows nothing.
for (const mode of ['wide', 'retro'] as const) {
  test(`shows the chosen catalog sprite (${mode})`, async ({ page }) => {
    const png = await readFile('public/_rec-obs/styles/journal/assets/sticker-wizard.png')
    await page.route('**/_rec-obs/sprites/catalog.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      sprites: [
        { id: 'test-a', name: 'A', file: 'test-a.png', frames: 4, frameMs: 100, frameWidth: 120, frameHeight: 150 },
        { id: 'test-b', name: 'B', file: 'test-b.png', frames: 2, frameMs: 250, frameWidth: 150, frameHeight: 150 },
        { id: 'broken', name: 'Broken', file: 'broken.png', frames: 2, frameMs: 100, frameWidth: 100, frameHeight: 100 },
      ],
    }) }))
    await page.route('**/_rec-obs/sprites/*.png', route => route.request().url().endsWith('/broken.png')
      ? route.fulfill({ status: 404, body: 'missing' })
      : route.fulfill({ contentType: 'image/png', body: png }))
    await page.goto(overlay(mode))
    const sprite = page.locator(mode === 'wide' ? '#sprite' : '.sprite-side')

    await show(page, { game: 'PokeRogue', sprite: '' })
    await expect(sprite, 'hidden unless a sprite is chosen').toBeHidden()

    await show(page, { game: 'PokeRogue', sprite: 'test-a' })
    await expect(sprite).toBeVisible()
    await expect(sprite.locator('i')).toHaveCSS('animation-duration', '0.4s')
    await expect(sprite.locator('i')).toHaveCSS('animation-timing-function', 'steps(4)')
    await expect(sprite.locator('i')).toHaveCSS('background-image', /sprites\/test-a\.png/)
    const box = (await sprite.boundingBox())!
    expect(Math.abs(box.width / box.height - 120 / 150), 'keeps the frame shape').toBeLessThan(0.02)
    if (mode === 'wide') {
      const foot = (await page.locator('#footer').boundingBox())!
      expect(box.y + box.height, 'stands on the bar').toBeGreaterThan(foot.y)
      expect(box.y + box.height, 'feet stay on the bar edge').toBeLessThan(foot.y + foot.height / 2)
      expect(box.x, 'at the left end').toBeLessThan(foot.x + 40)
    } else {
      await expect(page.locator('#sprite'), 'never over the game').toBeHidden()
      const log = (await page.locator('#log').boundingBox())!
      expect(box.x >= log.x && box.y >= log.y && box.x + box.width <= log.x + log.width && box.y + box.height <= log.y + log.height, 'inside the status window').toBe(true)
      const best = (await page.locator('#bestRow').boundingBox())!
      expect(best.x + best.width, 'the best record keeps clear of it').toBeLessThanOrEqual(box.x)
    }

    await show(page, { game: 'PokeRogue', sprite: 'test-b' })
    await expect(sprite.locator('i')).toHaveCSS('animation-timing-function', 'steps(2)')
    await expect(sprite.locator('i')).toHaveCSS('animation-duration', '0.5s')
    await expect(sprite.locator('i')).toHaveCSS('background-image', /sprites\/test-b\.png/)

    await show(page, { game: 'PokeRogue', sprite: 'test-b', broadcast: 'BREAK' })
    await expect(sprite, 'leaves the break dialogue clear').toBeHidden()

    await show(page, { game: 'PokeRogue', sprite: 'nobody' })
    await expect(sprite, 'unknown id').toBeHidden()
    await show(page, { game: 'PokeRogue', sprite: 'broken' })
    await page.waitForTimeout(300)
    await expect(sprite, 'strip failed to load').toBeHidden()
    await show(page, { game: 'PokeRogue', sprite: '' })
    await expect(sprite).toBeHidden()
  })
}

for (const mode of ['wide', 'retro']) {
  test(`plays the QUEST CLEAR finale once per mark, inside the game area (${mode})`, async ({ page }) => {
    await page.goto(overlay(mode))
    const m = (id: string, text: string) => ({ id, text, at: '2026-12-20T12:00:00Z' })
    const base = { game: '마을 농장 이야기', goal: '첫 겨울 나기', run: '28', best: '호박 축제 금상', current: 28, total: 28, milestones: [m('a', '첫 수확'), m('b', '광산 20층')], milestoneCount: 9 }
    // A finale marked long ago does not replay when OBS opens the source.
    await show(page, { ...base, finale_at: '2026-12-01T00:00:00Z' })
    await expect(page.locator('h1[data-field=game]')).toHaveText('마을 농장 이야기')
    await expect(page.locator('#stage')).not.toHaveClass(/finale-on/)

    await show(page, { ...base, finale_at: new Date().toISOString() })
    await expect(page.locator('#stage')).toHaveClass(/finale-on/)
    const finale = page.locator('#finale')
    await expect(finale.locator('.finale-banner')).toContainText('QUEST CLEAR')
    await expect(finale.locator('[data-finale=count]')).toHaveText('9')
    await expect(finale.locator('[data-finale=run]')).toHaveText('28')
    await expect(finale.locator('.finale-list li')).toHaveText([/첫 수확\s*12\/20/, /광산 20층/])
    await page.waitForTimeout(2600)
    const card = await finale.locator('.finale-card').boundingBox()
    const [x, y, width, height] = PRESETS[mode as 'wide' | 'retro'].game
    expect(card!.x).toBeGreaterThanOrEqual(x)
    expect(card!.y).toBeGreaterThanOrEqual(y)
    expect(card!.x + card!.width).toBeLessThanOrEqual(x + width)
    expect(card!.y + card!.height).toBeLessThanOrEqual(y + height)
    await expect(page.locator('#questLog')).toBeHidden()
    if (mode === 'wide') await page.screenshot({ path: 'test-results/journal-finale.png' })
  })
}

test('styles without their own finale get the plain one', async ({ page }) => {
  for (const style of ['fancy', 'yokai']) {
    await page.goto(`/_rec-obs/styles/${style}/overlay.html?embed&chat&mode=wide`)
    await show(page, { game: '별의 탑', run: '3', milestones: [{ id: 'a', text: '첫 보스', at: '2026-12-20T12:00:00Z' }], finale_at: new Date().toISOString() })
    await expect(page.locator('#stage')).toHaveClass(/finale-on/)
    await expect(page.locator('#finale.finale-plain .finale-kicker')).toHaveText('QUEST CLEAR')
    await expect(page.locator('#finale [data-finale=game]')).toHaveText('별의 탑')
  }
})
