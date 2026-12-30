/* global URL, console, document, Image, Buffer, process */
// Cuts the Meta Wallet asset pack into 9-slice parts for the card terminal.
// Run: node scripts/meta-wallet-assets.mjs <unzipped meta_wallet_asset_pack_v1 folder> [png-preview-folder]
//   → public/meta-wallet/{shell,lcd,keybed,computer}.webp, keys/{ivory,red,yellow,green}-{up,down}.webp, sfx/*.wav
// computer.webp is the CRT for the records: the whole body at 1086 wide; its screen is placed by the manifest's crt percent.
// The four sounds are written at 0.35 of the pack's level (16-bit PCM samples scaled, rounded, clamped), so the
// page needs no volume code: iOS ignores HTMLMediaElement.volume.
// The pack itself stays out of the repo (art/ is not committed).
//
// Values for terminal.module.css (output image pixels):
//   body fill colour   #e2cdac (centre of the plain beige frame)
//   border-image-slice (top right bottom left): shell 56 50 63 50 · lcd 16 · keybed 12 · keycaps 24 24 34 24 (up and down)
//   Output sizes: shell 1086×362, lcd 607×226, keybed 363×225, keycaps 160 wide (up 155-156, down 147-148 high).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [packDir, previewDir] = process.argv.slice(2)
if (!packDir) throw new Error('usage: node scripts/meta-wallet-assets.mjs <asset pack folder> [png-preview-folder]')
const out = new URL('../public/meta-wallet/', import.meta.url).pathname
const readPng = path => 'data:image/png;base64,' + readFileSync(join(packDir, path)).toString('base64')
const manifest = JSON.parse(readFileSync(join(packDir, 'asset_manifest.json'), 'utf8'))

// Source crops in terminal_body.png pixels [x, y, w, h] (recess outer edge incl. dark rim), scaled by 0.5.
const BODY_WIDTH = 1086
const parts = {
  lcd: [103, 125, 1214, 452],
  keybed: [1342, 125, 726, 450],
}
// Patches of plain beige frame (no recess, no slot) averaged for the body fill colour: [x, y, w, h].
const fillPatches = [[300, 106, 800, 14], [1500, 106, 400, 14], [1314, 200, 18, 300]]
const KEY_WIDTH = 160
const keyFrames = Object.entries(manifest.images.keycaps_sheet.frames).map(([name, { rect_px }]) => [name.replace('_', '-'), rect_px])
// border-image-slice per part in output pixels: top right bottom left.
const slices = { shell: [56, 50, 63, 50], lcd: [16, 16, 16, 16], keybed: [12, 12, 12, 12], keys: [24, 24, 34, 24] }

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const result = await page.evaluate(async ({ body, sheet, computer, parts, bodyWidth, fillPatches, keyFrames, keyWidth }) => {
  const load = async src => { const img = new Image(); img.src = src; await img.decode(); return img }
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  const smooth = g => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; return g }
  const webp = c => c.toDataURL('image/webp', 0.9)
  const bodyImg = await load(body), sheetImg = await load(sheet)
  const files = {}
  // shell: whole body, same aspect, 1086 wide
  const sh = canvasOf(bodyWidth, Math.round(bodyImg.height * bodyWidth / bodyImg.width))
  smooth(sh.getContext('2d')).drawImage(bodyImg, 0, 0, sh.width, sh.height)
  files.shell = webp(sh)
  const computerImg = await load(computer)
  const cm = canvasOf(bodyWidth, Math.round(computerImg.height * bodyWidth / computerImg.width))
  smooth(cm.getContext('2d')).drawImage(computerImg, 0, 0, cm.width, cm.height)
  files.computer = webp(cm)
  for (const [name, [x, y, w, h]] of Object.entries(parts)) {
    const c = canvasOf(Math.round(w / 2), Math.round(h / 2))
    smooth(c.getContext('2d')).drawImage(bodyImg, x, y, w, h, 0, 0, c.width, c.height)
    files[name] = webp(c)
  }
  // body fill colour
  const full = canvasOf(bodyImg.width, bodyImg.height), fg = full.getContext('2d'); fg.drawImage(bodyImg, 0, 0)
  const sum = [0, 0, 0]; let count = 0
  for (const [x, y, w, h] of fillPatches) {
    const d = fg.getImageData(x, y, w, h).data
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 200) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; count++ }
  }
  const fill = '#' + sum.map(v => Math.round(v / count).toString(16).padStart(2, '0')).join('')
  // keycaps: tight rect, alpha < 200 → 0, keep only the biggest solid blob, then scale to keyWidth
  for (const [name, [x, y, w, h]] of keyFrames) {
    const c = canvasOf(w, h), g = c.getContext('2d')
    g.drawImage(sheetImg, x, y, w, h, 0, 0, w, h)
    const im = g.getImageData(0, 0, w, h), d = im.data
    const label = new Int32Array(w * h), sizes = [0]
    for (let s = 0; s < w * h; s++) {
      if (label[s] || d[s * 4 + 3] < 200) continue
      const id = sizes.length; sizes.push(0); const stack = [s]; label[s] = id
      while (stack.length) {
        const p = stack.pop(); sizes[id]++
        const px = p % w, py = (p - px) / w
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + a, ny = py + b
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const n = ny * w + nx
          if (!label[n] && d[n * 4 + 3] >= 200) { label[n] = id; stack.push(n) }
        }
      }
    }
    const keep = sizes.indexOf(Math.max(...sizes.slice(1)))
    for (let p = 0; p < w * h; p++) if (label[p] !== keep) d.fill(0, p * 4, p * 4 + 4); else d[p * 4 + 3] = 255
    g.putImageData(im, 0, 0)
    const o = canvasOf(keyWidth, Math.round(h * keyWidth / w))
    smooth(o.getContext('2d')).drawImage(c, 0, 0, o.width, o.height)
    files['keys/' + name] = webp(o)
  }
  return { files, fill }
}, { body: readPng('assets/terminal_body.png'), sheet: readPng('assets/keycaps_sheet.png'), computer: readPng('assets/computer_body.png'), parts, bodyWidth: BODY_WIDTH, fillPatches, keyFrames, keyWidth: KEY_WIDTH })
await browser.close()

mkdirSync(join(out, 'keys'), { recursive: true })
mkdirSync(join(out, 'sfx'), { recursive: true })
if (previewDir) mkdirSync(previewDir, { recursive: true })
for (const [name, url] of Object.entries(result.files)) {
  writeFileSync(join(out, `${name}.webp`), Buffer.from(url.split(',')[1], 'base64'))
  console.log(`${name}.webp`)
}
const SFX_GAIN = 0.35
function scaleWav(buf) {
  const wav = Buffer.from(buf)
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV file')
  let at = 12, bits = 0
  while (at + 8 <= wav.length) {
    const id = wav.toString('ascii', at, at + 4), size = wav.readUInt32LE(at + 4)
    if (id === 'fmt ') { if (wav.readUInt16LE(at + 8) !== 1) throw new Error('WAV is not PCM'); bits = wav.readUInt16LE(at + 22) }
    if (id === 'data') {
      if (bits !== 16) throw new Error('WAV is not 16-bit')
      const end = Math.min(at + 8 + size, wav.length)
      for (let i = at + 8; i + 2 <= end; i += 2) wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(wav.readInt16LE(i) * SFX_GAIN))), i)
      return wav
    }
    at += 8 + size + (size & 1)
  }
  throw new Error('WAV has no data chunk')
}
for (const name of ['key_click', 'scan_confirm', 'receipt_print', 'call_button', 'crt_boot']) writeFileSync(join(out, 'sfx', `${name}.wav`), scaleWav(readFileSync(join(packDir, 'assets/sfx', `${name}.wav`))))
console.log(`body fill ${result.fill}`)
for (const [name, v] of Object.entries(slices)) console.log(`slice ${name}: ${v.join(' ')}`)

if (previewDir) {
  const b2 = await chromium.launch({ channel: 'chrome' })
  const p2 = await b2.newPage()
  for (const [name, url] of Object.entries(result.files)) {
    const png = await p2.evaluate(async src => {
      const img = new Image(); img.src = src; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const g = c.getContext('2d'); g.fillStyle = '#0aa'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0)
      return c.toDataURL('image/png')
    }, url)
    writeFileSync(join(previewDir, name.replace('/', '-') + '.png'), Buffer.from(png.split(',')[1], 'base64'))
  }
  await b2.close()
}
