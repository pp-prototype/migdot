import styles from './galpi.module.css'

const SCALE = [1, 2, 3, 4, 5]

/** Read-only rating: five stars, the first `value` filled. */
export function Stars({ value }: { value: number }) {
  return <span className={styles.stars} role="img" aria-label={`별점 ${value}점`}>
    {SCALE.map(n => <span key={n} aria-hidden="true" className={n <= value ? styles.starOn : ''}>★</span>)}
  </span>
}

/** Pick 1–5 stars; arrow keys move like any radio group. */
export function StarInput({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  return <span className={styles.starInput} role="radiogroup" aria-label={label}>
    {SCALE.map(n => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}점`}
      className={n <= value ? styles.starOn : ''} onClick={() => onChange(n)}>★</button>)}
  </span>
}
