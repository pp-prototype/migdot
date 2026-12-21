/** A picked photo shrunk to WebP. */
export type PreparedPhoto = { blob: Blob; width: number; height: number }

export const PHOTO_LONG_EDGE = 1600
const MAX_INPUT = 20 * 1024 * 1024
const MAX_OUTPUT = 2 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

/** Size that fits the long edge without upscaling. */
export function fitWithin(width: number, height: number, longEdge = PHOTO_LONG_EDGE) {
  const scale = Math.min(1, longEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * Shrinks a picked photo to a WebP of at most 1600px on the long edge. Redrawing on a canvas also drops
 * EXIF, including where the photo was taken.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (file.type && !ACCEPTED.includes(file.type)) throw new Error('JPG, PNG, WebP 사진만 올릴 수 있어요')
  if (file.size > MAX_INPUT) throw new Error('20MB보다 큰 사진은 올릴 수 없어요')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('이 사진을 읽지 못했어요 · JPG나 PNG로 바꿔 올려 주세요')
  }
  const size = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', quality))
    if (!blob || blob.type !== 'image/webp') throw new Error('이 브라우저에서는 사진을 줄이지 못했어요')
    if (blob.size <= MAX_OUTPUT) return { blob, ...size }
  }
  throw new Error('사진이 너무 커요 · 다른 사진을 골라 주세요')
}
