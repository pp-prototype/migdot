// Prepares 월하 요괴담's pictures from the character sheets in art/rec-obs/yokai/characters/
// (docs/documentations/rec-obs/yokai-concept-prompts.md, "캐릭터 시트"). Usage: node local/rec-obs/yokai-art.mjs
// Characters are painted on a flat green background without an outline, so they are chroma-keyed here instead of
// cut with art-cut.mjs: alpha comes from how much greener than red and blue a pixel is, green spill on the soft
// edges is pulled back, and the result is trimmed to the character and scaled to about twice its slot.
// Scenes (portrait, break) are plain rectangles, only scaled.
/* global Image, document -- prepare() runs inside the browser page */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const SRC = 'art/rec-obs/yokai/characters'
const OUT = 'public/_rec-obs/styles/yokai/assets'

// [file, source, [x, y, width, height] or null for the whole sheet, kind ('key' or 'rect'), output width or
//  [width, height], options]. grey: 'dark' paints the plate's flat #808080 cells near-black (the chat window).
//
// The 16:9 background plate (concepts/plate-wide.png, painted from the user's design play-5) drifts from the template:
// its game cell is 18,127 1275x700 instead of 21,111 1296x729 (1672px wide), and its side column is narrow. So it is
// cut into four pieces, each scaled to its own place in the 1920x1080 overlay (positions in style.css):
//   head 0,0 1512x128 · side column 1527,0 396x508 · chat window 1522,573 392x523 · foot 0,968 1512x112.
// No piece reaches the game (24,128 1488x837) and the chat window's dark cell holds the chat source.
const PIECES = [
  ['plate-head.png', '../concepts/plate-wide', [0, 0, 1305, 112], 'rect', [1512, 128]],
  ['plate-side.png', '../concepts/plate-wide', [1305, 0, 367, 470], 'rect', [396, 508]],
  ['plate-chat.png', '../concepts/plate-wide', [1305, 470, 367, 471], 'rect', [392, 523], { grey: 'dark' }],
  ['plate-foot.png', '../concepts/plate-wide', [0, 836, 1305, 105], 'rect', [1512, 112]],
  // The monk on the top bar's left end, cut flat through his fists so the face stays large in the 126px slot.
  ['chara-head.png', 'chara-head', [0, 0, 1672, 640], 'key', 700],
  // The shrine maiden resting her arms on the chat screen's top edge; the sheet's bottom edge is that line.
  ['chara-peek.png', 'chara-peek', null, 'key', 680],
  // The mascot swordsman on the bottom bar's right end, whole: the bar leaves it only 114px below the game.
  ['chara-foot.png', 'chara-foot', null, 'key', 480],
  ['scene-portrait.png', 'scene-portrait', null, 'rect', 900],
  ['break-scene.png', 'break-scene', null, 'rect', 1672],
]

async function prepare(page, png, rect, kind, width, { grey = '' } = {}) {
  return page.evaluate(async ({ url, rect, kind, width, grey }) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const [x, y, w, h] = rect ?? [0, 0, image.naturalWidth, image.naturalHeight]
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
    let box = [0, 0, w, h]
    if (grey === 'dark') {
      // Flat grey and its soft rim (grey-ish, mid-bright) become the chat window's near-black.
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data
      for (let p = 0; p < w * h; p++) {
        const r = px[p * 4], g = px[p * 4 + 1], b = px[p * 4 + 2]
        if (Math.max(r, g, b) - Math.min(r, g, b) < 14 && r > 70 && r < 160) { px[p * 4] = 10; px[p * 4 + 1] = 10; px[p * 4 + 2] = 16 }
      }
      ctx.putImageData(data, 0, 0)
    }
    if (kind === 'key') {
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data
      // key: how far green rises above the stronger of red and blue. Below LO the pixel is the character, above HI
      // it is the background, between them it is a soft edge.
      const LO = 28, HI = 72
      let minX = w, minY = h, maxX = -1, maxY = -1
      for (let p = 0; p < w * h; p++) {
        const r = px[p * 4], g = px[p * 4 + 1], b = px[p * 4 + 2]
        const key = g - Math.max(r, b)
        const alpha = key <= LO ? 1 : key >= HI ? 0 : (HI - key) / (HI - LO)
        if (key > 0) px[p * 4 + 1] = Math.max(r, b) + Math.min(key, 6)
        px[p * 4 + 3] = Math.round(alpha * 255)
        if (alpha > .5) {
          const cx = p % w, cy = (p - cx) / w
          if (cx < minX) minX = cx
          if (cx > maxX) maxX = cx
          if (cy < minY) minY = cy
          if (cy > maxY) maxY = cy
        }
      }
      ctx.putImageData(data, 0, 0)
      box = [minX, minY, maxX - minX + 1, maxY - minY + 1]
    }
    const out = document.createElement('canvas')
    if (Array.isArray(width)) [out.width, out.height] = width
    else {
      const scale = Math.min(1, width / box[2])
      out.width = Math.round(box[2] * scale)
      out.height = Math.round(box[3] * scale)
    }
    const octx = out.getContext('2d')
    octx.imageSmoothingQuality = 'high'
    octx.drawImage(canvas, box[0], box[1], box[2], box[3], 0, 0, out.width, out.height)
    return { data: out.toDataURL('image/png').split(',')[1], size: [out.width, out.height] }
  }, { url: `data:image/png;base64,${png.toString('base64')}`, rect, kind, width, grey })
}

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const [file, source, rect, kind, width, options] of PIECES) {
    const { data, size } = await prepare(page, await readFile(resolve(SRC, `${source}.png`)), rect, kind, width, options)
    await writeFile(resolve(OUT, file), Buffer.from(data, 'base64'))
    console.log(file, size.join('x'))
  }
} finally {
  await browser.close()
}
