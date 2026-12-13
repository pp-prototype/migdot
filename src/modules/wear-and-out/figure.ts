import type { Category, Profile, Slot } from './wardrobe'

// The mannequin is drawn in one coordinate space (viewBox 220×400, centre x 110), its landmarks
// set by the avatar's height, shoulder width and build. Garment photos go on it through guide
// frames: each category's frame has marks (shoulders, waist, hem, ground) that map to the body.

export type P = [number, number]
export const center = 110
const crown = 10
const span = 374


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

// ── Guide frames ───────────────────────────────────────────────────────

/**
 * A category's guide frame. Widths are fractions of the frame width W, heights of H = W × aspect.
 * Tops line up by the shoulder points, bottoms by waistband and hem, shoes by the ground line.
 */
export const guides = {
  top: { aspect: 1, marks: [[.3, .12], [.7, .12], [.5, .07]], lines: [.12], hint: '어깨 양 끝을 두 점에, 목 가운데를 위 점에 맞춰 주세요.' },
  outer: { aspect: 1.2, marks: [[.3, .1], [.7, .1], [.5, .055]], lines: [.1], hint: '어깨 양 끝을 두 점에, 목 가운데를 위 점에 맞춰 주세요.' },
  bottom: { aspect: 2, marks: [[.15, .04], [.85, .04]], lines: [.04, .96], hint: '허리선을 윗선에, 긴 바지는 밑단을 아랫선에 맞춰 주세요.' },
  shoes: { aspect: .5, marks: [], lines: [.9], hint: '한 켤레를 앞에서 나란히 두고 밑창을 선에 맞춰 주세요.' },
} satisfies Record<Category, { aspect: number; marks: [number, number][]; lines: number[]; hint: string }>

/** Where a category's frame lands on the body, in viewBox units. */
export function frameBox(b: Body, category: Category, slot: Slot) {
  const { cm } = b
  if (category === 'bottom') {
    const waistY = b.y(.405)
    const height = (b.floor - cm(5) - waistY) / (.96 - .04)
    return { x: center - height / guides.bottom.aspect / 2, y: waistY - .04 * height, width: height / guides.bottom.aspect, height }
  }
  if (category === 'shoes') {
    const width = 2 * (center - b.leg[2][0] + cm(7)) / .8
    const height = width * guides.shoes.aspect
    return { x: center - width / 2, y: b.floor - .9 * height, width, height }
  }
  // An inner sits a touch inside the top, an outer a touch outside it.
  const guide = guides[category]
  const width = 2 * b.shoulderHalf * (slot === 'inner' ? .97 : category === 'outer' ? 1.07 : 1) / .4
  const height = width * guide.aspect
  return { x: center - width / 2, y: b.shoulderY - guide.marks[0][1] * height - (category === 'outer' ? cm(.6) : 0), width, height }
}
