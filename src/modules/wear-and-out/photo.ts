import { guides } from './figure'
import type { Category, Frame } from './wardrobe'

const lastIndex = (counts: number[], min: number) => {
  for (let i = counts.length - 1; i >= 0; i--) if (counts[i] > min) return i
  return -1
}

/**
 * Places a cut-out garment in its category's guide frame without user input: tops by the width
 * just below the collar (the shoulders), bottoms by waistband-to-hem length, shoes by their width.
 */
export function autoFrame(image: ImageData, category: Category): Frame {
  const { width, height, data } = image
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] > 8
  // Row and column coverage; stray specks left by the background cut are ignored.
  const rows = new Array<number>(height).fill(0)
  const cols = new Array<number>(width).fill(0)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (opaque(x, y)) { rows[y]++; cols[x]++ }
  const rowMin = width * .02
  const colMin = height * .02
  let top = rows.findIndex(n => n > rowMin)
  let bottom = lastIndex(rows, rowMin)
  const left = cols.findIndex(n => n > colMin)
  const right = lastIndex(cols, colMin)
  if (top < 0 || left < 0) { top = height; bottom = -1 }
  const extent = (y: number) => {
    let start = -1, end = -1
    for (let x = left; x <= right; x++) if (opaque(x, y)) { if (start < 0) start = x; end = x }
    return start < 0 ? { start: 0, end: -1, span: 0 } : { start, end, span: end - start + 1 }
  }
  const aspect = height / width
  const guide = guides[category]
  if (bottom < top || right < left) return { x: .5, y: .5, scale: .8, aspect }
  const across = (x: number) => .5 + (.5 - x / width)
  if (category === 'bottom') {
    const tall = (guide.lines[1] - guide.lines[0]) / ((bottom - top + 1) / height)
    const scale = tall * guide.aspect / aspect
    return { x: across((left + right + 1) / 2) * scale + (1 - scale) * .5, y: guide.lines[0] - top / height * tall + tall / 2, scale, aspect }
  }
  if (category === 'shoes') {
    const scale = .8 / ((right - left + 1) / width)
    const tall = scale * aspect / guide.aspect
    return { x: across((left + right + 1) / 2) * scale + (1 - scale) * .5, y: guide.lines[0] - (bottom + 1) / height * tall + tall / 2, scale, aspect }
  }
  // The shoulders: the first row, from the top, that reaches half the garment's widest row.
  let widest = 0
  for (let y = top; y <= bottom; y++) widest = Math.max(widest, extent(y).span)
  let row = top
  while (row < bottom && extent(row).span < widest * .5) row++
  row = Math.min(bottom, row + Math.round((bottom - top) * .02))
  const shoulders = extent(row)
  const span = shoulders.span || (right - left + 1) * .6
  const middle = shoulders.span ? (shoulders.start + shoulders.end + 1) / 2 : (left + right + 1) / 2
  const scale = .4 / (span / width)
  const tall = scale * aspect / guide.aspect
  return { x: across(middle) * scale + (1 - scale) * .5, y: guide.marks[0][1] - row / height * tall + tall / 2, scale, aspect }
}

export function photoURL(value: string) {
  const url = new URL(value.trim())
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('HTTPS 이미지 주소를 입력해 주세요.')
  return url.href
}

export async function readPhoto(url: string): Promise<ImageData> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

type RGB = [number, number, number]

function distance(data: Uint8ClampedArray, i: number, color: RGB) {
  return Math.max(Math.abs(data[i] - color[0]), Math.abs(data[i + 1] - color[1]), Math.abs(data[i + 2] - color[2]))
}

// The largest group of similar colors along the photo's border. A garment touching the
// edge contributes border samples too, but the backdrop is the color that recurs most.
function backgroundColors(source: ImageData, tolerance: number) {
  const { width, height, data } = source
  const samples: RGB[] = []
  const steps = 24
  for (let step = 0; step < steps; step++) {
    const x = Math.round(step * (width - 1) / (steps - 1))
    const y = Math.round(step * (height - 1) / (steps - 1))
    for (const pixel of [x, (height - 1) * width + x, y * width, y * width + width - 1]) {
      const i = pixel * 4
      if (data[i + 3] < 128) continue
      samples.push([data[i], data[i + 1], data[i + 2]])
    }
  }
  const near = (a: RGB, b: RGB) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) <= tolerance
  let seed: RGB | undefined
  let best = 0
  for (const color of samples) {
    const count = samples.filter(other => near(color, other)).length
    if (count > best) { best = count; seed = color }
  }
  return seed ? samples.filter(color => near(color, seed)) : []
}

// Removes the background around the garment without user input: floods inward from the
// border through pixels close to the dominant border colors, then softens the cut edge.
export function autoRemoveBackground(source: ImageData) {
  const { width, height, data } = source
  for (const tolerance of [38, 24, 14]) {
    const palette = backgroundColors(source, tolerance)
    if (!palette.length) continue
    const result = new ImageData(new Uint8ClampedArray(data), width, height)
    const seen = new Uint8Array(width * height)
    const queue: number[] = []
    const visit = (pixel: number) => {
      if (seen[pixel]) return
      seen[pixel] = 1
      const i = pixel * 4
      if (data[i + 3] >= 128 && !palette.some(color => distance(data, i, color) <= tolerance)) return
      result.data[i + 3] = 0
      queue.push(pixel)
    }
    for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x) }
    for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1) }
    for (let n = 0; n < queue.length; n++) {
      const pixel = queue[n]
      if (pixel % width > 0) visit(pixel - 1)
      if (pixel % width < width - 1) visit(pixel + 1)
      if (pixel >= width) visit(pixel - width)
      if (pixel < (height - 1) * width) visit(pixel + width)
    }
    const kept = 1 - queue.length / (width * height)
    // Nearly everything removed means the garment matched the background; retry stricter.
    if (kept < .04) continue
    if (kept > .97) return source
    for (let pixel = 0; pixel < width * height; pixel++) {
      const i = pixel * 4
      if (!result.data[i + 3]) continue
      const x = pixel % width
      const clear = (x > 0 && !result.data[i - 1]) || (x < width - 1 && !result.data[i + 7])
        || (pixel >= width && !result.data[i - width * 4 + 3]) || (pixel < (height - 1) * width && !result.data[i + width * 4 + 3])
      if (clear) result.data[i + 3] = Math.min(result.data[i + 3], 140)
    }
    return result
  }
  return source
}

/** The garment's main color: the most common color among the kept (opaque) pixels. */
export function dominantColor(image: ImageData) {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>()
  const { data } = image
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue
    const key = (data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4
    const bucket = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    bucket.n++
    bucket.r += data[i]
    bucket.g += data[i + 1]
    bucket.b += data[i + 2]
    counts.set(key, bucket)
  }
  let best: { n: number; r: number; g: number; b: number } | undefined
  for (const bucket of counts.values()) if (!best || bucket.n > best.n) best = bucket
  if (!best) return undefined
  return '#' + [best.r, best.g, best.b].map(sum => Math.round(sum / best.n).toString(16).padStart(2, '0')).join('')
}

/** The whole image, background included, as a compact WEBP data URL. */
export function exportImage(image: ImageData) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  return canvas.toDataURL('image/webp', .82)
}

export function exportCutout(image: ImageData) {
  const { width, height, data } = image
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 8) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < left) return ''
  const canvas = document.createElement('canvas')
  canvas.width = right - left + 1
  canvas.height = bottom - top + 1
  canvas.getContext('2d')!.putImageData(image, -left, -top)
  return canvas.toDataURL('image/webp', .82)
}
