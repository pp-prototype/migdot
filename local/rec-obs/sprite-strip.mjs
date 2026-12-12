// Turns an animated GIF into the journal style's sprite strip: every frame side by side in one PNG.
// Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> [--height 288] [--out strip.png]
// Frames are trimmed to the transparent margin they all share, then scaled to --height (twice the 144px the overlay
// draws, for sharpness). Without --out the strip goes to public/_rec-obs/styles/journal/assets/sprite-idle.png and the
// manifest's sprite entry gets frames, frameMs, frameWidth and frameHeight. With --out only that file is written,
// e.g. to try a reference animation without shipping it. The GIF should have a transparent background.
/* global ImageDecoder, OffscreenCanvas -- the decoding code runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const ASSETS = 'public/_rec-obs/styles/journal/assets'
const { values, positionals } = parseArgs({ allowPositionals: true, options: { height: { type: 'string', default: '288' }, out: { type: 'string' } } })
const [input] = positionals
const height = Number(values.height)
if (!input || !Number.isInteger(height) || height <= 0) {
  console.error('Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> [--height 288] [--out strip.png]')
  process.exit(1)
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  // ImageDecoder needs a secure context; serve an empty page on a made-up https origin.
  await page.route('https://sprite.invalid/', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('https://sprite.invalid/')
  const gif = await readFile(resolve(input))
  const strip = await page.evaluate(async ({ b64, height }) => {
    const decoder = new ImageDecoder({ data: Uint8Array.from(atob(b64), c => c.charCodeAt(0)), type: 'image/gif' })
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack.frameCount
    const frames = [], durations = []
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i })
      const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight)
      canvas.getContext('2d').drawImage(image, 0, 0)
      frames.push(canvas)
      durations.push(image.duration / 1000)
      image.close()
    }
    // The box every frame's visible pixels fit in, so the character does not jump between frames.
    const { width: w, height: h } = frames[0]
    let x0 = w, y0 = h, x1 = -1, y1 = -1
    for (const frame of frames) {
      const px = frame.getContext('2d').getImageData(0, 0, w, h).data
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      }
    }
    if (x1 < 0) throw new Error('every frame is transparent')
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1
    const frameHeight = Math.min(height, ch)
    const frameWidth = Math.round(cw * frameHeight / ch)
    const out = new OffscreenCanvas(frameWidth * count, frameHeight)
    const ctx = out.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    frames.forEach((frame, i) => ctx.drawImage(frame, x0, y0, cw, ch, i * frameWidth, 0, frameWidth, frameHeight))
    const bytes = new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { png: btoa(binary), frames: count, durations, frameWidth, frameHeight }
  }, { b64: gif.toString('base64'), height })

  const frameMs = Math.max(20, Math.round(strip.durations.reduce((a, b) => a + b, 0) / strip.frames))
  if (new Set(strip.durations).size > 1) console.warn(`Frame durations differ (${strip.durations.join(', ')} ms); using the average, ${frameMs} ms.`)
  const meta = { frames: strip.frames, frameMs, frameWidth: strip.frameWidth, frameHeight: strip.frameHeight }
  const out = resolve(values.out ?? `${ASSETS}/sprite-idle.png`)
  await writeFile(out, Buffer.from(strip.png, 'base64'))
  console.log(out, meta)

  if (!values.out) {
    const path = resolve(ASSETS, 'manifest.json')
    const manifest = JSON.parse(await readFile(path, 'utf8'))
    const entry = manifest.assets.find(asset => asset.id === 'sprite')
    if (!entry) throw new Error('the manifest has no sprite entry')
    Object.assign(entry, { source: input.replaceAll('\\', '/'), ...meta, status: 'final' })
    await writeFile(path, JSON.stringify(manifest, null, 2) + '\n')
    console.log('Updated', path)
  }
} finally {
  await browser.close()
}
