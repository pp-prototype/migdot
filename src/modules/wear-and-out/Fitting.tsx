import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { drawMannequin } from './mannequin'
import { sampleItems } from './samples'
import { defaultPlacement, type Category, type Item, type Outfit, type Profile } from './wardrobe'
import s from './wear.module.css'

const layerOrder: Category[] = ['shoes', 'bottom', 'top', 'outer']
const fitWidths: Record<string, number> = { 슬림: .94, 오버: 1.1, 와이드: 1.14 }

export function Fitting({ outfit, profile }: { outfit: Outfit; profile: Profile }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (ref.current) drawMannequin(ref.current, profile)
  }, [profile])
  return <div className={s.figure} data-shape={profile.shape}>
    <canvas ref={ref} width={440} height={800} role="img" aria-label="175cm 전신 마네킹" />
    {layerOrder.map(category => {
      const item = outfit[category]
      const placement = item?.placement ?? defaultPlacement[category]
      return item?.photo && item.photoEdited && <img key={category} alt={item.name} src={item.photo}
        className={s.photoLayer} data-slot={category}
        data-sample={sampleItems.some(sample => sample.id === item.id && sample.photo === item.photo)}
        style={{
          '--fit': fitWidths[item.fit] ?? 1,
          left: `${placement.x}%`, top: `${placement.y}%`,
          width: `${placement.width}%`, height: `${placement.height}%`,
        } as CSSProperties} draggable={false} />
    })}
  </div>
}

export function ItemPreview({ item }: { item: Item }) {
  return <div className={s.itemImage}>
    {item.photo ? <img src={item.boardPhoto ?? item.photo} alt={item.name} /> : <span>사진 없음</span>}
  </div>
}
