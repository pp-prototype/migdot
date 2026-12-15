#!/usr/bin/env node
/* Draws the BREAK and AFK pixel art for every overlay style into public/_rec-obs/state/<style>-<state>.png.
 * One 40×40 drawing per state, recolored with each style's palette; the overlay scales it up with
 * image-rendering:pixelated. Node built-ins only. Run: npm run rec-obs:art
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { deflateSync } from 'node:zlib'
import { STYLES } from './core.mjs'

const SIZE = 40
const OUT = new URL('../../public/_rec-obs/state/', import.meta.url)

/** Colors per style. steam must stand out on that style's BREAK/AFK background. */
export const PALETTES = {
  journal: { outline: '#2b3038', body: '#f4f6f8', shade: '#a9b8c9', light: '#ffffff', accent: '#e0473b', liquid: '#7a5034', steam: '#ffffff', dark: '#7d8ea3', metal: '#2f7fd0' },
  tape: { outline: '#000000', body: '#efe7d4', shade: '#bcae93', light: '#ffffff', accent: '#ff3b30', liquid: '#3b2a1e', steam: '#f4f2ea', dark: '#2a2a2e', metal: '#ffa630' },
  mmo: { outline: '#120d06', body: '#d2ad62', shade: '#7a5a2c', light: '#ffd75e', accent: '#ff9b3d', liquid: '#2b1e0e', steam: '#f2efe6', dark: '#8a6a3a', metal: '#9fd8ff' },
  lab: { outline: '#1c2b45', body: '#fbfaf5', shade: '#c5d0dc', light: '#ffffff', accent: '#c23b2b', liquid: '#55657d', steam: '#55657d', dark: '#1c2b45', metal: '#ffe55c' },
  rts: { outline: '#05080a', body: '#35a85a', shade: '#1d5a33', light: '#5dff86', accent: '#ffc23d', liquid: '#03120a', steam: '#5dff86', dark: '#56646c', metal: '#6fd8ff' },
  dot: { outline: '#4a2410', body: '#d68b3f', shade: '#9b5a25', light: '#f5b36a', accent: '#e2483d', liquid: '#4a2410', steam: '#fde7b0', dark: '#8a4a1e', metal: '#5bbf3a' },
  fancy: { outline: '#0d0d12', body: '#f6f6f0', shade: '#9a9aa8', light: '#ffffff', accent: '#ff3e8a', liquid: '#17171f', steam: '#d4ff2a', dark: '#6a6a80', metal: '#3ad6ff' },
  yokai: { outline: '#120c10', body: '#e9dcc0', shade: '#a8916a', light: '#fff4dc', accent: '#c8323a', liquid: '#4a6b3a', steam: '#7fd4ff', dark: '#5a4636', metal: '#d8a740' },
}

/** A grid of palette names; null is transparent. Pixels marked soft get no outline (steam). */
function canvas() {
  const px = Array.from({ length: SIZE }, () => Array(SIZE).fill(null))
  const soft = new Set()
  const set = (x, y, c, isSoft = false) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return
    px[y][x] = c
    if (isSoft) soft.add(y * SIZE + x); else soft.delete(y * SIZE + x)
  }
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c) }
  const pattern = (x0, y0, rows, c) => rows.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch !== '.') set(x0 + dx, y0 + dy, c) }))
  /** Rings every solid shape with the outline color, like hand-drawn sprites. */
  const outline = () => {
    const solid = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && px[y][x] && px[y][x] !== 'outline' && !soft.has(y * SIZE + x)
    const ring = []
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (px[y][x] && !soft.has(y * SIZE + x)) continue
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) ring.push([x, y])
    }
    for (const [x, y] of ring) set(x, y, 'outline')
  }
  return { px, set, rect, pattern, outline }
}

/** BREAK: a steaming mug on a saucer. */
function drawBreak() {
  const c = canvas()
  // Saucer
  c.rect(5, 34, 34, 34, 'light'); c.rect(5, 35, 34, 35, 'shade'); c.rect(9, 36, 30, 36, 'dark')
  // Handle (drawn before the body so the body overlaps its left edge)
  c.rect(29, 19, 35, 30, 'body'); c.rect(29, 22, 32, 27, null); c.rect(35, 20, 35, 29, 'shade')
  c.set(35, 19, null); c.set(35, 30, null)
  // Body with light left edge and shaded right side
  c.rect(9, 18, 30, 33, 'body'); c.rect(9, 18, 10, 32, 'light'); c.rect(26, 18, 30, 33, 'shade'); c.rect(9, 33, 30, 33, 'shade')
  // Rim and coffee
  c.rect(9, 15, 30, 17, 'light'); c.rect(11, 16, 28, 16, 'liquid'); c.rect(11, 15, 28, 15, 'shade')
  // Heart badge
  c.pattern(16, 22, ['.AA.AA.', 'AAAAAAA', 'AAAAAAA', '.AAAAA.', '..AAA..', '...A...'], 'accent')
  c.outline()
  // Steam: three soft wisps, no outline
  for (const [x0, phase] of [[13, 0], [19, 2], [25, 4]]) {
    for (let y = 2; y <= 12; y++) {
      const x = x0 + Math.round(Math.sin((y + phase) * 0.75) * 1.4)
      c.set(x, y, 'steam', true); if (y > 4 && y < 11) c.set(x + 1, y, 'steam', true)
    }
  }
  return c.px
}

/** AFK: an empty gaming chair with the controller left on the seat. */
function drawAfk() {
  const c = canvas()
  // Wheels and star base
  for (const x of [7, 18, 30]) c.rect(x, 35, x + 2, 36, 'dark')
  c.rect(9, 33, 30, 33, 'dark'); c.rect(7, 34, 32, 34, 'dark')
  // Gas post
  c.rect(18, 27, 21, 32, 'dark'); c.rect(19, 27, 19, 32, 'shade')
  // Backrest with racing stripes and rounded top
  c.rect(12, 3, 27, 21, 'body')
  for (const [x, y] of [[12, 3], [13, 3], [12, 4], [27, 3], [26, 3], [27, 4]]) c.set(x, y, null)
  c.rect(13, 5, 13, 20, 'light'); c.rect(26, 4, 27, 21, 'shade')
  c.rect(17, 4, 18, 21, 'accent'); c.rect(21, 4, 22, 21, 'accent')
  // Armrests
  c.rect(5, 18, 10, 19, 'dark'); c.rect(7, 20, 8, 24, 'dark')
  c.rect(29, 18, 34, 19, 'dark'); c.rect(31, 20, 32, 24, 'dark')
  // Seat
  c.rect(8, 22, 31, 26, 'body'); c.rect(8, 22, 31, 22, 'light'); c.rect(8, 26, 31, 26, 'shade'); c.rect(28, 23, 31, 25, 'shade')
  c.outline()
  // Controller resting on the seat, outlined by hand because it sits on the chair
  c.pattern(13, 18, ['.OOOOOOOOOOOO.', 'OMMMMMMMMMMMMO', 'OMMMMMMMMMMMMO', 'OMMMMOOOOMMMMO', '.OOOO....OOOO.'], 'outline')
  c.pattern(13, 18, ['..............', '.MMMMMMMMMMMM.', '.MMMMMMMMMMMM.', '.MMMM....MMMM.'], 'metal')
  c.pattern(15, 19, ['.D.', 'DDD', '.D.'], 'dark')
  c.set(23, 19, 'accent'); c.set(24, 20, 'accent'); c.set(22, 20, 'light')
  return c.px
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function crc32(buffer) { let c = 0xffffffff; for (const byte of buffer) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}
/** Encodes the drawing as an RGBA PNG. */
export function png(pixels, palette) {
  const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1))
  pixels.forEach((row, y) => row.forEach((name, x) => {
    if (!name) return
    const hex = palette[name]
    const at = y * (SIZE * 4 + 1) + 1 + x * 4
    raw[at] = parseInt(hex.slice(1, 3), 16); raw[at + 1] = parseInt(hex.slice(3, 5), 16); raw[at + 2] = parseInt(hex.slice(5, 7), 16); raw[at + 3] = 255
  }))
  const header = Buffer.alloc(13)
  header.writeUInt32BE(SIZE, 0); header.writeUInt32BE(SIZE, 4); header.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

export const DRAWINGS = { break: drawBreak, afk: drawAfk }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await mkdir(OUT, { recursive: true })
  for (const style of STYLES) {
    for (const [state, draw] of Object.entries(DRAWINGS)) {
      await writeFile(new URL(`${style}-${state}.png`, OUT), png(draw(), PALETTES[style]))
    }
  }
  console.log(`REC-OBS 상태 그림 ${STYLES.length * 2}장을 public/_rec-obs/state/에 만들었습니다.`)
}
