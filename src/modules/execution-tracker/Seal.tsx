import type { CSSProperties } from 'react'
import styles from './seal.module.css'

/** Wax pressed with the executioner's own hood. */
function Wax() {
  return <span className={styles.wax} aria-hidden="true">
    <svg viewBox="0 0 80 80"><path d="M40 4c9-2 14 4 21 7 8 3 13 8 13 17 0 7 5 11 2 19-3 7-9 9-13 15-5 7-11 13-21 12-8 0-13 3-20-2-6-4-8-10-13-15C3 51 3 45 6 37c2-6 0-13 5-19 5-7 12-6 18-10 4-3 6-3 11-4z" /></svg>
    <i><img src="/executioner/emblem.png" alt="" /></i>
  </span>
}

/** The seal a finished deadline keeps. `fresh` plays the sealing once: wax drips, spreads, and he presses it. */
export default function Seal({ fresh, time }: { fresh: boolean; time: string }) {
  return <span className={styles.seal} data-fresh={fresh || undefined} role="img" aria-label={`집행 완료 ${time}`}>
    <Wax />
    {fresh && <span className={styles.act} aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => <s key={i} style={{ '--i': i } as CSSProperties} />)}
      <img className={styles.raise} src="/executioner/stamp-ready.png" alt="" /><img className={styles.strike} src="/executioner/stamp.png" alt="" />
    </span>}
  </span>
}

/** A ruling in the same wax: the day's verdict, or gold for a return that was on time. */
export function Ruling({ label, tone = 'wine', fresh = false }: { label: string; tone?: 'wine' | 'gold'; fresh?: boolean }) {
  return <p className={styles.ruling} data-tone={tone} data-fresh={fresh || undefined}><Wax />{label}</p>
}
