/* global URL, console, Image, document, Buffer */
// Turns each app's illustration into its icons. Brief and prompts: docs/meetings/2026-12-23-app-icon-art.md
// Run: node scripts/app-art.mjs [app-id]
//   art/icons/<app>.png (or a source listed below) → public/icons/<app>-64.png (tab), -128.png (hub tiles), -192.png (notifications), -512.png
//   public/favicon.svg → art/icons/mig-dot.png, hub favicon, PWA and Apple touch icons
// and rewrites src/shared/app-art.ts, the list of apps that have a picture. Apps without one keep their glyph icons.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { argv } from 'node:process'

const root = new URL('../', import.meta.url)
const art = new URL('art/icons/', root)
const icons = new URL('public/icons/', root)

/** Crops for pictures whose subject is not centred: the square's left and top edge and side, as parts of the picture. */
// The scenes are cut to the part that still reads at tab size; wear-and-out keeps clear of its black rounded corners.
const crops = {
  'execution-tracker': { x: 0, y: 0, size: 1 }, // the whole 32px face
  galpi: { x: 0.15, y: 0.3, size: 0.65 }, // the map on the phone and the pointing hand
  'habit-ninja': { x: 0.2, y: 0.15, size: 0.6 }, // the ninja's eyes and offered hand
  'meta-wallet': { x: 0.08, y: 0.1, size: 0.82 }, // the locked bag and coins
  'post-it-learner': { x: 0.24, y: 0.2, size: 0.6 }, // the note being pinned
  'resolve-launch': { x: 0.22, y: 0.02, size: 0.72 }, // the fingertip and the rocket it launches
  stilla: { x: 0.4, y: 0.2, size: 0.56 }, // the drop falling into the jar
  'wear-and-out': { x: 0.1, y: 0.22, size: 0.68 }, // the jacket on its hanger
  'reverse-frame-diver': { x: 0.44, y: 0, size: 0.5 }, // the brass diving helmet
}
/** Crops in source pixels for pictures that are not square: [left, top, side, right edge to stop drawing at]. */
const pixelCrops = {
  'rec-obs': [-30, -12, 560, 492], // the PlayREC camera robot, without the wordmark bar to its right
}
/** Colour under pictures with transparent parts, and around maskable icons; otherwise the picture's top-left pixel. */
const backgrounds = { 'rec-obs': '#2b2e38', 'execution-tracker': '#17161a', 'mig-dot': '#26331d' }
/** Pictures that live elsewhere: the executioner keeps its own pixel face,
 *  REC-OBS uses its PlayREC logo. exp-essay's pixel art is drawn by scripts/exp-essay-icon.mjs into art/icons/. */
const sources = {
  'execution-tracker': new URL('public/executioner/favicon.png', root),
  'rec-obs': new URL('public/_rec-obs/watermark.png', root),
}

const found = existsSync(art) ? readdirSync(art).filter(file => /^[a-z0-9-]+\.png$/.test(file)).map(file => file.slice(0, -4)) : []
const ids = [...new Set([...Object.keys(sources), ...found])].sort()
const selected = argv[2] ? ids.filter(id => id === argv[2]) : ids
if (!selected.length) throw new Error('No matching app artwork')
const sourceOf = id => existsSync(new URL(`${id}.png`, art)) ? new URL(`${id}.png`, art) : sources[id]

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()

/** Draws the cropped picture into a size×size square. Pixel art (64px or smaller) is enlarged without smoothing.
 *  inset shrinks the picture towards the centre over its background colour (maskable icons). */
async function render(id, size, file, { radius = 0, inset = 0 } = {}) {
  const src = `data:image/png;base64,${readFileSync(sourceOf(id)).toString('base64')}`
  const png = await page.evaluate(async ({ src, size, radius, inset, crop, pixelCrop, background }) => {
    const img = new Image(); img.src = src; await img.decode()
    const c = document.createElement('canvas'); c.width = c.height = size
    const g = c.getContext('2d')
    if (radius) { g.beginPath(); g.roundRect(0, 0, size, size, radius); g.clip() }
    const pixel = img.width <= 64
    g.imageSmoothingEnabled = !pixel
    if (!background) {
      const probe = document.createElement('canvas').getContext('2d'); probe.drawImage(img, 0, 0)
      const [r, gr, b] = probe.getImageData(0, 0, 1, 1).data; background = `rgb(${r},${gr},${b})`
    }
    g.fillStyle = background; g.fillRect(0, 0, size, size)
    const [sx, sy, side, cut] = pixelCrop ?? [crop.x * img.width, crop.y * img.width, crop.size * img.width, Infinity]
    const right = Math.min(cut, sx + side) // never draw past the crop: it would show in the maskable margin
    // Pixel art lands on whole-pixel steps so every source pixel stays a sharp square.
    const inner = pixel ? Math.floor(size * (1 - inset * 2) / side) * side : size * (1 - inset * 2)
    const scale = inner / side, offset = (size - inner) / 2
    const width = Math.min(right, img.width) - Math.max(sx, 0), height = Math.min(sy + side, img.height) - Math.max(sy, 0)
    g.drawImage(img, Math.max(sx, 0), Math.max(sy, 0), width, height,
      offset + (Math.max(sx, 0) - sx) * scale, offset + (Math.max(sy, 0) - sy) * scale, width * scale, height * scale)
    return c.toDataURL('image/png')
  }, { src, size, radius, inset, crop: crops[id] ?? { x: 0, y: 0, size: 1 }, pixelCrop: pixelCrops[id] ?? null, background: backgrounds[id] ?? null })
  writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'))
}

try {
  if (selected.includes('mig-dot')) {
    // Let the OS apply its own corner mask to the full-bleed launcher artwork.
    const mark = readFileSync(new URL('public/favicon.svg', root), 'utf8').replace(' rx="14"', '')
    await page.setContent(mark)
    await page.locator('svg').screenshot({ path: new URL('mig-dot.png', art).pathname })
  }
  for (const id of selected) {
    if (id === 'hangjeok') {
      await render(id, 180, new URL('hangjeok-180.png', icons))
      await render(id, 512, new URL('hangjeok-maskable-512.png', icons), { inset: 0.1 })
    }
    await render(id, 64, new URL(`${id}-64.png`, icons), { radius: 14 })
    for (const size of [128, 192, 512]) await render(id, size, new URL(`${id}-${size}.png`, icons))
  }
  if (selected.includes('mig-dot')) {
    const pub = new URL('public/', root)
    await render('mig-dot', 64, new URL('favicon-64.png', pub), { radius: 14 })
    await render('mig-dot', 180, new URL('apple-touch-icon.png', pub))
    await render('mig-dot', 192, new URL('pwa-icon-192.png', pub))
    await render('mig-dot', 512, new URL('pwa-icon-512.png', pub))
    // Android masks home-screen icons to a circle or squircle: keep the subject in the middle 80%.
    await render('mig-dot', 512, new URL('pwa-icon-maskable-512.png', pub), { inset: 0.1 })
  }
  const apps = ids.filter(id => id !== 'mig-dot')
  writeFileSync(new URL('src/shared/app-art.ts', root), `// Written by scripts/app-art.mjs: apps whose icon is an illustration (public/icons/<id>-64/128/192/512.png).
export const appArt: ReadonlySet<string> = new Set(${JSON.stringify(apps)})
export const hubArt = ${ids.includes('mig-dot')}
`)
  console.log(`Wrote picture icons for ${selected.join(', ')}`)
} finally {
  await browser.close()
}
