import { Fragment, useId } from 'react'
import { bodyOf, garmentKind, garmentShape, mannequin, tones } from './figure'
import { usePhotoSource } from './photoSource'
import type { Item, Outfit, Profile, Slot } from './wardrobe'
import s from './wear.module.css'

// Shoes go under the trouser hem, arms under the sleeves; the inner sits under the top.
const below: Slot[] = ['shoes', 'bottom']
const above: Slot[] = ['inner', 'top', 'outer']

function Garment({ item, slot, open, body, shade }: { item: Item; slot: Slot; open: boolean; body: ReturnType<typeof bodyOf>; shade: string }) {
  const shape = garmentShape(body, item, slot, open)
  const tone = tones(item.color)
  const fill = (value = 'base') => value in tone ? tone[value as keyof typeof tone] : value
  return <g data-slot={slot} data-kind={garmentKind(item)} data-color={tone.base} aria-label={item.name}>
    {shape.fills.map((part, index) => <Fragment key={index}>
      <path d={part.d} fill={fill(part.tone)} stroke={tone.line} strokeWidth=".7" strokeLinejoin="round" />
      {part.shade !== false && <path d={part.d} fill={`url(#${shade})`} />}
    </Fragment>)}
    {shape.lines.length > 0 && <path d={shape.lines.join(' ')} fill="none" stroke={tone.detail} strokeWidth=".6" strokeLinecap="round" strokeLinejoin="round" />}
    {shape.stitches?.length ? <path d={shape.stitches.join(' ')} fill="none" stroke="#cf9a52" strokeWidth=".55" strokeDasharray="1.6 1.2" /> : null}
    {shape.dots?.map(([cx, cy], index) => <circle key={index} cx={cx} cy={cy} r=".95" fill={tone.detail} stroke={tone.line} strokeWidth=".3" />)}
  </g>
}

/** The avatar wearing the outfit, every piece drawn as an illustration from its kind, fit and measurements. */
export function Fitting({ outfit, profile }: { outfit: Outfit; profile: Profile }) {
  const id = useId().replaceAll(':', '')
  const body = bodyOf(profile)
  const figure = mannequin(body)
  const skin = `${id}-skin`
  const shade = `${id}-shade`
  const open = Boolean(outfit.top ?? outfit.inner)
  const layer = (slot: Slot) => {
    const item = outfit[slot]
    return item ? <Garment key={slot} item={item} slot={slot} open={slot === 'outer' && open} body={body} shade={shade} /> : null
  }
  return <div className={s.figure}>
    <svg viewBox="0 0 220 400" role="img" aria-label={`키 ${profile.height}cm 마네킹`}>
      <defs>
        {/* One light across the whole figure, so torso, limbs and head shade as a single body. */}
        <linearGradient id={skin} gradientUnits="userSpaceOnUse" x1="52" x2="168" y1="0" y2="0">
          <stop offset="0" stopColor="#b9aa9a" /><stop offset=".38" stopColor="#e4d9cc" />
          <stop offset=".6" stopColor="#efe7dc" /><stop offset="1" stopColor="#c2b3a3" />
        </linearGradient>
        <linearGradient id={shade} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".2" /><stop offset=".25" stopColor="#000" stopOpacity="0" />
          <stop offset=".55" stopColor="#fff" stopOpacity=".1" /><stop offset=".82" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".22" />
        </linearGradient>
        <radialGradient id={`${id}-floor`}>
          <stop offset="0" stopColor="#4d3a2c" stopOpacity=".28" /><stop offset="1" stopColor="#4d3a2c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy={body.floor} rx="54" ry="7" fill={`url(#${id}-floor)`} />
      {/* Outline pass, then a fill pass on top, so the parts read as one smooth figure. */}
      <g fill="#8d7a6a" stroke="#8d7a6a" strokeOpacity=".55" strokeWidth="1.2" strokeLinejoin="round">
        {[...figure.legs, ...figure.feet, figure.torso, figure.neck, figure.head].map((d, index) => <path key={index} d={d} />)}
      </g>
      <g fill={`url(#${skin})`}>
        {[...figure.legs, ...figure.feet, figure.torso, figure.neck, figure.head].map((d, index) => <path key={index} d={d} />)}
      </g>
      {below.map(layer)}
      <g fill={`url(#${skin})`} stroke="#8d7a6a" strokeOpacity=".45" strokeWidth=".6" strokeLinejoin="round">
        {figure.arms.map((d, index) => <path key={index} d={d} />)}
      </g>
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
