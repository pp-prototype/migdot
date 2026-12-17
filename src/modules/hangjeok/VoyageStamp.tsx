import { useId } from 'react'
import type { Day, Workspace } from './model'
import { stampFor, stampLines } from './photos'
import p from './photos.module.css'

/**
 * 항해 일지 인장: a brass medal with the app's ship and wake engraved into it, and the day's voyage beside it.
 * Drawn over the photo, never baked into it, and never with a weight.
 */
export default function VoyageStamp({ ws, day, size = 'large' }: { ws: Workspace; day: Day; size?: 'large' | 'small' }) {
  const ring = useId()
  const lines = stampLines(stampFor(ws, day))
  return <div className={p.stamp} data-size={size}>
    <div className={p.medal} aria-hidden="true">
      <svg viewBox="0 0 148 148">
        <defs><path id={ring} d="M74,74 m-55,0 a55,55 0 1,1 110,0 a55,55 0 1,1 -110,0" /></defs>
        <circle cx="74" cy="74" r="44" fill="none" stroke="#8a6326" strokeWidth="1" />
        <text className={p.ringText}><textPath href={`#${ring}`}>MIG DOT · 항적 · VOYAGE LOG · {day.slice(0, 4)} ·</textPath></text>
        <text className={p.medalMark} x="74" y="113" textAnchor="middle">{lines.mark}</text>
      </svg>
      <span className={p.engraved}><i /><i /><i /></span>
    </div>
    <div className={p.lines}>
      <p className={p.headline}>{lines.headline}</p>
      <p className={p.stage}>{lines.stage}</p>
      <p className={p.date}>{lines.date}</p>
    </div>
  </div>
}
