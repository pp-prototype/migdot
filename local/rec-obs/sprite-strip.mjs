// Adds a character animation to the REC-OBS sprite catalog (public/_rec-obs/sprites/), which the MIG DOT editor lists as
// character choices and the overlay plays from. The input is an animated GIF or a sprite sheet PNG laid out on a grid.
// Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> --id <id> [--name <shown name>] [--height 288]
//        node local/rec-obs/sprite-strip.mjs <sheet.png> --grid 5x2 --frame-ms 120 --id <id> [--frames 10] [--no-align]
//        add --out strip.png instead of --id to just write a strip, without touching the catalog
//        add --pingpong for a one-way motion (walk in, shoot, stop): frames play forward, then back in reverse order
// A sheet is read row by row; --frames drops empty cells at the end. Generated sheets rarely place the character at the
// same spot in every cell, so each frame is shifted sideways to where its silhouette best overlaps the first frame
// (rows already share a baseline; --no-align keeps the cells as they are). Near-invisible pixels (alpha 8 or less, the
// coloured fringe that background removal leaves) are cleared. Frames are then trimmed to the margin they all share,
// scaled to --height (twice the 144px the overlay draws, for sharpness) and laid side by side in <id>.png.
// catalog.json gets the entry with frames, frameMs, frameWidth and frameHeight; running it again with the same id
// replaces that entry and keeps fields the script does not write, such as a note. Inputs need a transparent background.
/* global ImageDecoder, OffscreenCanvas, createImageBitmap -- the decoding code runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const SPRITES = 'public/_rec-obs/sprites'
const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  id: { type: 'string' }, name: { type: 'string' }, height: { type: 'string', default: '288' }, out: { type: 'string' },
  grid: { type: 'string' }, 'frame-ms': { type: 'string' }, frames: { type: 'string' }, 'no-align': { type: 'boolean', default: false },
  pingpong: { type: 'boolean', default: false },
} })
const [input] = positionals
const height = Number(values.height)
const sheet = input && extname(input).toLowerCase() === '.png'
const [cols, rows] = (values.grid ?? '').split('x').map(Number)
const frameMs = Number(values['frame-ms'])
const wanted = values.frames === undefined ? cols * rows : Number(values.frames)
const whole = n => Number.isInteger(n) && n > 0
// The id goes into the DB, a file name and a URL: keep it to what rec_obs_overlays_sprite_check allows.
const idOk = values.id === undefined || /^[a-z0-9-]{1,40}$/.test(values.id)
const sheetOk = !sheet || (whole(cols) && whole(rows) && whole(frameMs) && whole(wanted) && wanted <= cols * rows)
if (!input || !whole(height) || !idOk || !sheetOk || (!values.id && !values.out)) {
  console.error('Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> --id <a-z0-9-> [--name <shown name>] [--height 288]')
  console.error('       node local/rec-obs/sprite-strip.mjs <sheet.png> --grid <cols>x<rows> --frame-ms <ms> --id <a-z0-9-> [--frames <n>] [--no-align]')
  console.error('       either form with --out strip.png instead of --id writes only the strip')
  process.exit(1)
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  // ImageDecoder needs a secure context; serve an empty page on a made-up https origin.
  await page.route('https://sprite.invalid/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('https://sprite.invalid/')
  const bytes = await readFile(resolve(input))
  const strip = await page.evaluate(async ({ b64, height, sheet, cols, rows, frameMs, wanted, align, pingpong }) => {
    const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    let frames = []
    const durations = []
    if (sheet) {
      const image = await createImageBitmap(new Blob([data], { type: 'image/png' }))
      const w = Math.floor(image.width / cols), h = Math.floor(image.height / rows)
      for (let i = 0; i < wanted; i++) {
        const canvas = new OffscreenCanvas(w, h)
        canvas.getContext('2d').drawImage(image, Math.round((i % cols) * image.width / cols), Math.round(Math.floor(i / cols) * image.height / rows), w, h, 0, 0, w, h)
        frames.push(canvas)
        durations.push(frameMs)
      }
    } else {
      const decoder = new ImageDecoder({ data, type: 'image/gif' })
      await decoder.tracks.ready
      for (let i = 0; i < decoder.tracks.selectedTrack.frameCount; i++) {
        const { image } = await decoder.decode({ frameIndex: i })
        const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight)
        canvas.getContext('2d').drawImage(image, 0, 0)
        frames.push(canvas)
        durations.push(image.duration / 1000)
        image.close()
      }
    }
    const { width: w, height: h } = frames[0]
    // Clear the near-invisible fringe so it neither widens the trim nor bleeds colour into the scaled edges.
    for (const frame of frames) {
      const ctx = frame.getContext('2d'), pixels = ctx.getImageData(0, 0, w, h)
      for (let i = 3; i < pixels.data.length; i += 4) if (pixels.data[i] <= 8) pixels.data[i] = 0
      ctx.putImageData(pixels, 0, 0)
    }

    // Sheets: slide each frame sideways onto the first one. Masks are sampled every second pixel to keep this quick.
    const shifts = frames.map(() => 0)
    if (sheet && align) {
      const step = 2, mw = Math.ceil(w / step), mh = Math.ceil(h / step), reach = Math.round(w / 6 / step)
      const mask = frame => {
        const px = frame.getContext('2d').getImageData(0, 0, w, h).data, m = new Uint8Array(mw * mh)
        for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) m[y * mw + x] = px[((y * step) * w + x * step) * 4 + 3] > 128 ? 1 : 0
        return m
      }
      const first = mask(frames[0])
      for (let i = 1; i < frames.length; i++) {
        const m = mask(frames[i])
        let best = 0, bestScore = -1
        for (let s = -reach; s <= reach; s++) {
          let score = 0
          for (let y = 0; y < mh; y++) for (let x = Math.max(0, -s); x < Math.min(mw, mw - s); x++) score += first[y * mw + x] & m[y * mw + x + s]
          if (score > bestScore) { bestScore = score; best = s }
        }
        shifts[i] = -best * step
      }
      const pad = Math.max(...shifts.map(Math.abs))
      frames = frames.map((frame, i) => {
        const canvas = new OffscreenCanvas(w + 2 * pad, h)
        canvas.getContext('2d').drawImage(frame, pad + shifts[i], 0)
        return canvas
      })
    }

    // The box every frame's visible pixels fit in, so the character does not jump between frames.
    const fw = frames[0].width
    let x0 = fw, y0 = h, x1 = -1, y1 = -1
    for (const frame of frames) {
      const px = frame.getContext('2d').getImageData(0, 0, fw, h).data
      for (let y = 0; y < h; y++) for (let x = 0; x < fw; x++) {
        if (px[(y * fw + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      }
    }
    if (x1 < 0) throw new Error('every frame is transparent')
    // Ping-pong: 1..n then n-1..2, so the loop runs back to the start without showing either end twice.
    if (pingpong) for (let i = frames.length - 2; i > 0; i--) { frames.push(frames[i]); durations.push(durations[i]) }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1
    const frameHeight = Math.min(height, ch)
    const frameWidth = Math.round(cw * frameHeight / ch)
    const out = new OffscreenCanvas(frameWidth * frames.length, frameHeight)
    const ctx = out.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    frames.forEach((frame, i) => ctx.drawImage(frame, x0, y0, cw, ch, i * frameWidth, 0, frameWidth, frameHeight))
    const png = new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let binary = ''
    for (let i = 0; i < png.length; i += 0x8000) binary += String.fromCharCode(...png.subarray(i, i + 0x8000))
    return { png: btoa(binary), frames: frames.length, durations, shifts, frameWidth, frameHeight }
  }, { b64: bytes.toString('base64'), height, sheet, cols, rows, frameMs, wanted, align: !values['no-align'], pingpong: values.pingpong })

  const ms = Math.max(20, Math.round(strip.durations.reduce((a, b) => a + b, 0) / strip.frames))
  if (new Set(strip.durations).size > 1) console.warn(`Frame durations differ (${strip.durations.join(', ')} ms); using the average, ${ms} ms.`)
  if (sheet && !values['no-align']) console.log('Sideways shift per frame (px):', strip.shifts.join(', '))
  const meta = { frames: strip.frames, frameMs: ms, frameWidth: strip.frameWidth, frameHeight: strip.frameHeight }
  const out = resolve(values.out ?? `${SPRITES}/${values.id}.png`)
  await writeFile(out, Buffer.from(strip.png, 'base64'))
  console.log(out, meta)

  if (!values.out) {
    const path = resolve(SPRITES, 'catalog.json')
    const catalog = await readFile(path, 'utf8').then(JSON.parse, () => ({ sprites: [] }))
    const old = catalog.sprites.find(sprite => sprite.id === values.id)
    // Replacing keeps fields the script does not write, such as a note on where the character may be used.
    const entry = { ...old, id: values.id, name: values.name ?? old?.name ?? values.id, file: `${values.id}.png`, source: input.replaceAll('\\', '/'), ...meta }
    catalog.sprites = old ? catalog.sprites.map(sprite => sprite === old ? entry : sprite) : [...catalog.sprites, entry]
    await writeFile(path, JSON.stringify(catalog, null, 2) + '\n')
    console.log(old ? 'Replaced' : 'Added', values.id, 'in', path)
  }
} finally {
  await browser.close()
}
