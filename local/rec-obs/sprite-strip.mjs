// Adds an animated GIF to the REC-OBS sprite catalog (public/_rec-obs/sprites/), which the MIG DOT editor lists as
// character choices and the overlay plays from.
// Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> --id <id> [--name <shown name>] [--height 288]
//        node local/rec-obs/sprite-strip.mjs <animation.gif> --out strip.png   (just write a strip, no catalog)
// Frames are trimmed to the transparent margin they all share, scaled to --height (twice the 144px the overlay draws,
// for sharpness) and laid side by side in <id>.png. catalog.json gets the entry with frames, frameMs, frameWidth and
// frameHeight; running it again with the same id replaces that entry. The GIF should have a transparent background.
/* global ImageDecoder, OffscreenCanvas -- the decoding code runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'

const SPRITES = 'public/_rec-obs/sprites'
const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  id: { type: 'string' }, name: { type: 'string' }, height: { type: 'string', default: '288' }, out: { type: 'string' },
} })
const [input] = positionals
const height = Number(values.height)
// The id goes into the DB, a file name and a URL: keep it to what rec_obs_overlays_sprite_check allows.
const idOk = values.id === undefined || /^[a-z0-9-]{1,40}$/.test(values.id)
if (!input || !Number.isInteger(height) || height <= 0 || !idOk || (!values.id && !values.out)) {
  console.error('Usage: node local/rec-obs/sprite-strip.mjs <animation.gif> --id <a-z0-9-> [--name <shown name>] [--height 288]')
  console.error('       node local/rec-obs/sprite-strip.mjs <animation.gif> --out strip.png')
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
