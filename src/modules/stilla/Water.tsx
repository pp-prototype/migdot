import styles from './stilla.module.css'

/** Ripples on still water: one ring per card due now (up to four). No cards due, no rings: the surface is still. */
export function Ripples({ count }: { count: number }) {
  const rings = Math.min(count, 4)
  return <svg className={styles.ripples} viewBox="0 0 400 96" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
    <line className={styles.surface} x1="8" y1="48" x2="392" y2="48" />
    {Array.from({ length: rings }, (_, index) => {
      const rx = 56 + index * 46
      return <ellipse key={index} cx="200" cy="48" rx={rx} ry={rx * .2} style={{ animationDelay: `${index * 140}ms`, opacity: 1 - index * .2 }} />
    })}
  </svg>
}

/** Session progress as a row of drops: reviewed, current, still to come. */
export function Drops({ position, total, label }: { position: number; total: number; label: string }) {
  return <div className={styles.drops} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={position - 1} aria-valuetext={`${total}장 중 ${position}번째`}>
    {Array.from({ length: total }, (_, index) => <i key={index} data-state={index < position - 1 ? 'done' : index === position - 1 ? 'current' : undefined} />)}
  </div>
}
