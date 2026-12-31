// Draws the ten 렌즈 tier emblems into src/modules/lens/art/tier-<n>.svg.
// Placeholder shapes until final pixel art; replace the files and keep the names.
// Run: node scripts/lens-emblems.mjs
import console from 'node:console'
import { URL } from 'node:url'
import { writeFileSync } from 'node:fs'

const colors = ['#c98b5b', '#c3cbd8', '#f2c14e', '#7fd6c2', '#3ccf8e', '#4f8dff', '#8fd3ff', '#b388ff', '#ff7ab6', '#ff8a5b']
const marks = ['B', 'S', 'G', 'P', 'E', 'S', 'D', 'M', 'GM', 'C']
const ring = (sides, r, cx = 50, cy = 54) => Array.from({ length: sides }, (_, k) => {
  const a = -Math.PI / 2 + (k * 2 * Math.PI) / sides
  return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
}).join(' ')
colors.forEach((c, i) => {
  const sides = i < 3 ? 6 : i < 7 ? 7 : 8
  const crown = i >= 7 ? `<polygon points="50,2 60,16 40,16" fill="${c}" stroke="#0d1020" stroke-width="3"/>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 106">${crown}<polygon points="${ring(sides, 40)}" fill="${c}" stroke="#0d1020" stroke-width="4"/><polygon points="${ring(sides, 27)}" fill="#0d1020" opacity=".28"/><text x="50" y="65" text-anchor="middle" font-size="${marks[i].length > 1 ? 24 : 30}" font-weight="900" fill="#0d1020" font-family="-apple-system,Segoe UI,sans-serif">${marks[i]}</text></svg>`
  writeFileSync(new URL(`../src/modules/lens/art/tier-${i}.svg`, import.meta.url), svg)
})
console.log('Wrote 10 tier emblems')
