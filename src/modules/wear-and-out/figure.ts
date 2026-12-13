import type { Category, Item, Measure, Profile, Slot } from './wardrobe'

// The mannequin and every garment are drawn in one coordinate space (viewBox 220×400, centre x 110).
// Body landmarks come from the avatar's height and shoulder width; garments are built on those
// landmarks from their kind, fit and, when entered, their measurements in centimetres.

export type P = [number, number]
export const center = 110
const crown = 10
const span = 374

type Tone = 'base' | 'dark' | 'shadow' | string
export type Fill = { d: string; tone?: Tone; shade?: boolean }
export type Shape = { fills: Fill[]; lines: string[]; stitches?: string[]; dots?: P[] }

// ── Body ───────────────────────────────────────────────────────────────

export function bodyOf(profile: Profile) {
  const scale = span / profile.height
  const cm = (value: number) => value * scale
  const y = (fraction: number) => crown + fraction * span
  const build = { slim: .9, regular: 1, solid: 1.12 }[profile.build]
  const shoulderHalf = cm(profile.shoulder) / 2
  const hipHalf = shoulderHalf * .74 * build
  const body = {
    cm, y,
    headTop: y(0), chin: y(.125), headHalf: cm(7.6),
    neckY: y(.158), neckHalf: cm(5.4),
    shoulderY: y(.19), shoulderHalf,
    armpitY: y(.255), chestHalf: shoulderHalf * .8 * build,
    waistY: y(.395), waistHalf: shoulderHalf * .64 * build,
    hipY: y(.49), hipHalf,
    crotchY: y(.528), kneeY: y(.73), ankleY: y(.955), floor: y(1),
    // Left arm and leg as [x, y]; the right side mirrors them.
    arm: [
      [center - shoulderHalf + cm(2.4), y(.19) + cm(3.2)],
      [center - shoulderHalf - cm(1.3), y(.392)],
      [center - shoulderHalf - cm(3.3), y(.5)],
      [center - shoulderHalf - cm(3.9), y(.545)],
      [center - shoulderHalf - cm(4.2), y(.585)],
    ] as P[],
    armHalves: [cm(4.8), cm(4), cm(2.9), cm(3), cm(1.5)],
    leg: [[center - hipHalf * .5, y(.49)], [center - hipHalf * .52, y(.73)], [center - hipHalf * .56, y(.955)]] as P[],
    legHalves: [hipHalf * .53, cm(5), cm(3.3)],
  }
  return body
}
export type Body = ReturnType<typeof bodyOf>

/** Half the body's width (skin) at height y, used so garments never sit inside the body. */
function bodyHalfAt(b: Body, y: number) {
  const stops: [number, number][] = [
    [b.neckY, b.neckHalf], [b.shoulderY, b.shoulderHalf * .86], [b.armpitY, b.chestHalf],
    [b.waistY, b.waistHalf], [b.hipY, b.hipHalf], [b.crotchY, b.hipHalf * .97], [b.kneeY, b.hipHalf * .97],
  ]
  if (y <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [y1, h1] = stops[i]
    const [y0, h0] = stops[i - 1]
    if (y <= y1) return h0 + (h1 - h0) * (y - y0) / (y1 - y0)
  }
  return stops[stops.length - 1][1]
}

// ── Geometry helpers ───────────────────────────────────────────────────

const f = (n: number) => Math.round(n * 10) / 10
const pt = ([x, y]: P) => `${f(x)} ${f(y)}`
export const mirror = ([x, y]: P): P => [center * 2 - x, y]
const left = (off: number, y: number): P => [center - off, y]
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** A smooth closed curve through the points (Catmull-Rom as cubic Béziers). */
function smooth(points: P[]) {
  const n = points.length
  let d = `M${pt(points[0])}`
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n]
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${pt(c1)} ${pt(c2)} ${pt(p2)}`
  }
  return d + ' Z'
}

/** A closed outline from the left half (top to bottom); the right half mirrors it. */
function symmetric(points: P[], close = '') {
  const right = [...points].reverse().map(mirror)
  return `M${points.map(pt).join(' L')} L${right.map(pt).join(' L')}${close} Z`
}

function length(points: P[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return total
}

/** Position and interpolated value at distance d along a polyline. */
function along(points: P[], values: number[], d: number): { at: P; value: number; dir: P } {
  let rest = Math.max(0, d)
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const seg = Math.hypot(x1 - x0, y1 - y0)
    if (rest <= seg || i === points.length - 1) {
      const t = seg ? Math.min(rest / seg, 1.4) : 0
      return { at: [lerp(x0, x1, t), lerp(y0, y1, t)], value: lerp(values[i - 1], values[i], Math.min(t, 1)), dir: [(x1 - x0) / seg, (y1 - y0) / seg] }
    }
    rest -= seg
  }
  return { at: points[0], value: values[0], dir: [0, 1] }
}

/** A rounded tube around a path (limbs, sleeves), half-width from `half(t)` for t in 0…1. */
function tube(points: P[], half: (t: number) => number, from = 0, to = length(points), steps = 14, flatEnd = false) {
  const lefts: P[] = []
  const rights: P[] = []
  let first: P = [0, 1]
  let last: P = [0, 1]
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const { at, dir } = along(points, points.map(() => 0), lerp(from, to, t))
    const h = half(t)
    const normal: P = [-dir[1], dir[0]]
    lefts.push([at[0] + normal[0] * h, at[1] + normal[1] * h])
    rights.push([at[0] - normal[0] * h, at[1] - normal[1] * h])
    if (i === 0) first = dir
    last = dir
  }
  const start = along(points, points.map(() => 0), from).at
  const end = along(points, points.map(() => 0), to).at
  const h0 = half(0)
  const h1 = half(1)
  const endCap = flatEnd ? ` L${pt(rights[rights.length - 1])}` : ` Q${pt([end[0] + last[0] * h1 * 1.25, end[1] + last[1] * h1 * 1.25])} ${pt(rights[rights.length - 1])}`
  return `M${pt(lefts[0])} L${lefts.map(pt).join(' L')}${endCap} L${[...rights].reverse().map(pt).join(' L')} Q${pt([start[0] - first[0] * h0 * 1.25, start[1] - first[1] * h0 * 1.25])} ${pt(lefts[0])} Z`
}

const mirrorPath = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${f(center * 2 - Number(x))} ${y}`)
const both = (d: string) => [d, mirrorPath(d)]
const line = (...points: P[]) => `M${points.map(pt).join(' L')}`
const curve = (a: P, control: P, b: P) => `M${pt(a)} Q${pt(control)} ${pt(b)}`

export function mannequin(b: Body) {
  const { cm } = b
  const legs = [tube(b.leg, t => t < .5 ? lerp(b.legHalves[0], b.legHalves[1], t * 2) : lerp(b.legHalves[1], b.legHalves[2], (t - .5) * 2))]
  legs.push(mirrorPath(legs[0]))
  const ankle = b.leg[2]
  const foot = `M${pt([ankle[0] - cm(3.8), b.floor])} Q${pt([ankle[0] - cm(4.2), b.ankleY])} ${pt([ankle[0], b.ankleY - cm(1)])} Q${pt([ankle[0] + cm(4.2), b.ankleY])} ${pt([ankle[0] + cm(3.8), b.floor])} Z`
  const half: P[] = [
    left(b.neckHalf, b.neckY - cm(1)), left(b.neckHalf + cm(3), b.neckY + cm(2.2)), left(b.shoulderHalf * .9, b.shoulderY + cm(.6)),
    left(b.shoulderHalf * .93, b.shoulderY + cm(4)), left(b.chestHalf * 1.01, b.armpitY + cm(1)), left(b.chestHalf * .95, b.y(.31)),
    left(b.waistHalf, b.waistY), left(b.hipHalf * .98, b.hipY - cm(2)), left(b.hipHalf * .96, b.crotchY - cm(1)), left(cm(1), b.crotchY + cm(1.6)),
  ]
  const torso = smooth([...half, ...[...half].reverse().map(mirror)])
  const neck = symmetric([left(b.neckHalf * .9, b.chin - cm(4)), left(b.neckHalf, b.neckY + cm(1.5))])
  const headMid = (b.headTop + b.chin) / 2
  const head = `M${pt([center, b.headTop])} C${pt([center + b.headHalf * 1.05, b.headTop])} ${pt([center + b.headHalf * 1.02, headMid + cm(4)])} ${pt([center + b.headHalf * .5, b.chin - cm(1)])} Q${pt([center, b.chin + cm(.6)])} ${pt([center - b.headHalf * .5, b.chin - cm(1)])} C${pt([center - b.headHalf * 1.02, headMid + cm(4)])} ${pt([center - b.headHalf * 1.05, b.headTop])} ${pt([center, b.headTop])} Z`
  const arm = tube(b.arm, t => {
    const d = t * (b.arm.length - 1)
    const i = Math.min(Math.floor(d), b.arm.length - 2)
    return lerp(b.armHalves[i], b.armHalves[i + 1], d - i)
  })
  return { legs, feet: [foot, mirrorPath(foot)], torso, neck, head, arms: [arm, mirrorPath(arm)] }
}

// ── Garment kinds ──────────────────────────────────────────────────────

export const garmentKinds = {
  tee: { category: 'top', label: '반팔 티셔츠', length: 70, sleeve: 21 },
  longTee: { category: 'top', label: '긴팔 티셔츠', length: 70, sleeve: 61 },
  knit: { category: 'top', label: '니트', length: 66, sleeve: 61 },
  sweatshirt: { category: 'top', label: '맨투맨', length: 67, sleeve: 61 },
  hoodie: { category: 'top', label: '후드티', length: 68, sleeve: 62 },
  shirt: { category: 'top', label: '셔츠', length: 76, sleeve: 62 },
  blazer: { category: 'outer', label: '블레이저', length: 74, sleeve: 62 },
  cardigan: { category: 'outer', label: '가디건', length: 66, sleeve: 61 },
  workJacket: { category: 'outer', label: '워크 재킷', length: 70, sleeve: 62 },
  padding: { category: 'outer', label: '패딩', length: 72, sleeve: 63 },
  blouson: { category: 'outer', label: '블루종', length: 62, sleeve: 62 },
  coat: { category: 'outer', label: '코트', length: 105, sleeve: 63 },
  slacks: { category: 'bottom', label: '슬랙스', length: 102, sleeve: 0 },
  denim: { category: 'bottom', label: '데님', length: 102, sleeve: 0 },
  chino: { category: 'bottom', label: '치노 팬츠', length: 100, sleeve: 0 },
  shorts: { category: 'bottom', label: '반바지', length: 48, sleeve: 0 },
  sneaker: { category: 'shoes', label: '운동화', length: 0, sleeve: 0 },
  derby: { category: 'shoes', label: '구두', length: 0, sleeve: 0 },
  boots: { category: 'shoes', label: '부츠', length: 0, sleeve: 0 },
} satisfies Record<string, { category: Category; label: string; length: number; sleeve: number }>
export type GarmentKind = keyof typeof garmentKinds
export const kindsOf = (category: Category) => (Object.keys(garmentKinds) as GarmentKind[]).filter(kind => garmentKinds[kind].category === category)

// Most specific words first: "긴팔티" is a long tee, "반팔 셔츠" stays a shirt.
const nameHints: [RegExp, GarmentKind][] = [
  [/후드|hood/i, 'hoodie'], [/맨투맨|스웻|sweat/i, 'sweatshirt'], [/니트|스웨터|knit|sweater/i, 'knit'],
  [/긴팔|롱슬리브|long ?sleeve/i, 'longTee'], [/티셔츠|t-?shirt|반팔 ?티|tee/i, 'tee'], [/셔츠|shirt|블라우스/i, 'shirt'], [/반팔|티/i, 'tee'],
  [/블레이저|blazer|수트|정장/i, 'blazer'], [/가디건|cardigan/i, 'cardigan'], [/패딩|다운|puffer|padding/i, 'padding'],
  [/블루종|봄버|항공|blouson|bomber/i, 'blouson'], [/코트|coat|트렌치/i, 'coat'], [/재킷|자켓|jacket/i, 'workJacket'],
  [/반바지|쇼츠|숏|shorts/i, 'shorts'], [/데님|청바지|진|jean|denim/i, 'denim'], [/치노|면바지|chino/i, 'chino'], [/슬랙스|slacks|트라우저/i, 'slacks'],
  [/부츠|boot/i, 'boots'], [/더비|로퍼|구두|derby|loafer|옥스퍼드화/i, 'derby'],
]
const fallback: Record<Category, GarmentKind> = { top: 'tee', outer: 'workJacket', bottom: 'slacks', shoes: 'sneaker' }

/** The illustration an item is drawn as: chosen in the editor, else guessed from its name. */
export function garmentKind(item: Pick<Item, 'category' | 'name' | 'kind'>): GarmentKind {
  if (item.kind && item.kind in garmentKinds && garmentKinds[item.kind as GarmentKind].category === item.category) return item.kind as GarmentKind
  return nameHints.find(([hint, kind]) => hint.test(item.name) && garmentKinds[kind].category === item.category)?.[1] ?? fallback[item.category]
}

type Fit = 'slim' | 'regular' | 'over' | 'straight' | 'wide'
const fitOf = (item: Item): Fit => ({ 슬림: 'slim', 오버: 'over', 스트레이트: 'straight', 와이드: 'wide' } as Record<string, Fit>)[item.fit]
  ?? (item.category === 'bottom' ? 'straight' : 'regular')
const measured = (item: Item, key: Measure) => {
  const value = item.measure?.[key]
  return typeof value === 'number' && value > 0 ? value : undefined
}

// ── Tops and outers ────────────────────────────────────────────────────

const layerEase = { inner: -.4, top: 0, outer: 2.2 }
const openings: Partial<Record<GarmentKind, { v: number; hem: number }>> = {
  blazer: { v: .335, hem: 4 }, coat: { v: .32, hem: 5 }, cardigan: { v: .31, hem: 4.5 },
  workJacket: { v: .2, hem: 5 }, padding: { v: .19, hem: 5 }, blouson: { v: .19, hem: 5 },
}

function upper(b: Body, item: Item, kind: GarmentKind, layer: 'inner' | 'top' | 'outer', open: boolean): Shape {
  const { cm } = b
  const fit = fitOf(item)
  const ease = cm(layerEase[layer])
  const spec = garmentKinds[kind]
  const chest = measured(item, 'chest')
  const shoulder = measured(item, 'shoulder')
  const chestHalf = (chest ? Math.max(b.chestHalf + cm(.6), cm(chest * .75) / 2) : b.chestHalf * ({ slim: 1.05, over: 1.28 } as Record<string, number>)[fit] || b.chestHalf * 1.12) + ease
  const seamHalf = (shoulder ? cm(shoulder) / 2 : b.shoulderHalf * (({ slim: .97, over: 1.14 } as Record<string, number>)[fit] ?? 1.01)) + ease * .5
  const drop = Math.max(0, seamHalf - b.shoulderHalf)
  // Layer ease widens the shoulders but must not lower them, or the layer below would show above.
  const seamY = b.shoulderY + Math.max(0, seamHalf - ease * .5 - b.shoulderHalf) * .75 - cm(.4) - (layer === 'outer' ? cm(.5) : 0)
  const neckTop = b.neckY - cm(.7) - (layer === 'outer' ? cm(.5) : 0)
  const neckHalf = b.neckHalf + cm(1.2) + (layer === 'outer' ? cm(1) : 0)
  const hemY = Math.min(b.neckY + cm(measured(item, 'length') ?? spec.length), b.floor - cm(20))
  const flare = ({ coat: 1.08, blouson: .95, shirt: .99, tee: .98, padding: 1.01 } as Record<string, number>)[kind] ?? .97
  const hemHalf = Math.max(chestHalf * flare, bodyHalfAt(b, hemY) + cm(1.2) + ease)
  const waistHalf = Math.max(b.waistHalf + cm(1.5) + ease, fit === 'slim' ? chestHalf * .9 : (chestHalf + hemHalf) / 2 * .98)
  const armpitY = b.armpitY + drop * .45 + (layer === 'outer' ? cm(.6) : 0)

  const side: P[] = [left(seamHalf, seamY), left(chestHalf, armpitY)]
  if (hemY > b.waistY + cm(3)) side.push(left(waistHalf, b.waistY))
  if (hemY > b.hipY + cm(3)) side.push(left(Math.max(hemHalf * .99, bodyHalfAt(b, b.hipY) + cm(1.4) + ease), b.hipY))
  side.push(left(hemHalf, hemY))

  const fills: Fill[] = []
  const lines: string[] = []
  const stitches: string[] = []
  const dots: P[] = []

  // Sleeves follow the arm from the shoulder seam; dropped shoulders start further down the arm.
  const sleeveLength = cm(measured(item, 'sleeve') ?? spec.sleeve)
  const armLength = length(b.arm.slice(0, 3))
  const start = drop * .9
  const end = Math.min(start + sleeveLength, armLength + cm(1.6))
  const sleeveEase = cm(({ slim: .7, over: 2.4 } as Record<string, number>)[fit] ?? 1.2) + ease * .6
  const armHalf = (d: number) => {
    const at = d / armLength * 2
    const i = Math.min(Math.floor(at), 1)
    return lerp(b.armHalves[i], b.armHalves[i + 1], Math.min(at - i, 1))
  }
  const startHalf = armHalf(start) + sleeveEase + cm(.8)
  const cuffed = ['knit', 'sweatshirt', 'hoodie', 'blouson', 'padding'].includes(kind)
  const endHalf = end - start < cm(30) ? armHalf(end) + sleeveEase * 1.1 : armHalf(end) + (cuffed ? cm(1) : sleeveEase * .8)
  const sleeveHalf = (d: number) => Math.max(lerp(startHalf, endHalf, Math.pow((d - start) / (end - start), .8)), armHalf(d) + cm(.4))
  const seam = left(seamHalf, seamY)
  const pit = left(chestHalf - cm(.6), armpitY)
  const outerEdge: P[] = []
  const innerEdge: P[] = []
  for (let i = 0; i <= 14; i++) {
    const d = lerp(start, end, i / 14)
    const { at, dir } = along(b.arm, b.arm.map(() => 0), d)
    const n: P = [-dir[1], dir[0]]
    const h = sleeveHalf(d)
    outerEdge.push([at[0] + n[0] * h, at[1] + n[1] * h])
    innerEdge.push([at[0] - n[0] * h, at[1] - n[1] * h])
  }
  const outerSide = outerEdge.filter(p => p[1] > seamY + cm(1.5))
  const innerSide = innerEdge.filter(p => p[1] > armpitY + cm(1))
  // The sleeve cap rounds from the shoulder seam; its inner edge meets the body at the armpit.
  const innerTop = innerSide[0] ?? pit
  const sleeve = `M${pt(seam)} Q${pt([outerSide[0][0] - cm(.4), seamY + cm(.6)])} ${pt(outerSide[0])} L${outerSide.map(pt).join(' L')} L${[...innerSide].reverse().map(pt).join(' L')} Q${pt([innerTop[0] - cm(.8), seamY + (innerTop[1] - seamY) * .45])} ${pt(seam)} Z`
  const cuff = along(b.arm, b.arm.map(() => 0), end)
  const cuffNormal: P = [-cuff.dir[1], cuff.dir[0]]
  const cuffLine = (inset: number) => {
    const c = along(b.arm, b.arm.map(() => 0), end - inset).at
    return line([c[0] + cuffNormal[0] * endHalf, c[1] + cuffNormal[1] * endHalf], [c[0] - cuffNormal[0] * endHalf, c[1] - cuffNormal[1] * endHalf])
  }

  const opening = layer === 'outer' ? openings[kind] : undefined
  if (opening) {
    // Two front panels; worn over something they hang open and show it.
    const gapHem = open ? cm(opening.hem) : 0
    const vY = Math.min(b.y(opening.v), hemY - cm(8))
    const gapV = open ? gapHem * .7 : 0
    const panel = `M${pt(left(neckHalf, neckTop))} L${side.map(pt).join(' L')} L${pt(left(gapHem, hemY))} L${pt(left(gapV, vY))} L${pt(left(Math.max(gapV, neckHalf * .55), neckTop + cm(2.5)))} Z`
    if (!open) fills.push({ d: symmetric([left(neckHalf, neckTop), ...side], ` L${pt(left(0, neckTop + cm(1)))}`), tone: 'shadow', shade: false })
    fills.push({ d: panel }, { d: mirrorPath(panel) })
    if (!open) lines.push(line([center, vY], [center, hemY]))
  } else {
    const depth = kind === 'shirt' ? cm(1.4) : cm(2.4)
    const dip = kind === 'shirt' ? cm(2.4) : cm(.3)
    const outline = `M${pt(left(neckHalf, neckTop))} L${side.map(pt).join(' L')} Q${pt([center, hemY + dip * 2])} ${pt(mirror(side[side.length - 1]))} L${[...side].reverse().map(mirror).map(pt).join(' L')} L${pt(mirror(left(neckHalf, neckTop)))} Q${pt([center, neckTop + depth * 2])} ${pt(left(neckHalf, neckTop))} Z`
    fills.push({ d: outline })
  }
  fills.push(...both(sleeve).map(d => ({ d })))

  const hemLine = (inset: number) => curve(left(hemHalf - cm(.3), hemY - inset), [center, hemY - inset + cm(.5)], mirror(left(hemHalf - cm(.3), hemY - inset)))
  const ribs = (y0: number, y1: number, half: number, step: number) => {
    for (let x = -half + step / 2; x < half; x += step) lines.push(line([center + x, y0], [center + x, y1]))
  }
  lines.push(...both(cuffLine(0)))

  switch (kind) {
    case 'tee':
    case 'longTee':
      lines.push(curve(left(neckHalf - cm(.5), neckTop + cm(.4)), [center, neckTop + cm(5.4)], mirror(left(neckHalf - cm(.5), neckTop + cm(.4)))), hemLine(cm(1.4)))
      lines.push(...both(cuffLine(cm(1.6))))
      break
    case 'knit':
    case 'sweatshirt':
    case 'hoodie': {
      lines.push(curve(left(neckHalf - cm(.8), neckTop + cm(.6)), [center, neckTop + cm(5.8)], mirror(left(neckHalf - cm(.8), neckTop + cm(.6)))))
      lines.push(hemLine(cm(4.5)))
      ribs(hemY - cm(4.3), hemY - cm(.2), hemHalf - cm(1.5), cm(kind === 'knit' ? 1.4 : 2))
      lines.push(...both(cuffLine(cm(4.5))))
      if (kind === 'knit') lines.push(curve(left(chestHalf * .8, b.y(.3)), [center, b.y(.31)], mirror(left(chestHalf * .8, b.y(.3)))))
      if (kind === 'sweatshirt') lines.push(line(left(cm(1.4), neckTop + cm(2.4)), [center, neckTop + cm(5)], mirror(left(cm(1.4), neckTop + cm(2.4)))))
      if (kind === 'hoodie') {
        const hood = `M${pt(left(neckHalf + cm(5.5), seamY + cm(1.5)))} Q${pt(left(neckHalf + cm(5), neckTop - cm(5)))} ${pt(left(neckHalf - cm(.5), neckTop - cm(4)))} Q${pt(left(neckHalf - cm(1.5), neckTop + cm(4)))} ${pt([center, neckTop + cm(7)])} Q${pt(left(neckHalf + cm(1), neckTop + cm(3)))} ${pt(left(neckHalf + cm(5.5), seamY + cm(1.5)))} Z`
        fills.push(...both(hood).map(d => ({ d, tone: 'dark' })))
        lines.push(line(left(cm(1.5), neckTop + cm(7)), left(cm(1.8), neckTop + cm(20))), line(mirror(left(cm(1.5), neckTop + cm(7))), mirror(left(cm(1.8), neckTop + cm(20)))))
        const pocketTop = hemY - cm(20)
        lines.push(`M${pt(left(cm(12), hemY - cm(5)))} L${pt(left(cm(10), pocketTop))} L${pt(mirror(left(cm(10), pocketTop)))} L${pt(mirror(left(cm(12), hemY - cm(5))))}`)
      }
      break
    }
    case 'shirt': {
      const collar = `M${pt(left(neckHalf + cm(.4), neckTop - cm(.6)))} L${pt([center, neckTop + cm(4)])} L${pt(left(cm(1.6), neckTop + cm(7.5)))} L${pt(left(neckHalf + cm(2), neckTop + cm(3.2)))} Z`
      fills.push(...both(collar).map(d => ({ d })))
      lines.push(line([center - cm(1), neckTop + cm(4)], [center - cm(1), hemY + cm(2)]), line([center + cm(1.2), neckTop + cm(4)], [center + cm(1.2), hemY + cm(2)]))
      for (let y = neckTop + cm(10); y < hemY - cm(4); y += cm(9)) dots.push([center + cm(.1), y])
      lines.push(...both(cuffLine(cm(5))))
      if (layer !== 'inner') lines.push(line(left(chestHalf * .62, b.y(.3)), left(chestHalf * .25, b.y(.3)), left(chestHalf * .25, b.y(.3) + cm(11)), left(chestHalf * .62, b.y(.3) + cm(11))))
      break
    }
    case 'blazer':
    case 'coat': {
      const vY = Math.min(b.y(openings[kind]!.v), hemY - cm(8))
      const gapV = open ? cm(openings[kind]!.hem) * .7 : 0
      const lapel = `M${pt(left(neckHalf + cm(.2), neckTop + cm(.3)))} L${pt(left(gapV + cm(.2), vY))} L${pt(left(gapV + cm(4.5), vY - cm(kind === 'coat' ? 16 : 13)))} L${pt(left(neckHalf + cm(3), neckTop + cm(8)))} L${pt(left(neckHalf + cm(1.6), neckTop + cm(5)))} Z`
      fills.push(...both(lapel).map(d => ({ d, tone: 'dark' })))
      const pocketY = Math.min(b.hipY - cm(4), hemY - cm(12))
      lines.push(...both(line(left(chestHalf * .95, pocketY), left(chestHalf * .5, pocketY + cm(.5)))))
      if (kind === 'blazer') lines.push(line(mirror(left(chestHalf * .78, b.y(.3))), mirror(left(chestHalf * .42, b.y(.3) - cm(.5)))))
      dots.push(left(gapV + cm(1.4), vY + cm(9)), left(gapV + cm(1.4), vY + cm(kind === 'coat' ? 28 : 19)))
      lines.push(...both(cuffLine(cm(3))))
      break
    }
    case 'cardigan': {
      const gap = open ? cm(openings.cardigan!.hem) : 0
      ribs(hemY - cm(4), hemY - cm(.2), hemHalf - cm(1.5), cm(1.4))
      lines.push(...both(cuffLine(cm(4))))
      for (let y = b.y(.33); y < hemY - cm(5); y += cm(8)) dots.push(left(gap + cm(1.3), y))
      lines.push(...both(line(left(gap + cm(2.6), b.y(.31)), left(gap + cm(2.6), hemY))))
      break
    }
    case 'workJacket': {
      const gap = open ? cm(openings.workJacket!.hem) : 0
      const collar = `M${pt(left(neckHalf + cm(.2), neckTop - cm(.8)))} L${pt(left(gap + cm(.5), neckTop + cm(6)))} L${pt(left(gap + cm(3), neckTop + cm(10)))} L${pt(left(neckHalf + cm(3.5), neckTop + cm(4)))} Z`
      fills.push(...both(collar).map(d => ({ d, tone: 'dark' })))
      const pocket = (y: number, h: number) => `M${pt(left(chestHalf * .85, y))} L${pt(left(chestHalf * .35, y))} L${pt(left(chestHalf * .35, y + h))} L${pt(left(chestHalf * .85, y + h))} Z`
      lines.push(...both(pocket(b.y(.3), cm(11))), ...both(pocket(b.hipY - cm(14), cm(13))))
      stitches.push(...both(line(left(hemHalf - cm(.6), hemY - cm(1.5)), left(gap + cm(.4), hemY - cm(1.5)))))
      for (let y = neckTop + cm(10); y < hemY - cm(4); y += cm(11)) dots.push(left(gap + cm(1.1), y))
      lines.push(...both(cuffLine(cm(4))))
      break
    }
    case 'padding': {
      const gap = open ? cm(openings.padding!.hem) : 0
      // Quilting stays on the front panel, clear of where the sleeves overlap it.
      const front = (b.waistHalf + ease) * .95
      for (let y = b.y(.26); y < hemY - cm(3); y += cm(10)) lines.push(...both(curve(left(front, y), left((front + gap) / 2, y + cm(1.6)), left(gap + cm(.3), y))))
      const collar = `M${pt(left(neckHalf + cm(1.5), neckTop + cm(2)))} L${pt(left(neckHalf + cm(1), neckTop - cm(5)))} L${pt(left(gap + cm(.3), neckTop - cm(4)))} L${pt(left(gap + cm(.3), neckTop + cm(4)))} Z`
      fills.push(...both(collar).map(d => ({ d })))
      for (let d = start + cm(12); d < end - cm(4); d += cm(11)) {
        const p = along(b.arm, b.arm.map(() => 0), d)
        const n: P = [-p.dir[1], p.dir[0]]
        const h = sleeveHalf(d) - cm(.3)
        lines.push(...both(line([p.at[0] + n[0] * h, p.at[1] + n[1] * h], [p.at[0] - n[0] * h, p.at[1] - n[1] * h])))
      }
      break
    }
    case 'blouson': {
      const gap = open ? cm(openings.blouson!.hem) : 0
      ribs(hemY - cm(5), hemY - cm(.2), hemHalf - cm(1.2), cm(1.8))
      lines.push(...both(cuffLine(cm(5))))
      const collar = `M${pt(left(neckHalf + cm(1), neckTop + cm(1)))} L${pt(left(neckHalf + cm(.5), neckTop - cm(3)))} L${pt(left(gap + cm(.3), neckTop - cm(2)))} L${pt(left(gap + cm(.3), neckTop + cm(3)))} Z`
      fills.push(...both(collar).map(d => ({ d, tone: 'dark' })))
      lines.push(...both(line(left(chestHalf * .75, b.waistY - cm(6)), left(chestHalf * .6, b.waistY + cm(4)))))
      break
    }
  }
  return { fills, lines, stitches, dots }
}

// ── Bottoms ────────────────────────────────────────────────────────────

function lower(b: Body, item: Item, kind: GarmentKind): Shape {
  const { cm } = b
  const fit = fitOf(item)
  const ease = ({ slim: .8, wide: 2.6 } as Record<string, number>)[fit] ?? 1.6
  const waistY = b.y(.405)
  const waist = measured(item, 'waist')
  const waistHalf = Math.max(bodyHalfAt(b, waistY) + cm(.8), waist ? cm(waist * .75) / 2 : 0)
  const hipHalf = Math.max(b.hipHalf + cm(ease), waistHalf)
  const hemY = Math.min(waistY + cm(measured(item, 'length') ?? garmentKinds[kind].length), b.floor - cm(5.6))
  const legAt = (y: number) => {
    const [hip, knee, ankle] = b.leg
    const t = y <= knee[1] ? (y - hip[1]) / (knee[1] - hip[1]) : 1 + (y - knee[1]) / (ankle[1] - knee[1])
    const x = t <= 1 ? lerp(hip[0], knee[0], t) : lerp(knee[0], ankle[0], Math.min(t - 1, 1.2))
    return center - x
  }
  const kneeHalf = b.legHalves[1] + cm(({ slim: 1, wide: 4 } as Record<string, number>)[fit] ?? 2.2)
  const hem = measured(item, 'hem')
  const shorts = hemY < b.kneeY
  const hemHalf = hem ? cm(hem * .75) / 2
    : shorts ? lerp(hipHalf / 2, kneeHalf, (hemY - b.crotchY) / (b.kneeY - b.crotchY)) + cm(1.5)
      : ({ slim: b.legHalves[2] + cm(2.3), wide: kneeHalf * 1.2 } as Record<string, number>)[fit] ?? kneeHalf * .93
  const crotch = b.crotchY + cm(1.5)
  const outer: P[] = [left(waistHalf, waistY), left(hipHalf, b.hipY)]
  const inner: P[] = [left(cm(.4), crotch)]
  if (!shorts) {
    outer.push(left(Math.max(legAt(b.kneeY) + kneeHalf, fit === 'wide' ? hipHalf * .97 : 0), b.kneeY))
    inner.unshift(left(Math.max(cm(.4), legAt(b.kneeY) - kneeHalf), b.kneeY))
  }
  outer.push(left(Math.max(legAt(hemY) + hemHalf, fit === 'wide' && !shorts ? hipHalf * .98 : 0), hemY))
  inner.unshift(left(Math.max(cm(.4), legAt(hemY) - hemHalf), hemY))
  const half = [...outer, ...inner]
  const d = `M${half.map(pt).join(' L')} L${[...half].reverse().map(mirror).map(pt).join(' L')} Z`

  const lines = [line(left(waistHalf, waistY + cm(3.6)), mirror(left(waistHalf, waistY + cm(3.6))))]
  for (const off of [waistHalf * .85, waistHalf * .35]) lines.push(...both(line(left(off, waistY), left(off, waistY + cm(3.6)))))
  lines.push(`M${pt([center + cm(.6), waistY + cm(3.6)])} L${pt([center + cm(.6), crotch - cm(6)])} Q${pt([center + cm(.6), crotch - cm(2)])} ${pt([center - cm(.5), crotch - cm(1.5)])}`)
  const hemLine = (inset: number) => both(line(left(legAt(hemY) + hemHalf - cm(.3), hemY - inset), left(Math.max(cm(.4), legAt(hemY) - hemHalf) + cm(.3), hemY - inset)))
  const stitches: string[] = []
  switch (kind) {
    case 'slacks':
      lines.push(...both(line(left(waistHalf * .75, waistY + cm(3.6)), left(hipHalf * .92, b.hipY - cm(4)))))
      lines.push(...both(line(left(legAt(b.hipY), b.hipY - cm(2)), left(legAt(hemY), hemY))))
      break
    case 'chino':
      lines.push(...both(line(left(waistHalf * .78, waistY + cm(3.6)), left(hipHalf * .95, b.hipY - cm(5)))), ...hemLine(cm(3)))
      break
    case 'denim':
      lines.push(...both(curve(left(waistHalf * .95, waistY + cm(3.6)), left(waistHalf * .7, waistY + cm(5)), left(waistHalf * .6, waistY + cm(11)))))
      stitches.push(...hemLine(cm(1.6)), line(left(waistHalf, waistY + cm(1.6)), mirror(left(waistHalf, waistY + cm(1.6)))))
      break
    case 'shorts':
      lines.push(...hemLine(cm(2.5)), ...both(line(left(waistHalf * .78, waistY + cm(3.6)), left(hipHalf * .95, b.hipY - cm(5)))))
      break
  }
  return { fills: [{ d }], lines, stitches }
}

// ── Shoes ──────────────────────────────────────────────────────────────

function shoes(b: Body, kind: GarmentKind): Shape {
  const { cm } = b
  const x = b.leg[2][0]
  const base = b.floor
  const half = cm(kind === 'derby' ? 5.4 : 6)
  const height = cm(kind === 'derby' ? 6.8 : 8.2)
  const sole = cm(kind === 'sneaker' ? 1.9 : 1)
  const fills: Fill[] = []
  const lines: string[] = []
  if (kind === 'boots') {
    const shaft = `M${pt([x - cm(4.6), base - height + cm(1)])} L${pt([x - cm(4.4), b.ankleY - cm(10)])} L${pt([x + cm(4.4), b.ankleY - cm(10)])} L${pt([x + cm(4.6), base - height + cm(1)])} Z`
    fills.push(...both(shaft).map(d => ({ d })))
  }
  const upper = `M${pt([x - half, base - sole])} C${pt([x - half, base - height * .95])} ${pt([x - half * .55, base - height])} ${pt([x, base - height])} C${pt([x + half * .55, base - height])} ${pt([x + half, base - height * .95])} ${pt([x + half, base - sole])} Z`
  const bottom = `M${pt([x - half - cm(.3), base - sole])} L${pt([x + half + cm(.3), base - sole])} L${pt([x + half + cm(.1), base])} L${pt([x - half - cm(.1), base])} Z`
  fills.push(...both(upper).map(d => ({ d })), ...both(bottom).map(d => ({ d, tone: kind === 'sneaker' ? '#f1efe9' : '#29231f', shade: false })))
  if (kind !== 'boots') {
    const collar = `M${pt([x - half * .45, base - height + cm(1.2)])} Q${pt([x, base - height - cm(.4)])} ${pt([x + half * .45, base - height + cm(1.2)])} Q${pt([x, base - height + cm(2.6)])} ${pt([x - half * .45, base - height + cm(1.2)])} Z`
    fills.push(...both(collar).map(d => ({ d, tone: 'shadow', shade: false })))
  }
  for (let i = 0; i < 3; i++) {
    const y = base - height + cm(2.6 + i * 1.3)
    lines.push(...both(line([x - half * .3, y], [x + half * .3, y])))
  }
  if (kind === 'derby') lines.push(...both(curve([x - half * .6, base - height * .55], [x - half * .2, base - height * .7], [x - half * .35, base - sole - cm(.6)])))
  return { fills, lines }
}

// ── Outfit ─────────────────────────────────────────────────────────────

export function garmentShape(b: Body, item: Item, slot: Slot, open: boolean): Shape {
  const kind = garmentKind(item)
  if (item.category === 'bottom') return lower(b, item, kind)
  if (item.category === 'shoes') return shoes(b, kind)
  return upper(b, item, kind, slot === 'inner' ? 'inner' : item.category === 'outer' ? 'outer' : 'top', open)
}

export function tones(color: string) {
  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : '#8b847c'
  const value = Number.parseInt(hex.slice(1), 16)
  const channels = [value >> 16, (value >> 8) & 255, value & 255]
  const mix = (target: number, amount: number) => '#' + channels.map(c => Math.round(c + (target - c) * amount).toString(16).padStart(2, '0')).join('')
  const dark = (.299 * channels[0] + .587 * channels[1] + .114 * channels[2]) / 255 < .3
  return {
    base: hex,
    line: dark ? mix(255, .26) : mix(0, .34),
    detail: dark ? mix(255, .2) : mix(0, .24),
    dark: dark ? mix(255, .08) : mix(0, .1),
    shadow: dark ? mix(0, .45) : mix(0, .38),
  }
}
