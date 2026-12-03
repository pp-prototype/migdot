/* global URL, console */
// Generates the flat garment illustrations used by Wear & Out's basic wardrobe.
// Run: node scripts/wear-basics-art.mjs  → public/wear-and-out/basics/*.svg
// Each category shares a viewBox whose aspect matches its mannequin placement box,
// so every illustration lands on the mannequin at the same scale.
import { mkdirSync, writeFileSync } from 'node:fs'

const out = new URL('../public/wear-and-out/basics/', import.meta.url)
mkdirSync(out, { recursive: true })

function mix(hex, target, amount) {
  const value = parseInt(hex.slice(1), 16)
  const channels = [value >> 16, (value >> 8) & 255, value & 255]
  return '#' + channels.map(c => Math.round(c + (target - c) * amount).toString(16).padStart(2, '0')).join('')
}
function luminance(hex) {
  const value = parseInt(hex.slice(1), 16)
  return (.299 * (value >> 16) + .587 * ((value >> 8) & 255) + .114 * (value & 255)) / 255
}

function svg(width, height, color, body, details, extra = '') {
  const dark = luminance(color) < .3
  const line = dark ? mix(color, 255, .28) : mix(color, 0, .32)
  const detail = dark ? mix(color, 255, .2) : mix(color, 0, .22)
  const fill = (d, c = color) => `<path d="${d}" fill="${c}" stroke="${line}" stroke-width="1.6" stroke-linejoin="round"/>`
  const shade = d => `<path d="${d}" fill="url(#shade)"/>`
  const parts = typeof body === 'string' ? [body] : body
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 3}" height="${height * 3}">
<defs><linearGradient id="shade" x1="0" x2="1" y1="0" y2="0">
<stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".22" stop-color="#000" stop-opacity="0"/>
<stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset=".8" stop-color="#000" stop-opacity="0"/>
<stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs>
${parts.map(d => fill(d) + shade(d)).join('\n')}
<g fill="none" stroke="${detail}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${details}</g>
${extra.replaceAll('{line}', line).replaceAll('{detail}', detail).replaceAll('{color}', color)}
</svg>`
}

const mirror = (d, width) => `<g transform="translate(${width} 0) scale(-1 1)">${d}</g>`
const ribs = (x1, x2, y1, y2, step = 5) => Array.from({ length: Math.floor((x2 - x1) / step) }, (_, i) => `<path d="M${x1 + i * step + step / 2} ${y1} V${y2}" opacity=".45"/>`).join('')

// ── Tops: viewBox 200×220 ───────────────────────────────────────────────
const SHORT = 'M72 8 Q100 28 128 8 L160 18 L194 60 L172 80 L158 66 L160 214 Q100 218 40 214 L42 66 L28 80 L6 60 L40 18 Z'
const LONG = 'M72 8 Q100 28 128 8 L160 18 Q184 40 196 204 L174 208 L158 76 L160 214 Q100 218 40 214 L42 76 L26 208 L4 204 Q16 40 40 18 Z'
const SHIRT = 'M80 8 Q100 16 120 8 L160 18 Q184 40 196 204 L174 208 L158 76 L160 206 Q152 222 128 214 Q100 220 72 214 Q48 222 40 206 L42 76 L26 208 L4 204 Q16 40 40 18 Z'
const armholes = (end) => `<path d="M40 18 Q47 46 42 ${end}"/><path d="M160 18 Q153 46 158 ${end}"/>`
const crew = '<path d="M68 8 Q100 36 132 8"/>'

const tops = {
  tee: color => svg(200, 220, color, SHORT, crew + armholes(66) + '<path d="M11 56 L32 74"/><path d="M189 56 L168 74"/><path d="M42 206 Q100 211 158 206"/>'),
  longTee: color => svg(200, 220, color, LONG, crew + armholes(76) + '<path d="M6 194 L27 198"/><path d="M194 194 L173 198"/><path d="M42 206 Q100 211 158 206"/>'),
  knit: color => svg(200, 220, color, LONG,
    '<path d="M66 8 Q100 40 134 8"/><path d="M71 9 Q100 32 129 9"/>' + armholes(76)
    + '<path d="M41 196 Q100 201 159 196"/>' + ribs(42, 158, 198, 214)
    + '<path d="M8 182 L28 186"/>' + ribs(8, 26, 186, 204, 4) + '<path d="M192 182 L172 186"/>' + ribs(174, 192, 186, 204, 4)
    + '<path d="M60 60 Q100 70 140 60" opacity=".25"/><path d="M56 120 Q100 128 144 120" opacity=".25"/>'),
  sweatshirt: color => svg(200, 220, color, LONG,
    '<path d="M66 8 Q100 40 134 8"/>' + '<path d="M93 18 L100 30 L107 18"/>' + armholes(76)
    + '<path d="M41 198 Q100 203 159 198"/>' + ribs(42, 158, 200, 214, 6)
    + '<path d="M7 186 L28 190"/>' + '<path d="M193 186 L172 190"/>'),
  shirt: color => svg(200, 220, color, [SHIRT,
    'M78 4 L100 22 L88 40 L70 14 Z', 'M122 4 L100 22 L112 40 L130 14 Z'],
    armholes(76) + '<path d="M95 24 V214"/><path d="M105 24 V214"/>'
    + '<path d="M120 70 h22 v26 l-11 4 l-11 -4 Z"/><path d="M6 192 L27 196"/><path d="M194 192 L173 196"/>',
    [52, 86, 120, 154, 188].map(y => `<circle cx="100" cy="${y}" r="2.6" fill="#fff" stroke="{line}" stroke-width=".8"/>`).join('')),
}

// ── Outer: viewBox 220×250 (coat 220×340) ──────────────────────────────
const outerBody = len => `M76 10 Q110 22 144 10 L178 22 Q206 48 214 ${len - 14} L190 ${len - 10} L174 86 L176 ${len} L44 ${len} L46 86 L30 ${len - 10} L6 ${len - 14} Q14 48 42 22 Z`
const outerArm = len => `<path d="M42 22 Q50 54 46 86"/><path d="M178 22 Q170 54 174 86"/><path d="M8 ${len - 26} L30 ${len - 22}"/><path d="M212 ${len - 26} L190 ${len - 22}"/>`
const button = (x, y, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="{detail}" stroke="{line}" stroke-width=".8"/>`
const stitch = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 2.4" opacity=".85"/>`

const outers = {
  blazer: color => {
    const lapel = 'M80 10 L110 142 L96 132 L64 58 L74 48 L62 26 Z'
    return svg(220, 250, color, [outerBody(246), lapel],
      outerArm(246) + '<path d="M110 142 V206 Q112 236 98 246"/><path d="M110 206 Q108 236 122 246"/>'
      + '<path d="M56 190 h36 v7 h-36 Z"/><path d="M128 190 h36 v7 h-36 Z"/><path d="M138 104 h24 l-1 5 h-23 Z"/>',
      mirror(`<path d="${lapel}" fill="{color}" stroke="{line}" stroke-width="1.6" stroke-linejoin="round"/><path d="${lapel}" fill="url(#shade)"/>`, 220)
      + '<path d="M80 10 L110 142 L140 10 Q110 26 80 10 Z" fill="#00000030"/>' + button(110, 164) + button(110, 196))
  },
  cardigan: color => svg(220, 250, color, outerBody(232),
    outerArm(232) + '<path d="M80 10 L104 122 V232"/><path d="M140 10 L116 122 V232"/><path d="M110 120 V232"/>'
    + '<path d="M46 214 H174"/>' + ribs(46, 104, 216, 232, 5) + ribs(116, 174, 216, 232, 5)
    + ribs(8, 28, 210, 226, 4) + ribs(192, 212, 210, 226, 4),
    '<path d="M84 10 L110 118 L136 10 Q110 26 84 10 Z" fill="#00000026"/>' + [136, 160, 184, 208].map(y => button(110, y, 3)).join('')),
  workJacket: color => {
    const collar = 'M74 6 L100 34 L86 54 L62 18 Z'
    const thread = '#c9a66b'
    return svg(220, 250, color, [outerBody(238), collar],
      outerArm(238) + '<path d="M110 30 V238"/>'
      + '<path d="M64 80 h32 v36 h-32 Z"/><path d="M64 80 h32 v10 h-32"/><path d="M124 80 h32 v36 h-32 Z"/><path d="M124 80 h32 v10 h-32"/>'
      + '<path d="M58 154 h40 v46 h-40 Z"/><path d="M122 154 h40 v46 h-40 Z"/>',
      mirror(`<path d="${collar}" fill="{color}" stroke="{line}" stroke-width="1.6" stroke-linejoin="round"/>`, 220)
      + '<path d="M84 12 L110 36 L136 12 Q110 24 84 12 Z" fill="#00000030"/>'
      + stitch('M61 157 h34 v40 h-34 Z', thread) + stitch('M125 157 h34 v40 h-34 Z', thread) + stitch('M47 234 H173', thread)
      + [56, 96, 136, 176, 216].map(y => button(110, y, 3)).join(''))
  },
  padding: color => svg(220, 250, color, [outerBody(240), 'M76 10 Q110 0 144 10 L146 26 Q110 36 74 26 Z'],
    outerArm(240) + '<path d="M110 30 V240"/>'
    + [58, 88, 118, 148, 178, 208].map(y => `<path d="M47 ${y} Q78 ${y + 7} 110 ${y} Q142 ${y + 7} 173 ${y}"/>`).join('')
    + [70, 110, 150, 190].map(y => `<path d="M${18 - (y - 70) * .07} ${y} Q32 ${y + 6} 44 ${y + 4}"/><path d="M${202 + (y - 70) * .07} ${y} Q188 ${y + 6} 176 ${y + 4}"/>`).join(''),
    '<path d="M110 30 V240" stroke="{line}" stroke-width="2"/>'),
  blouson: color => svg(220, 250, color, ['M76 10 Q110 22 144 10 L178 22 Q206 48 212 206 L190 210 L174 86 L170 222 L50 222 L46 86 L30 210 L8 206 Q14 48 42 22 Z',
    'M76 10 Q110 2 144 10 L146 24 Q110 32 74 24 Z'],
    outerArm(222) + '<path d="M110 28 V222"/><path d="M50 204 H170"/>' + ribs(50, 170, 206, 222, 5)
    + '<path d="M62 146 L72 184"/><path d="M158 146 L148 184"/>',
    '<path d="M110 28 V222" stroke="{line}" stroke-width="2"/>'),
  coat: color => svg(220, 340, color, [outerBody(336), 'M78 10 L110 60 L98 74 L66 22 Z'],
    '<path d="M84 14 L46 86"/><path d="M136 14 L174 86"/><path d="M8 310 L30 314"/><path d="M212 310 L190 314"/>'
    + '<path d="M116 52 V336"/><path d="M58 196 L70 236"/><path d="M162 196 L150 236"/>',
    mirror('<path d="M78 10 L110 60 L98 74 L66 22 Z" fill="{color}" stroke="{line}" stroke-width="1.6" stroke-linejoin="round"/>', 220)
    + '<path d="M84 12 L110 58 L136 12 Q110 24 84 12 Z" fill="#00000030"/>'),
}

// ── Bottoms: viewBox 120×310 ────────────────────────────────────────────
const STRAIGHT = 'M10 0 L110 0 L112 40 Q114 170 108 306 L66 306 L61 104 Q60 100 59 104 L54 306 L12 306 Q6 170 8 40 Z'
const SEMI_WIDE = 'M10 0 L110 0 L112 40 Q116 170 117 306 L64 306 L61 104 Q60 100 59 104 L56 306 L3 306 Q4 170 8 40 Z'
const waist = '<path d="M9 14 H111"/>' + [18, 42, 78, 102].map(x => `<path d="M${x} 0 V18"/>`).join('') + '<path d="M66 16 V72 Q66 86 58 90"/>'
const bottoms = {
  slacks: color => svg(120, 310, color, SEMI_WIDE,
    waist + '<path d="M14 16 L26 58"/><path d="M106 16 L94 58"/><path d="M34 14 V36"/><path d="M86 14 V36"/>'
    + '<path d="M32 40 L30 306" opacity=".5"/><path d="M88 40 L90 306" opacity=".5"/>'),
  denim: color => {
    const thread = '#d29a4a'
    return svg(120, 310, color, STRAIGHT, waist + '<path d="M12 18 Q30 20 36 40"/><path d="M108 18 Q90 20 84 40"/>',
      stitch('M11 296 H54', thread) + stitch('M66 296 H108', thread) + stitch('M68 17 V72 Q68 88 58 93', thread)
      + stitch('M10 12 H110', thread) + stitch('M92 22 h10 v10 h-10', thread)
      + '<path d="M20 90 Q28 160 22 240" stroke="#fff" stroke-opacity=".12" stroke-width="7" fill="none"/>'
      + '<path d="M100 90 Q92 160 98 240" stroke="#fff" stroke-opacity=".12" stroke-width="7" fill="none"/>')
  },
  chino: color => svg(120, 310, color, STRAIGHT, waist + '<path d="M14 16 L26 56"/><path d="M106 16 L94 56"/><path d="M13 298 H54"/><path d="M66 298 H107"/>'),
}

// ── Shoes: viewBox 200×100, side profile pair ───────────────────────────
function pair(shoe) {
  return shoe + mirror(shoe, 200)
}
const shoes = {
  sneaker: color => {
    const line = mix(color, 0, .35)
    const one = `<path d="M2 72 L96 72 L96 84 Q50 89 6 84 Q-1 79 2 72 Z" fill="#f1efe9" stroke="${line}" stroke-width="1.4"/>
<path d="M6 72 Q4 58 20 54 L46 48 Q56 40 66 36 L84 32 Q96 38 95 72 Z" fill="${color}" stroke="${line}" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M6 70 Q6 58 20 55 L34 52 Q28 62 30 72 Z" fill="${mix(color, 0, .16)}"/>
<path d="M80 33 Q95 38 95 72 L80 72 Q84 52 80 33 Z" fill="${mix(color, 0, .18)}"/>
<path d="M40 72 Q50 52 72 46 L75 53 Q58 57 51 72 Z" fill="${mix(color, 0, .26)}"/>
<path d="M48 48 L54 42 M53 46 L59 40 M58 44 L64 38" stroke="${mix(color, 0, .45)}" stroke-width="1.3" fill="none"/>
<path d="M64 37 Q74 43 85 33" stroke="${line}" stroke-width="1.2" fill="none"/>
<path d="M4 78 H96" stroke="${line}" stroke-width=".8" opacity=".6"/>`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="600" height="300">${pair(one)}</svg>`
  },
  derby: color => {
    const line = mix(color, 255, .3)
    const one = `<path d="M2 72 L96 72 L96 82 L66 82 L64 78 L8 80 Q0 78 2 72 Z" fill="#2a2522" stroke="${line}" stroke-width="1"/>
<path d="M4 72 Q2 56 20 52 L50 42 Q60 30 76 30 L90 28 Q97 44 95 72 Z" fill="${color}" stroke="${line}" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M46 44 Q56 60 48 72" stroke="${line}" stroke-width="1" fill="none"/>
<path d="M48 44 L62 34" stroke="${line}" stroke-width="1" fill="none"/>
${[[52, 42], [56, 39], [60, 36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" fill="${line}"/>`).join('')}
<path d="M52 41 L60 35" stroke="${line}" stroke-width="1.2"/>
<path d="M76 31 Q88 36 90 29" stroke="${line}" stroke-width="1" fill="none"/>
<ellipse cx="20" cy="58" rx="12" ry="4" fill="#fff" opacity=".16"/>
<path d="M2 77 H64" stroke="${line}" stroke-width=".6" stroke-dasharray="2 2" opacity=".7"/>`
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="600" height="300">${pair(one)}</svg>`
  },
}

export const art = {
  'gray-sweatshirt': tops.sweatshirt('#9b9b99'),
  'sky-oxford-shirt': tops.shirt('#b8cfe5'),
  'beige-chino': bottoms.chino('#cdb791'),
  'plain-padding': outers.padding('#2d3036'),
  'silver-sneakers': shoes.sneaker('#c3c6cb'),
  'charcoal-slacks': bottoms.slacks('#46484c'),
  'navy-knit': tops.knit('#283a5b'),
  'indigo-denim': bottoms.denim('#26365a'),
  'white-heavy-tee': tops.tee('#f5f3ee'),
  'oatmeal-cardigan': outers.cardigan('#ddd0b6'),
  'white-oxford-shirt': tops.shirt('#f3f3ef'),
  'navy-blazer': outers.blazer('#263552'),
  'black-derby': shoes.derby('#1f1e1f'),
  'khaki-work-jacket': outers.workJacket('#7c7850'),
  'black-tee': tops.tee('#232427'),
  'white-long-tee': tops.longTee('#f4f2ed'),
  'charcoal-cardigan': outers.cardigan('#4a4b4f'),
  'black-blouson': outers.blouson('#25272b'),
  'charcoal-coat': outers.coat('#4b4c50'),
}

for (const [name, content] of Object.entries(art)) writeFileSync(new URL(`${name}.svg`, out), content + '\n')
console.log(`${Object.keys(art).length} illustrations written`)
