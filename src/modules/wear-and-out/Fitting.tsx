import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { drawMannequin } from './mannequin'
import { usePhotoSource } from './photoSource'
import { sampleItems } from './samples'
import { defaultPlacement, slotCategory, type Item, type Outfit, type Profile, type Slot } from './wardrobe'
import s from './wear.module.css'

// Shoes sit over the trouser hem so their shape stays visible; the inner sits under the top.
const layerOrder: Slot[] = ['bottom', 'shoes', 'inner', 'top', 'outer']
const fitWidths: Record<string, number> = { 슬림: .94, 오버: 1.1, 와이드: 1.14 }

export function Fitting({ outfit, profile }: { outfit: Outfit; profile: Profile }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const photo = usePhotoSource()
  useLayoutEffect(() => {
    if (ref.current) drawMannequin(ref.current, profile)
  }, [profile])
  return <div className={s.figure} data-shape={profile.shape}>
    <canvas ref={ref} width={440} height={800} role="img" aria-label="175cm 전신 마네킹" />
    {layerOrder.map(slot => {
      const item = outfit[slot]
      const category = slotCategory(slot)
      const placement = item?.placement ?? defaultPlacement[category]
      if (!item?.photo || !item.photoEdited) return null
      // Shoes are shown as photographed (product angle), never squashed into a top-down view.
      const shoes = category === 'shoes'
      const src = photo(shoes ? item.boardPhoto ?? item.photo : item.photo)
      if (!src) return null
      return <img key={slot} alt={item.name} src={src}
        className={s.photoLayer} data-slot={slot}
        data-sample={!shoes && sampleItems.some(sample => sample.id === item.id && sample.photo === item.photo)}
        data-open={slot === 'outer' && Boolean(outfit.top ?? outfit.inner)}
        style={{
          '--fit': fitWidths[item.fit] ?? 1,
          left: `${placement.x}%`, top: `${placement.y}%`,
          width: `${placement.width}%`, height: `${placement.height}%`,
        } as CSSProperties} draggable={false} />
    })}
  </div>
}

export function ItemPreview({ item }: { item: Item }) {
  const src = usePhotoSource()(item.boardPhoto ?? item.photo)
  return <div className={s.itemImage}>
    {src ? <img src={src} alt={item.name} /> : <span>{item.photo ? '사진 불러오는 중' : '사진 없음'}</span>}
  </div>
}
