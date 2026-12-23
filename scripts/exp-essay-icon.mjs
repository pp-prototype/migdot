/* global URL, console, Buffer */
// Draws exp=essay's 32×32 pixel-art icon: a game controller over an open notebook, with experience sparkles.
// Run: node scripts/exp-essay-icon.mjs → art/icons/exp-essay.png, then node scripts/app-art.mjs makes the icon sizes.
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const N = 32
const colours = {
  bg: '5b3f86', ink: '1d1430', paper: 'efe6d2', shade: 'cdbfa3', line: '8c7bb0', cover: 'a0643e',
  body: '3d4258', shine: '5d6580', gold: 'f3bd5f', red: 'e0524a', blue: '4aa3df', green: '5bc07a', glow: 'fff6dc',
}
const grid = Array.from({ length: N }, () => Array(N).fill('bg'))
const set = (x, y, colour) => { if (x >= 0 && y >= 0 && x < N && y < N) grid[y][x] = colour }
const rect = (x0, y0, x1, y1, colour) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, colour) }
/** A shape as a set of "x,y" keys, so its outline can be traced around it. */
const shape = (cells) => new Set(cells.map(([x, y]) => `${x},${y}`))
const cellsOf = (x0, y0, x1, y1, cut = []) => {
  const out = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!cut.some(([cx, cy]) => cx === x && cy === y)) out.push([x, y])
  return out
}
/** One-pixel ink outline on every cell next to the shape (four neighbours), the usual pixel-art edge. */
const outline = (mask) => {
  for (const key of mask) {
    const [x, y] = key.split(',').map(Number)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!mask.has(`${x + dx},${y + dy}`)) set(x + dx, y + dy, 'ink')
  }
}

// Open notebook: two pages with a gutter, raised outer corners cut, a brown cover edge underneath.
const book = cellsOf(4, 15, 27, 26, [[4, 15], [27, 15], [15, 15], [16, 15]])
for (const [x, y] of book) set(x, y, 'paper')
rect(15, 16, 16, 25, 'shade')
rect(4, 26, 27, 26, 'cover')
for (const [y, left, right] of [[18, 13, 25], [20, 12, 24], [22, 13, 22], [24, 10, 25]]) { rect(6, y, left, y, 'line'); rect(18, y, right, y, 'line') }
outline(shape(book))

// Controller floating above the pages: rounded body, two grips, d-pad on the left, four buttons on the right.
const pad = cellsOf(9, 6, 22, 12, [[9, 6], [22, 6], [13, 11], [14, 11], [15, 11], [16, 11], [17, 11], [18, 11], [13, 12], [14, 12], [15, 12], [16, 12], [17, 12], [18, 12], [9, 12], [22, 12]])
for (const [x, y] of pad) set(x, y, 'body')
rect(10, 6, 21, 6, 'shine')
for (const [x, y] of [[11, 7], [10, 8], [11, 8], [12, 8], [11, 9]]) set(x, y, 'ink')
set(15, 8, 'shine'); set(16, 8, 'shine')
set(20, 7, 'gold'); set(21, 8, 'red'); set(19, 8, 'blue'); set(20, 9, 'green')
outline(shape(pad))

// Experience sparkles: a big four-point star top right, a small one top left.
for (const [x, y] of [[26, 1], [26, 2], [26, 4], [26, 5], [24, 3], [25, 3], [27, 3], [28, 3]]) set(x, y, 'gold')
set(26, 3, 'glow')
for (const [x, y] of [[5, 7], [4, 8], [6, 8], [5, 9]]) set(x, y, 'gold')
set(5, 8, 'glow')

// Minimal PNG writer: 8-bit RGBA, no filtering.
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii')
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, tail])
}
const raw = Buffer.alloc(N * (N * 4 + 1))
grid.forEach((row, y) => row.forEach((name, x) => {
  const hex = colours[name], at = y * (N * 4 + 1) + 1 + x * 4
  raw[at] = parseInt(hex.slice(0, 2), 16); raw[at + 1] = parseInt(hex.slice(2, 4), 16); raw[at + 2] = parseInt(hex.slice(4, 6), 16); raw[at + 3] = 255
}))
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
writeFileSync(new URL('../art/icons/exp-essay.png', import.meta.url), png)
console.log('Wrote art/icons/exp-essay.png (32×32)')
