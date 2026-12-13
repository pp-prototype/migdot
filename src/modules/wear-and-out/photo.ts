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
