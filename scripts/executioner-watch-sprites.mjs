/* global URL, console, document, Image, Buffer */
// Turns the generated watch-window sheets into grid-aligned pixel frames.
// Run: node scripts/executioner-watch-sprites.mjs  → public/executioner/{run-1..4,polish-1..2,breathe,glare,ledger-1..2,peek-*,calm-nod}.png
// Each sheet is resampled so hood tip to feet matches idle.png (54 rows), reduced to the
// 16 colours already used by the existing poses, and placed on the same 54×63 canvas with
// feet on idle's baseline. Frames inside one sheet keep their relative height (run bob).
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const root = new URL('../', import.meta.url)
const read = path => 'data:image/png;base64,' + readFileSync(new URL(path, root)).toString('base64')
const sheets = { run: ['run-1', 'run-2', 'run-3', 'run-4'], polish: ['polish-1', 'polish-2'], breathe: ['breathe'], glare: ['glare'], ledger: ['ledger-1', 'ledger-2'], peek: ['peek-raise', 'peek-left', 'peek-center', 'peek-right', 'peek-glint', 'peek-lower', 'calm-nod'] }
// Hand touch-ups applied after slicing, in final canvas pixels: [x, y, colour] (null clears). Keeps re-runs reproducible.
const CREAM = 'd9bfa6', GOLD = 'f3bd5f'
const star = (cx, cy) => [[cx, cy, CREAM], [cx - 1, cy, CREAM], [cx + 1, cy, CREAM], [cx, cy - 1, CREAM], [cx, cy + 1, CREAM],
  [cx - 2, cy, GOLD], [cx + 2, cy, GOLD], [cx, cy - 2, GOLD], [cx, cy + 2, GOLD], [cx - 3, cy, GOLD], [cx + 3, cy, GOLD], [cx, cy - 3, GOLD], [cx, cy + 3, GOLD]]
const touchUps = {
  // the sheet's sparkle melts into the grid: drop the stray speck, draw a clear four-point glint and eye highlights
  'peek-glint': [[12, 13, null], [13, 13, null], [12, 14, null], [13, 14, null], ...star(38, 17), [18, 36, CREAM], [33, 36, CREAM]],
}
const poses = ['idle', 'question', 'stamp-ready', 'stamp', 'rest'].map(name => read(`public/executioner/${name}.png`))
const sources = Object.fromEntries(Object.keys(sheets).map(name => [name, read(`src/modules/execution-tracker/executioner_watch_${name}.png`)]))

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const frames = await page.evaluate(async ({ poses, sources, sheets, touchUps }) => {
  const load = async src => {
    const img = new Image(); img.src = src; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d'); g.drawImage(img, 0, 0)
    return g.getImageData(0, 0, c.width, c.height)
  }
  // palette and baseline from the existing poses
  const palette = new Map(); let canvas = [0, 0], top = 99, bottom = 0
  for (const [index, src] of poses.entries()) {
    const im = await load(src)
    if (index === 0) canvas = [im.width, im.height]
    for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] > 128) {
      palette.set(im.data[i] << 16 | im.data[i + 1] << 8 | im.data[i + 2], true)
      if (index === 0) { const y = Math.floor(i / 4 / im.width); top = Math.min(top, y); bottom = Math.max(bottom, y) }
    }
  }
  const colours = [...palette.keys()].map(v => [v >> 16 & 255, v >> 8 & 255, v & 255])
  const nearest = (r, g, b) => { let best = 0, distance = 1e9; colours.forEach((q, i) => { const d = (r - q[0]) ** 2 + (g - q[1]) ** 2 + (b - q[2]) ** 2; if (d < distance) { distance = d; best = i } }); return best }
  const rows = bottom - top + 1
  const out = {}
  for (const [sheet, names] of Object.entries(sheets)) {
    const im = await load(sources[sheet]), d = im.data, W = im.width, H = im.height
    const solid = (x, y) => d[(y * W + x) * 4 + 3] >= 200
    // frames are separated by empty columns
    const used = new Array(W).fill(0)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y)) used[x]++
    const segments = []; let start = -1, gap = 0
    for (let x = 0; x < W; x++) {
      if (used[x] > 2) { if (start < 0) start = x; gap = 0 } else if (start >= 0 && ++gap > 20) { segments.push([start, x - gap]); start = -1 }
    }
    if (start >= 0) segments.push([start, W - 1])
    if (segments.length !== names.length) throw new Error(`${sheet}: expected ${names.length} frames, found ${segments.length}`)
    const boxes = segments.map(([x0, x1]) => {
      let y0 = H, y1 = 0
      for (let y = 0; y < H; y++) for (let x = x0; x <= x1; x++) if (solid(x, y)) { y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      return [x0, y0, x1, y1]
    })
    const cell = Math.max(...boxes.map(([, y0, , y1]) => y1 - y0 + 1)) / rows
    const floor = Math.max(...boxes.map(b => b[3]))
    boxes.forEach(([x0, y0, x1, y1], index) => {
      // pick the grid phase whose cells are most uniform
      let phase = [0, 0], score = -1
      for (let px = 0; px < cell; px++) for (let py = 0; py < cell; py++) {
        let uniform = 0
        for (let cy = y0 - py + cell / 2; cy < y1; cy += cell * 2) for (let cx = x0 - px + cell / 2; cx < x1; cx += cell * 2) {
          const keys = [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]].map(([a, b]) => {
            const x = Math.round(cx + a * cell), y = Math.round(cy + b * cell), k = (y * W + x) * 4
            return d[k + 3] >= 200 ? (d[k] >> 3) << 10 | (d[k + 1] >> 3) << 5 | d[k + 2] >> 3 : -1
          })
          if (keys.every(k => k === keys[0])) uniform++
        }
        if (uniform > score) { score = uniform; phase = [px, py] }
      }
      const gx = x0 - phase[0], gy = y0 - phase[1]
      const w = Math.ceil((x1 - gx) / cell) + 1, h = Math.ceil((y1 - gy) / cell) + 1
      const px = new Array(w * h).fill(-1)
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const votes = {}; let opaque = 0, total = 0
        for (let a = .25; a < .8; a += .25) for (let b = .25; b < .8; b += .25) {
          const x = Math.round(gx + (i + a) * cell), y = Math.round(gy + (j + b) * cell)
          if (x < 0 || y < 0 || x >= W || y >= H) continue
          total++
          const k = (y * W + x) * 4
          if (d[k + 3] >= 160) { opaque++; const c = nearest(d[k], d[k + 1], d[k + 2]); votes[c] = (votes[c] ?? 0) + 1 }
        }
        if (opaque * 2 > total) px[j * w + i] = +Object.entries(votes).sort((p, q) => q[1] - p[1])[0][0]
      }
      // drop halo specks: pixels with fewer than two solid neighbours
      for (let pass = 0; pass < 2; pass++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (px[j * w + i] < 0) continue
        const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => { const x = i + a, y = j + b; return x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] >= 0 }).length
        if (around < 2) px[j * w + i] = -1
      }
      let a0 = w, a1 = 0, b0 = h, b1 = 0
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (px[j * w + i] >= 0) { a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j) }
      const fw = a1 - a0 + 1, fh = b1 - b0 + 1
      if (fw > canvas[0] || fh > canvas[1]) throw new Error(`${names[index]}: ${fw}×${fh} does not fit ${canvas.join('×')}`)
      // feet on idle's baseline; frames lifted in the sheet stay lifted
      const lift = Math.round((floor - y1) / cell)
      const ox = Math.floor((canvas[0] - fw) / 2), oy = Math.max(0, bottom - lift - fh + 1)
      const c = document.createElement('canvas'); c.width = canvas[0]; c.height = canvas[1]
      const g = c.getContext('2d'), data = g.createImageData(c.width, c.height)
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
        const v = px[j * w + i]; if (v < 0) continue
        data.data.set([...colours[v], 255], ((oy + j - b0) * c.width + ox + i - a0) * 4)
      }
      for (const [x, y, hex] of touchUps[names[index]] ?? []) {
        const at = (y * c.width + x) * 4
        data.data.set(hex ? [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4), 16), 255] : [0, 0, 0, 0], at)
      }
      g.putImageData(data, 0, 0)
      out[names[index]] = { png: c.toDataURL('image/png'), size: `${fw}×${fh}`, lift }
    })
  }
  return out
}, { poses, sources, sheets, touchUps })
await browser.close()

for (const [name, frame] of Object.entries(frames)) {
  writeFileSync(new URL(`public/executioner/${name}.png`, root), Buffer.from(frame.png.split(',')[1], 'base64'))
  console.log(`${name}.png  ${frame.size}${frame.lift ? `  lifted ${frame.lift}px` : ''}`)
}
