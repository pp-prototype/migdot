/* global URL, console, Image, document */
// Builds 항적's app icons from the illustration public/icons/hangjeok_profile.png (kept as the original).
// Run: node scripts/hangjeok-icon.mjs → hangjeok-192.png (notifications), hangjeok-64.png (tab), hangjeok-mark.png (header)
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = new URL('../public/icons/', import.meta.url)
const source = `data:image/png;base64,${readFileSync(new URL('hangjeok_profile.png', out)).toString('base64')}`
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
try {
  // The ship and the start of its wake, cropped so they still read at tab size.
  const crop = { x: 0.32, y: 0.1, size: 0.66 }
  for (const [file, size, radius] of [['hangjeok-192.png', 192, 0], ['hangjeok-64.png', 64, 0], ['hangjeok-mark.png', 128, 0]]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<style>html,body{margin:0;background:transparent}div{width:${size}px;height:${size}px;border-radius:${radius}px;overflow:hidden;
      background:url(${source}) ${-crop.x * size / crop.size}px ${-crop.y * size / crop.size}px / ${size / crop.size}px no-repeat}</style><div></div>`)
    writeFileSync(new URL(file, out), await page.screenshot({ omitBackground: true }))
  }
  // Sample the open water for the deck colour.
  const colours = await page.evaluate(async src => {
    const img = new Image(); img.src = src; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d'); g.drawImage(img, 0, 0)
    const hex = (x, y) => '#' + [...g.getImageData(x, y, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('')
    return { sea: hex(60, 60), deepCorner: hex(1200, 1200), wake: hex(150, 820), foam: hex(600, 560) }
  }, source)
  console.log(colours)
} finally {
  await browser.close()
}
