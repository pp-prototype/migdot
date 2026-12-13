import { useEffect, useState } from 'react'
import { autoFrame, readPhoto } from './photo'
import type { Frame, Item } from './wardrobe'

// Frames worked out from photos that were saved without one (older items, sample and basic art).
const autoFrames = new Map<string, Frame>()

/** Shoes are shown from their product photo; everything else from the cut-out. */
export const wornPhoto = (item: Item) => item.category === 'shoes' ? item.boardPhoto ?? item.photo : item.photo

export function useFrame(item: Item, src: string | undefined) {
  const key = `${item.category}|${src}`
  const [found, setFound] = useState<{ key: string; frame: Frame }>()
  useEffect(() => {
    if (item.frame || !src || autoFrames.has(key)) return
    let live = true
    void readPhoto(src).then(image => {
      const frame = autoFrame(image, item.category)
      autoFrames.set(key, frame)
      if (live) setFound({ key, frame })
    }).catch(() => undefined)
    return () => { live = false }
  }, [item.frame, item.category, src, key])
  return item.frame ?? autoFrames.get(key) ?? (found?.key === key ? found.frame : undefined)
}
