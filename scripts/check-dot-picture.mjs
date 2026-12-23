// Checks a month picture for 오늘의 점 against docs/development/mig-dot/dot-pictures.md and prints its `pieces`.
// Usage: npm run dots:picture -- <image.png> [grid=6] [pieces=30]
// The image is decoded in Chrome (Playwright) so no image library is needed.
/* global Image, document -- used inside page.evaluate, which runs in the browser */
import { chromium } from '@playwright/test'
import console from 'node:console'
import process from 'node:process'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'

const [file, gridArg = '6', piecesArg = '30'] = process.argv.slice(2)
if (!file) {
  console.error('Usage: npm run dots:picture -- <image.png> [grid=6] [pieces=30]')
  process.exit(2)
}
const grid = Number(gridArg)
const want = Number(piecesArg)
const CONTENT = 0.04 // a cell with more drawing than this is a piece
const WEAK = 0.15 // a piece with less drawing than this is a poor reward

const type = { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[extname(file).toLowerCase()]
if (!type) {
  console.error('PNG (or WebP) with a transparent background is expected.')
  process.exit(2)
}
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
const result = await page.evaluate(async ({ src, grid }) => {
  const image = new Image()
  image.src = src
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  const { data } = context.getImageData(0, 0, image.width, image.height)
  const cells = []
  for (let row = 0; row < grid; row++) for (let col = 0; col < grid; col++) {
    const x0 = Math.round(col * image.width / grid), x1 = Math.round((col + 1) * image.width / grid)
    const y0 = Math.round(row * image.height / grid), y1 = Math.round((row + 1) * image.height / grid)
    let opaque = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (data[(y * image.width + x) * 4 + 3] > 40) opaque++
    cells.push({ index: row * grid + col, row, col, ink: opaque / ((x1 - x0) * (y1 - y0)) })
  }
  return { width: image.width, height: image.height, cells }
}, { src: `data:${type};base64,${readFileSync(file).toString('base64')}`, grid })
await browser.close()

const problems = []
const warnings = []
if (result.width !== result.height) problems.push(`정사각형이 아닙니다: ${result.width} x ${result.height}`)
if (result.width % grid) warnings.push(`가로 ${result.width}px이 ${grid}의 배수가 아니라 칸 경계가 픽셀 사이에 걸립니다(권장 384px).`)
const pieces = result.cells.filter(cell => cell.ink > CONTENT)
const empty = result.cells.filter(cell => cell.ink <= CONTENT)
if (pieces.length !== want) problems.push(`그림이 있는 칸이 ${pieces.length}개입니다. ${want}개여야 합니다(빈 칸 ${grid * grid - want}개).`)
const last = grid - 1
for (const cell of result.cells) {
  const corner = (cell.row === 0 || cell.row === last) && (cell.col === 0 || cell.col === last)
  if (corner && cell.ink > CONTENT) problems.push(`모서리 칸 ${cell.index}(${cell.row + 1}행 ${cell.col + 1}열)에 그림이 있습니다.`)
}
for (const cell of empty) if (cell.ink > 0) warnings.push(`빈 칸 ${cell.index}(${cell.row + 1}행 ${cell.col + 1}열)에 픽셀이 조금 남아 있습니다(${(cell.ink * 100).toFixed(1)}%). 완전히 비우세요.`)
for (const cell of pieces) if (cell.ink < WEAK) warnings.push(`조각 ${cell.index}(${cell.row + 1}행 ${cell.col + 1}열)의 그림이 적습니다(${(cell.ink * 100).toFixed(0)}%). 이 조각은 받아도 보이는 게 적습니다.`)

console.log(`${file}: ${result.width} x ${result.height}, ${grid} x ${grid} 격자`)
for (let row = 0; row < grid; row++) {
  console.log('  ' + result.cells.slice(row * grid, (row + 1) * grid).map(cell => (cell.ink > CONTENT ? String(Math.min(99, Math.round(cell.ink * 100))).padStart(3) : '  .')).join(' '))
}
for (const warning of warnings) console.log(`주의: ${warning}`)
for (const problem of problems) console.log(`문제: ${problem}`)
console.log(`pieces: [${pieces.map(cell => cell.index).join(', ')}],`)
if (problems.length) process.exit(1)
console.log('통과: pictures.ts에 위 pieces를 붙여 넣으세요.')
