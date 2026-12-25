/** A picked photo shrunk to WebP, or to JPEG where the caller allows it. */
export type PreparedPhoto = { blob: Blob; width: number; height: number; type: 'image/webp' | 'image/jpeg' }

type Options = {
  /**
   * Safari, and every browser on iPhone, cannot encode WebP from a canvas: toBlob hands back a PNG.
   * A caller whose storage takes JPEG passes true and gets a JPEG there instead of an error.
   */
  jpegFallback?: boolean
  /** Smaller than the usual 1600px for photos only seen small. */
  longEdge?: number
  /** A tighter size cap than 2 MB. A busy photo gets a lower quality, then fewer pixels, until it fits. */
  maxBytes?: number
}

export const PHOTO_LONG_EDGE = 1600
const MAX_INPUT = 20 * 1024 * 1024
const MAX_OUTPUT = 2 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

/** Size that fits the long edge without upscaling. */
export function fitWithin(width: number, height: number, longEdge = PHOTO_LONG_EDGE) {
  const scale = Math.min(1, longEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))

/**
 * Shrinks a picked photo to a WebP of at most 1600px on the long edge. Redrawing on a canvas also drops
 * EXIF, including where the photo was taken.
 */
export async function preparePhoto(file: File, { jpegFallback = false, longEdge = PHOTO_LONG_EDGE, maxBytes = MAX_OUTPUT }: Options = {}): Promise<PreparedPhoto> {
  if (file.type && !ACCEPTED.includes(file.type)) throw new Error('JPG, PNG, WebP 사진만 올릴 수 있어요')
  if (file.size > MAX_INPUT) throw new Error('20MB보다 큰 사진은 올릴 수 없어요')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('이 사진을 읽지 못했어요 · JPG나 PNG로 바꿔 올려 주세요')
  }
  const size = fitWithin(bitmap.width, bitmap.height, longEdge)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  let type: PreparedPhoto['type'] = 'image/webp'
  const probe = await encode(canvas, type, 0.82)
  if (!probe || probe.type !== type) {
    if (!jpegFallback) {
      bitmap.close()
      throw new Error('이 브라우저에서는 사진을 줄이지 못했어요')
    }
    // JPEG has no transparency: a see-through PNG would turn black, so it sits on white.
    type = 'image/jpeg'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, size.width, size.height)
    context.drawImage(bitmap, 0, 0, size.width, size.height)
  }
  bitmap.close()
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = type === 'image/webp' && quality === 0.82 ? probe : await encode(canvas, type, quality)
    if (!blob || blob.type !== type) throw new Error('이 브라우저에서는 사진을 줄이지 못했어요')
    if (blob.size <= maxBytes) return { blob, type, ...size }
  }
  for (let scale = 0.8; scale > 0.3; scale *= 0.8) {
    const smaller = document.createElement('canvas')
    smaller.width = Math.max(1, Math.round(size.width * scale))
    smaller.height = Math.max(1, Math.round(size.height * scale))
    smaller.getContext('2d')!.drawImage(canvas, 0, 0, smaller.width, smaller.height)
    const blob = await encode(smaller, type, 0.6)
    if (blob?.type === type && blob.size <= maxBytes) return { blob, type, width: smaller.width, height: smaller.height }
  }
  throw new Error('사진이 너무 커요 · 다른 사진을 골라 주세요')
}
