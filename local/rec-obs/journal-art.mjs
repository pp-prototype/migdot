// Cuts the journal theme's interim art out of the approved concept images (art/rec-obs/journal/concepts/*-3.png).
// Usage: node local/rec-obs/journal-art.mjs
// Rect pieces are copied as they are. Sticker pieces lose their background: a flood fill from the crop edge clears every
// pixel until it meets the sticker's white die-cut outline. The results are placeholders until each piece is regenerated
// on its own (docs/documentations/rec-obs/journal-asset-requests.md).
/* global Image, document -- the cutting code runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const SRC = 'art/rec-obs/journal/concepts'
const OUT = 'public/_rec-obs/styles/journal/assets'

// [file, source, [x, y, width, height] in concept pixels (1672x941), kind, sticker options]
// Sticker options: open = crop edges the background fill starts from (a peeking sticker is cut flat where it hides
// behind a panel); grow = outline thickness kept around the drawing.
const PIECES = [
  ['scene-town.png', 'b-3', [1318, 342, 344, 268], 'rect'],
  ['scene-levelup.png', 'c-3', [1318, 342, 344, 268], 'rect'],
  ['break-scene.png', 'b-3', [24, 132, 1279, 630], 'rect'],
  ['item-best.png', 'a-3', [1342, 188, 78, 64], 'rect'],
  ['item-potion.png', 'a-3', [1427, 188, 70, 64], 'rect'],
  ['item-scroll.png', 'a-3', [1502, 188, 70, 64], 'rect'],
  ['item-gem.png', 'a-3', [1576, 188, 70, 64], 'rect'],
  ['button-char.png', 'a-3', [1343, 279, 58, 38], 'rect'],
  ['button-bag.png', 'a-3', [1406, 279, 58, 38], 'rect'],
  ['button-sword.png', 'a-3', [1468, 279, 58, 38], 'rect'],
  ['button-map.png', 'a-3', [1529, 279, 58, 38], 'rect'],
  ['button-gear.png', 'a-3', [1591, 279, 58, 38], 'rect'],
  ['emblem.png', 'a-3', [1340, 56, 50, 48], 'rect'],
  ['sticker-wizard.png', 'a-3', [4, 0, 196, 146], 'sticker'],
  ['sticker-priest.png', 'a-3', [1068, 744, 222, 182], 'sticker'],
  ['sticker-peek.png', 'a-3', [1474, 556, 172, 76], 'sticker', { open: 'tlr' }],
  ['sticker-knight.png', 'c-3', [1040, 700, 212, 222], 'sticker'],
]

async function cut(page, png, [x, y, w, h], kind, { open = 'tblr', grow = 8 } = {}) {
  return page.evaluate(async ({ url, x, y, w, h, kind, open, grow }) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
    if (kind === 'sticker') {
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data
      const n = w * h
      const near = (p, f) => {
        const cx = p % w, cy = (p - cx) / w, out = []
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && (f === 8 || !dx || !dy) && cx + dx >= 0 && cx + dx < w && cy + dy >= 0 && cy + dy < h) out.push(p + dy * w + dx)
        }
        return out
      }
      // The die-cut outline is near-pure white.
      const white = p => { const i = p * 4, lo = Math.min(px[i], px[i + 1], px[i + 2]); return lo >= 236 && Math.max(px[i], px[i + 1], px[i + 2]) - lo <= 14 }
      // 1. Background: everything reachable from the seeded crop edges without crossing white.
      const bg = new Uint8Array(n), stack = []
      if (open.includes('t')) for (let i = 0; i < w; i++) stack.push(i)
      if (open.includes('b')) for (let i = 0; i < w; i++) stack.push((h - 1) * w + i)
      if (open.includes('l')) for (let j = 0; j < h; j++) stack.push(j * w)
      if (open.includes('r')) for (let j = 0; j < h; j++) stack.push(j * w + w - 1)
      while (stack.length) {
        const p = stack.pop()
        if (bg[p] || white(p)) continue
        bg[p] = 1
        stack.push(...near(p, 4))
      }
      // 2. Body: coloured pixels the fill could not reach, in pieces big enough to be drawing rather than leftovers.
      const body = new Uint8Array(n), label = new Uint8Array(n)
      for (let p = 0; p < n; p++) {
        if (label[p] || bg[p] || white(p)) continue
        const part = [p]
        label[p] = 1
        for (let k = 0; k < part.length; k++) for (const q of near(part[k], 4)) if (!label[q] && !bg[q] && !white(q)) { label[q] = 1; part.push(q) }
        if (part.length >= 150) for (const q of part) body[q] = 1
      }
      // 3. Keep the body plus the white outline around it (grow pixels), drop the rest.
      const dist = new Int16Array(n).fill(-1), queue = []
      for (let p = 0; p < n; p++) if (body[p]) { dist[p] = 0; queue.push(p) }
      for (let k = 0; k < queue.length; k++) {
        const p = queue[k]
        if (dist[p] >= grow) continue
        for (const q of near(p, 8)) if (dist[q] < 0 && !bg[q]) { dist[q] = dist[p] + 1; queue.push(q) }
      }
      for (let p = 0; p < n; p++) px[p * 4 + 3] = dist[p] < 0 ? 0 : dist[p] === grow ? 150 : 255
      ctx.putImageData(data, 0, 0)
    }
    return canvas.toDataURL('image/png').split(',')[1]
  }, { url: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h, kind, open, grow })
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const sources = {}
  for (const [file, source, rect, kind, options] of PIECES) {
    sources[source] ??= await readFile(resolve(SRC, `${source}.png`))
    const out = resolve(OUT, file)
    await writeFile(out, Buffer.from(await cut(page, sources[source], rect, kind, options), 'base64'))
    console.log(out)
  }
} finally {
  await browser.close()
}
