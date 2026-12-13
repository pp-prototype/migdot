// Cuts pieces out of concept images for REC-OBS style assets. Used by journal-art.mjs and fancy-art.mjs.
// cut() runs inside a Chrome page: rect pieces are copied as they are; sticker pieces lose the background outside their
// white die-cut outline; sheet pieces lose a near-white sheet background up to the grey edge around each outline.
/* global Image, document -- the cutting code runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

// cutout pieces are stickers whose body has large white areas (white clothes) or effects painted across the outline:
// everything the background fill cannot reach is kept, white included, then thin bridges to neighbouring panel borders
// are cut (erode px) and only the largest shape stays. neutral: the fill only crosses grey and black pixels, so it
// cannot follow a coloured slash arc or halftone into the body. close: outline gaps up to twice this are sealed.
// seeds: extra [x, y] background points (crop coordinates) for patches of background walled in by panel borders.
// clear: [x, y, w, h] rectangles (crop coordinates) made transparent at the end, for leftovers no rule catches.
export async function cut(page, png, [x, y, w, h], kind, { open = 'tblr', grow = 8, largest = false, neutral = false, erode = 3, close = 3, seeds = [], clear = [] } = {}) {
  return page.evaluate(async ({ url, x, y, w, h, kind, open, grow, largest, neutral, erode, close, seeds, clear }) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
    if (kind === 'sheet') {
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data
      const n = w * h
      const R = 2
      // Barrier: anything darker than the background, grown by R so the fill cannot slip through a faint gap in the edge.
      const dark = p => Math.min(px[p * 4], px[p * 4 + 1], px[p * 4 + 2]) < 240
      const wall = new Uint8Array(n)
      for (let p = 0; p < n; p++) if (dark(p)) {
        const cx = p % w, cy = (p - cx) / w
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          if (cx + dx >= 0 && cx + dx < w && cy + dy >= 0 && cy + dy < h) wall[(cy + dy) * w + cx + dx] = 1
        }
      }
      const bg = new Uint8Array(n), stack = []
      if (open.includes('t')) for (let i = 0; i < w; i++) stack.push(i)
      if (open.includes('b')) for (let i = 0; i < w; i++) stack.push((h - 1) * w + i)
      if (open.includes('l')) for (let j = 0; j < h; j++) stack.push(j * w)
      if (open.includes('r')) for (let j = 0; j < h; j++) stack.push(j * w + w - 1)
      while (stack.length) {
        const p = stack.pop()
        if (bg[p] || wall[p]) continue
        bg[p] = 1
        const cx = p % w
        if (cx > 0) stack.push(p - 1)
        if (cx < w - 1) stack.push(p + 1)
        if (p >= w) stack.push(p - w)
        if (p < n - w) stack.push(p + w)
      }
      // The grown ring outside the grey edge is still background colour: clear light pixels within R of the background.
      const nearBg = p => {
        const cx = p % w, cy = (p - cx) / w
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const x2 = cx + dx, y2 = cy + dy
          if (x2 >= 0 && x2 < w && y2 >= 0 && y2 < h && bg[y2 * w + x2]) return true
        }
        return false
      }
      for (let p = 0; p < n; p++) if (bg[p] || (!dark(p) && nearBg(p))) px[p * 4 + 3] = 0
      // Neighbouring stickers' bounding boxes overlap by a few pixels: keep only the largest shape.
      const part = new Int32Array(n), sizes = [0]
      for (let s0 = 0; s0 < n; s0++) {
        if (part[s0] || !px[s0 * 4 + 3]) continue
        const id = sizes.length, todo = [s0]
        part[s0] = id
        let size = 0
        while (todo.length) {
          const p = todo.pop()
          size++
          const cx = p % w
          for (const q of [cx > 0 ? p - 1 : -1, cx < w - 1 ? p + 1 : -1, p - w, p + w]) {
            if (q >= 0 && q < n && !part[q] && px[q * 4 + 3]) { part[q] = id; todo.push(q) }
          }
        }
        sizes.push(size)
      }
      const keep = sizes.indexOf(Math.max(...sizes))
      for (let p = 0; p < n; p++) if (part[p] !== keep) px[p * 4 + 3] = 0
      ctx.putImageData(data, 0, 0)
    }
    if (kind === 'cutout') {
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data
      const n = w * h
      const white = p => { const i = p * 4, lo = Math.min(px[i], px[i + 1], px[i + 2]); return lo >= 225 && Math.max(px[i], px[i + 1], px[i + 2]) - lo <= 20 }
      const grey = p => { const i = p * 4; return Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) <= 28 }
      const step = (p, f) => {
        const cx = p % w
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x2 = cx + dx, q = p + dy * w + dx
          if ((dx || dy) && x2 >= 0 && x2 < w && q >= 0 && q < n) f(q, !dx || !dy)
        }
      }
      // An effect painted across the outline leaves a gap in it: walls are the outline thickened by close px, so the
      // fill cannot slip through a gap narrower than twice that. The background then grows back up to the outline.
      const toWhite = new Int32Array(n).fill(1 << 20), wq = []
      for (let p = 0; p < n; p++) if (white(p)) { toWhite[p] = 0; wq.push(p) }
      for (let k = 0; k < wq.length; k++) { const p = wq[k]; step(p, q => { if (toWhite[q] > toWhite[p] + 1) { toWhite[q] = toWhite[p] + 1; wq.push(q) } }) }
      const bg = new Uint8Array(n), stack = []
      if (open.includes('t')) for (let i = 0; i < w; i++) stack.push(i)
      if (open.includes('b')) for (let i = 0; i < w; i++) stack.push((h - 1) * w + i)
      if (open.includes('l')) for (let j = 0; j < h; j++) stack.push(j * w)
      if (open.includes('r')) for (let j = 0; j < h; j++) stack.push(j * w + w - 1)
      for (const [sx, sy] of seeds) stack.push(sy * w + sx)
      while (stack.length) {
        const p = stack.pop()
        if (bg[p] || toWhite[p] <= close || (neutral && !grey(p))) continue
        bg[p] = 1
        step(p, (q, side) => { if (side) stack.push(q) })
      }
      const back = new Int32Array(n).fill(-1), bq = []
      for (let p = 0; p < n; p++) if (bg[p]) { back[p] = 0; bq.push(p) }
      for (let k = 0; k < bq.length; k++) {
        const p = bq[k]
        if (back[p] > close) continue
        step(p, (q, side) => { if (side && back[q] < 0 && !white(q)) { back[q] = back[p] + 1; bg[q] = 1; bq.push(q) } })
      }
      // Distance to the background (chessboard), so eroding and growing back are one threshold each.
      const dist = new Int32Array(n).fill(1 << 20), queue = []
      // Open crop edges count as background too, so a strip of neighbouring panel along an open edge erodes away.
      for (let p = 0; p < n; p++) {
        const cx = p % w, cy = (p - cx) / w
        const edge = (open.includes('t') && cy === 0) || (open.includes('b') && cy === h - 1) || (open.includes('l') && cx === 0) || (open.includes('r') && cx === w - 1)
        if (bg[p] || edge) { dist[p] = bg[p] ? 0 : 1; queue.push(p) }
      }
      for (let k = 0; k < queue.length; k++) {
        const p = queue[k], cx = p % w
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x2 = cx + dx, q = p + dy * w + dx
          if ((dx || dy) && x2 >= 0 && x2 < w && q >= 0 && q < n && dist[q] > dist[p] + 1) { dist[q] = dist[p] + 1; queue.push(q) }
        }
      }
      const core = p => dist[p] > erode
      const seen = new Uint8Array(n)
      let best = []
      for (let s0 = 0; s0 < n; s0++) {
        if (!core(s0) || seen[s0]) continue
        const part = [s0]
        seen[s0] = 1
        for (let k = 0; k < part.length; k++) {
          const p = part[k], cx = p % w
          for (const q of [cx > 0 ? p - 1 : -1, cx < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && !seen[q] && core(q)) { seen[q] = 1; part.push(q) }
        }
        if (part.length > best.length) best = part
      }
      // Grow the kept core back by erode px over pixels the fill did not reach.
      const keep = new Int16Array(n).fill(-1), ring = []
      for (const p of best) { keep[p] = 0; ring.push(p) }
      for (let k = 0; k < ring.length; k++) {
        const p = ring[k], cx = p % w
        if (keep[p] > erode) continue
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x2 = cx + dx, q = p + dy * w + dx
          if ((dx || dy) && x2 >= 0 && x2 < w && q >= 0 && q < n && keep[q] < 0 && !bg[q]) { keep[q] = keep[p] + 1; ring.push(q) }
        }
      }
      for (let p = 0; p < n; p++) if (keep[p] < 0) px[p * 4 + 3] = 0
      for (const [cx, cy, cw, ch] of clear) for (let j = cy; j < cy + ch; j++) for (let i = cx; i < cx + cw; i++) px[(j * w + i) * 4 + 3] = 0
      ctx.putImageData(data, 0, 0)
    }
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
      // 2b. largest: a panel border next to the sticker can wall in a patch of panel; keep only the biggest body piece.
      if (largest) {
        const seen = new Uint8Array(n)
        let best = []
        for (let s0 = 0; s0 < n; s0++) {
          if (!body[s0] || seen[s0]) continue
          const part = [s0]
          seen[s0] = 1
          for (let k = 0; k < part.length; k++) for (const q of near(part[k], 4)) if (body[q] && !seen[q]) { seen[q] = 1; part.push(q) }
          if (part.length > best.length) best = part
        }
        body.fill(0)
        for (const q of best) body[q] = 1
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
  }, { url: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h, kind, open, grow, largest, neutral, erode, close, seeds, clear })
}

/** Cuts every [file, source, rect, kind, options] piece from `${srcDir}/${source}.png` into outDir. */
export async function cutAll(srcDir, outDir, pieces) {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const sources = {}
    for (const [file, source, rect, kind, options] of pieces) {
      sources[source] ??= await readFile(resolve(srcDir, `${source}.png`))
      const out = resolve(outDir, file)
      await writeFile(out, Buffer.from(await cut(page, sources[source], rect, kind, options), 'base64'))
      console.log(out)
    }
  } finally {
    await browser.close()
  }
}
