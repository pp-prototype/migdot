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

export function removeBackground(source: ImageData, tolerance: number) {
  const { width, height, data } = source
  const result = new ImageData(new Uint8ClampedArray(data), width, height)
  const corners = [0, width - 1, (height - 1) * width, width * height - 1].map(pixel => data.slice(pixel * 4, pixel * 4 + 3))
  const seen = new Uint8Array(width * height)
  const queue: number[] = []
  function visit(pixel: number) {
    if (seen[pixel]) return
    seen[pixel] = 1
    const i = pixel * 4
    if (data[i + 3] && !corners.some(color => Math.max(
      Math.abs(data[i] - color[0]), Math.abs(data[i + 1] - color[1]), Math.abs(data[i + 2] - color[2]),
    ) <= tolerance)) return
    result.data[i + 3] = 0
    queue.push(pixel)
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    visit(y * width)
    visit(y * width + width - 1)
  }
  for (let i = 0; i < queue.length; i++) {
    const pixel = queue[i]
    if (pixel % width > 0) visit(pixel - 1)
    if (pixel % width < width - 1) visit(pixel + 1)
    if (pixel >= width) visit(pixel - width)
    if (pixel < (height - 1) * width) visit(pixel + width)
  }
  return result
}

export function exportCutout(image: ImageData) {
  const { width, height, data } = image
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue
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
