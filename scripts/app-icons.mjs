/* global URL, console */
// Generates each app's tab icon, notification icon and Android status-bar badge.
// Run: node scripts/app-icons.mjs  → public/icons/<app>.svg, <app>-192.png, <app>-badge.png
// The glyph is the app's icon in src/shared/Icon.tsx, so the app list, the tab and the notification match.
// The executioner keeps its character favicon and notification icon; it only gets a badge here.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const out = new URL('../public/icons/', import.meta.url)
mkdirSync(out, { recursive: true })

const source = readFileSync(new URL('../src/shared/Icon.tsx', import.meta.url), 'utf8')
const paths = Object.fromEntries([...source.matchAll(/^\s+(\w+): '([^']+)',?$/gm)].map(match => [match[1], match[2]]))

/** App id → [glyph, tile colour]. White glyphs stay at 3:1 or more against every tile. */
const apps = {
  'post-it-learner': ['note', '#a87510'],
  'execution-tracker': ['checklist', null],
  'habit-ninja': ['target', '#2c3e50'],
  'meta-wallet': ['wallet', '#0f7a6c'],
  'resolve-launch': ['rocket', '#4a5260'],
  stilla: ['stilla', '#5b6fb5'],
  'exp-essay': ['gamepad', '#6d4c9a'],
  'wear-and-out': ['shirt', '#8a5a3b'],
  // 목표 설계실's picture is drawn by scripts/goal-keeper-icon.mjs.
  'goal-keeper': ['stairs', '#123a7a'],
  lens: ['trophy', '#1b3a5c'],
  galpi: ['bookmark', '#c4601f'],
  'rec-obs': ['rec', '#c0392b'],
  'reverse-frame-diver': ['dive', '#17323a'],
  // 1일 1극기's picture is drawn by scripts/hangjeok-icon.mjs into art/icons/; only the badge is made here.
  hangjeok: ['board', null],
}

const glyph = (name, width) => {
  if (!paths[name]) throw new Error(`Icon.tsx has no "${name}" path`)
  return `<path d="${paths[name]}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
}
/** Rounded tile with the glyph at 56% of the side, the way the shell draws app icons. */
const tile = (name, color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${color}"/><g transform="translate(14 14) scale(1.5)">${glyph(name, 1.9)}</g></svg>`
/** Android badges are masks: only the alpha channel shows, so the glyph is drawn alone and heavier. */
const badge = name => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 26 26">${glyph(name, 2.2)}</svg>`
const dotBadge = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="#fff"/></svg>'

/** Apps with a picture (src/shared/app-art.ts, written by scripts/app-art.mjs) keep its tile icons; only their badge is made here. */
const pictured = new Set(JSON.parse(readFileSync(new URL('../src/shared/app-art.ts', import.meta.url), 'utf8').match(/new Set\((\[.*?\])\)/)[1]))

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
async function png(svg, size, file) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  writeFileSync(new URL(file, out), await page.screenshot({ omitBackground: true }))
}

try {
  for (const [id, [name, color]] of Object.entries(apps)) {
    if (color && !pictured.has(id)) {
      const svg = tile(name, color)
      writeFileSync(new URL(`${id}.svg`, out), svg + '\n')
      await png(svg, 192, `${id}-192.png`)
    }
    await png(badge(name), 96, `${id}-badge.png`)
  }
  // The morning summary is MIG DOT's own notice: its badge is the brand dot.
  await png(dotBadge, 96, 'mig-dot-badge.png')
  console.log(`Wrote icons for ${Object.keys(apps).length} apps to public/icons/`)
} finally {
  await browser.close()
}
