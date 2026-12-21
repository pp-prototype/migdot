import { isDay, type Day } from './model'

export type TakenAt = { day: Day; time: string }

/**
 * When a JPEG was taken, from its EXIF DateTimeOriginal (or the camera's DateTime).
 * Only this is read: the photo is redrawn before upload, which drops every EXIF field, location included.
 * The value is the camera's local time, which is what the person remembers. Anything unreadable gives null.
 */
export function readTakenAt(buffer: ArrayBuffer): TakenAt | null {
  try {
    const view = new DataView(buffer)
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null
    let at = 2
    while (at + 4 <= view.byteLength) {
      const marker = view.getUint16(at)
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null
      const length = view.getUint16(at + 2)
      if (marker === 0xffe1 && ascii(view, at + 4, 6) === 'Exif\0\0') return fromTiff(view, at + 10)
      at += 2 + length
    }
  } catch {
    // A short or broken header: the caller falls back to today.
  }
  return null
}

function fromTiff(view: DataView, tiff: number): TakenAt | null {
  const order = view.getUint16(tiff)
  if (order !== 0x4949 && order !== 0x4d4d) return null
  const little = order === 0x4949
  const u16 = (at: number) => view.getUint16(at, little)
  const u32 = (at: number) => view.getUint32(at, little)
  /** The value of `tag` in the IFD at `offset` (from the TIFF start): an offset for pointers, else the ASCII text. */
  const find = (offset: number, tag: number) => {
    const ifd = tiff + offset
    const count = u16(ifd)
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12
      if (u16(entry) === tag) return entry
    }
    return null
  }
  const text = (entry: number) => {
    const length = u32(entry + 4)
    const at = length > 4 ? tiff + u32(entry + 8) : entry + 8
    return ascii(view, at, length)
  }
  const ifd0 = u32(tiff + 4)
  const pointer = find(ifd0, 0x8769)
  const original = pointer !== null ? find(u32(pointer + 8), 0x9003) : null
  const fallback = find(ifd0, 0x0132)
  for (const entry of [original, fallback]) {
    if (entry === null) continue
    const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(text(entry))
    const day = match && `${match[1]}-${match[2]}-${match[3]}`
    if (match && day && isDay(day)) return { day, time: `${match[4]}:${match[5]}` }
  }
  return null
}

function ascii(view: DataView, at: number, length: number) {
  let out = ''
  for (let i = 0; i < length && at + i < view.byteLength; i++) out += String.fromCharCode(view.getUint8(at + i))
  return out
}
