import { useId } from 'react'
import { bodyOf, frameBox, guides, mannequin, type Body } from './figure'
import { useFrame, wornPhoto } from './frame'
import { usePhotoSource } from './photoSource'
import { slotCategory, type Item, type Outfit, type Profile, type Slot } from './wardrobe'
import s from './wear.module.css'

// Shoes go under the trouser hem, the arms under the sleeves, the inner under the top.
const below: Slot[] = ['shoes', 'bottom']
const above: Slot[] = ['inner', 'top', 'outer']

function PhotoLayer({ item, slot, body, open, ids }: { item: Item; slot: Slot; body: Body; open: boolean; ids: { shadow: string; open: string } }) {
  const src = usePhotoSource()(wornPhoto(item))
  const frame = useFrame(item, src)
  if (!src || !frame) return null
  const category = slotCategory(slot)
  const box = frameBox(body, category, slot)
  const width = frame.scale * box.width
  const height = width * frame.aspect
  const image = <image href={src} x={box.x + frame.x * box.width - width / 2} y={box.y + frame.y * box.height - height / 2}
    width={width} height={height} preserveAspectRatio="none" />
  // Worn over a top, an outer hangs open from below the collar so the top shows through.
  const clip = open && category === 'outer' ? ids.open : undefined
  return <g data-slot={slot} aria-label={item.name} role="img" filter={`url(#${ids.shadow})`} clipPath={clip && `url(#${clip})`}>{image}</g>
}

/** The avatar wearing the outfit's photos, each placed through its category's guide frame. */
export function Fitting({ outfit, profile }: { outfit: Outfit; profile: Profile }) {
  const id = useId().replaceAll(':', '')
  const body = bodyOf(profile)
  const figure = mannequin(body)
  const ids = { skin: `${id}-skin`, shadow: `${id}-shadow`, open: `${id}-open`, floor: `${id}-floor` }
  const outer = frameBox(body, 'outer', 'outer')
  const band = outer.width * .045
  const collar = outer.y + guides.outer.lines[0] * outer.height + body.cm(4)
  const layer = (slot: Slot) => {
    const item = outfit[slot]
    return item?.photo && item.photoEdited
      ? <PhotoLayer key={slot} item={item} slot={slot} body={body} open={Boolean(outfit.top ?? outfit.inner)} ids={ids} />
      : null
  }
  const skin = (paths: string[], outline: boolean) => <g fill={outline ? '#8d7a6a' : `url(#${ids.skin})`}
    stroke={outline ? '#8d7a6a' : undefined} strokeOpacity=".55" strokeWidth="1.2" strokeLinejoin="round">
    {paths.map((d, index) => <path key={index} d={d} />)}
  </g>
  const bodyParts = [...figure.legs, ...figure.feet, figure.torso, figure.neck, figure.head]
  return <div className={s.figure}>
    <svg viewBox="0 0 220 400" role="img" aria-label={`키 ${profile.height}cm 마네킹`}>
      <defs>
        {/* One light across the whole figure, so torso, limbs and head shade as a single body. */}
        <linearGradient id={ids.skin} gradientUnits="userSpaceOnUse" x1="52" x2="168" y1="0" y2="0">
          <stop offset="0" stopColor="#b9aa9a" /><stop offset=".38" stopColor="#e4d9cc" />
          <stop offset=".6" stopColor="#efe7dc" /><stop offset="1" stopColor="#c2b3a3" />
        </linearGradient>
        <radialGradient id={ids.floor}>
          <stop offset="0" stopColor="#4d3a2c" stopOpacity=".28" /><stop offset="1" stopColor="#4d3a2c" stopOpacity="0" />
        </radialGradient>
        {/* A soft contact shadow keeps the cut-outs from looking pasted on. */}
        <filter id={ids.shadow} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy=".8" stdDeviation="1.1" floodColor="#3b2a1f" floodOpacity=".28" />
        </filter>
        <clipPath id={ids.open} clipPathUnits="userSpaceOnUse">
          <rect x="0" y="0" width="220" height={collar} />
          <rect x="0" y="0" width={110 - band} height="400" />
          <rect x={110 + band} y="0" width={110 - band} height="400" />
        </clipPath>
      </defs>
      <ellipse cx="110" cy={body.floor} rx="54" ry="7" fill={`url(#${ids.floor})`} />
      {/* Outline pass, then a fill pass on top, so the parts read as one smooth figure. */}
      {skin(bodyParts, true)}
      {skin(bodyParts, false)}
      {below.map(layer)}
      {skin(figure.arms, true)}
      {skin(figure.arms, false)}
      {above.map(layer)}
    </svg>
  </div>
}

export function ItemPreview({ item }: { item: Item }) {
  const src = usePhotoSource()(item.boardPhoto ?? item.photo)
  return <div className={s.itemImage}>
    {src ? <img src={src} alt={item.name} /> : <span>{item.photo ? '사진 불러오는 중' : '사진 없음'}</span>}
  </div>
}
