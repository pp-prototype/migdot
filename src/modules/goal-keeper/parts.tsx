import { formatDay, weekdayNames, weekdayOf, type Day, type Measure, type Project } from './model'
import { checkedOn, currentVersion, measureProgress, recentDays, toggleCheck } from './rules'
import { measureValue, percent } from './format'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

/** Achievement as a large light number with its name above it. */
export function Achievement({ value }: { value: number | null }) {
  return <p className={styles.achieve}><span className={styles.achieveLabel}>달성도</span>{percent(value)}</p>
}

/** Key Results as plain values: name, current / target, achievement. */
export function KeyResultTable({ measures }: { measures: Measure[] }) {
  const { ws } = useKeeper()
  if (!measures.length) return <p className={styles.muted}>Key Result가 없어요.</p>
  return <table className={styles.krTable}>
    <thead><tr><th scope="col">Key Result</th><th scope="col">현재 값</th><th scope="col">달성도</th></tr></thead>
    <tbody>{measures.map(m => <tr key={m.id}>
      <th scope="row">{currentVersion(m).title}</th>
      <td>{measureValue(m, ws.progress)}</td>
      <td>{percent(measureProgress(m, ws.progress))}</td>
    </tr>)}</tbody>
  </table>
}

/** Seven small day boxes, oldest first, ending today. Each one is a toggle for that day. */
export function DayToggles({ title, today, isOn, onToggle, disabled }: { title: string; today: Day; isOn: (day: Day) => boolean; onToggle: (day: Day) => void; disabled?: boolean }) {
  return <div className={styles.dayToggles} role="group" aria-label={`${title} 최근 7일 실행`}>
    {recentDays(today).map(day => {
      const name = weekdayNames[weekdayOf(day)]
      return <button key={day} type="button" className={styles.dayToggle} aria-pressed={isOn(day)} disabled={disabled} title={`${formatDay(day)} ${name}`} aria-label={`${formatDay(day)} ${name}${day === today ? ' (오늘)' : ''}`} onClick={() => onToggle(day)} data-today={day === today ? '' : undefined}>
        {name.slice(0, 1)}
      </button>
    })}
  </div>
}

/** Per project, the last 7 days it was actually worked on; each tap saves straight away. */
export function ProjectChecks({ projects }: { projects: Project[] }) {
  const { ws, today, busy, save } = useKeeper()
  if (!projects.length) return null
  return <div className={styles.checks}>
    <p className={styles.checksTitle}>프로젝트 실행 · 최근 7일</p>
    {projects.map(p => <div key={p.id} className={styles.dayRow}>
      <span>{p.title}</span>
      <DayToggles title={p.title} today={today} isOn={day => checkedOn(p, day)} onToggle={day => void save(toggleCheck(ws, p.id, day))} disabled={busy} />
    </div>)}
  </div>
}
