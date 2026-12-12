import type { GrassColor } from './model'
import { coverHex, grassPalettes } from './calendar'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

const colors = Object.keys(grassPalettes) as GrassColor[]

/** Swatches for a folder's hard cover. Without `onChange` it saves the goal's colour directly. */
export function CoverPicker({ goalId, value, onChange }: { goalId?: string; value: GrassColor; onChange?: (color: GrassColor) => void }) {
  const { ws, busy, save } = useKeeper()
  const pick = (color: GrassColor) => {
    if (onChange) onChange(color)
    else if (goalId) void save({ ...ws, goals: ws.goals.map(g => (g.id === goalId ? { ...g, color } : g)) })
  }
  return <div className={styles.swatches} role="radiogroup" aria-label="표지 색">
    <span className={styles.swatchLabel} aria-hidden="true">표지 색</span>
    {colors.map(color => <label key={color} title={grassPalettes[color].label}>
      <input type="radio" name={`gk-cover-${goalId ?? 'new'}`} checked={value === color} disabled={busy} onChange={() => pick(color)} aria-label={grassPalettes[color].label} />
      <span style={{ background: coverHex(color) }} aria-hidden="true" />
    </label>)}
  </div>
}
