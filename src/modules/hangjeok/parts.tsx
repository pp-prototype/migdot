import { useId } from 'react'
import { modeLabels, modeHints, statusLabels, statusMarks, type Day, type LogStatus, type Mode } from './model'
import { appliesOn, logOf, modeOf, rulesOn, setLog, setMode } from './log'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** The wake: a hull mark trailing two widening lines. */
export function WakeGlyph() {
  return <svg viewBox="0 0 44 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M34 14l7-3v6z" fill="currentColor" stroke="none" />
    <path d="M33 12C24 10 14 6 3 4M33 16C24 18 14 22 3 24M33 14H12" />
  </svg>
}

export function AnchorGlyph() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 7v14M8 10h8M5 14a7 7 0 0 0 14 0" /><circle cx="12" cy="5" r="2" />
  </svg>
}

const statuses: LogStatus[] = ['completed', 'partial', 'not_completed', 'not_applicable']

export function ModeSwitch({ day }: { day: Day }) {
  const { ws, save, busy } = useHangjeok()
  const name = useId()
  const mode = modeOf(ws, day)
  return <fieldset className={styles.section} style={{ border: 0, padding: 0, margin: 0 }} disabled={busy}>
    <legend className={styles.srOnly}>오늘의 항해 모드</legend>
    <div className={styles.segments}>
      {(Object.keys(modeLabels) as Mode[]).map(m => <label key={m} title={modeHints[m]}>
        <input type="radio" name={name} value={m} checked={mode === m} onChange={() => void save(setMode(ws, day, m))} />
        {modeLabels[m]}
      </label>)}
    </div>
    <p className={styles.meta}>{modeHints[mode]}</p>
  </fieldset>
}

/** The day's rules as logbook lines. A blank mark is "not logged yet", never a failure. */
export function LogEntries({ day }: { day: Day }) {
  const { ws, save, busy } = useHangjeok()
  const mode = modeOf(ws, day)
  const rules = rulesOn(ws, day)
  if (!rules.length) return <p className={styles.muted}>적어 둔 약속이 없습니다. 설정에서 작은 약속을 더해 주세요.</p>
  return <ul className={styles.entries} aria-label="오늘의 약속">
    {rules.map(rule => {
      const applies = appliesOn(rule, mode)
      const status = logOf(ws, rule.id, day)?.status
      return <li key={rule.id} className={`${styles.entry} ${applies ? '' : styles.entryOff}`}>
        <span className={styles.mark} data-status={applies ? status ?? 'blank' : 'off'} aria-hidden="true">{applies ? (status ? statusMarks[status] : '') : '—'}</span>
        <div>
          <p className={styles.entryTitle}>{rule.title}</p>
          <p className={styles.meta}>{applies ? (status ? statusLabels[status] : '아직 기록 전') : `${modeLabels[mode]}일에는 해당 없음`}</p>
        </div>
        {applies && <div className={styles.statusPicker} role="group" aria-label={`${rule.title} 기록`}>
          {statuses.map(s => <button key={s} type="button" disabled={busy} aria-pressed={status === s} title={status === s ? '다시 누르면 기록을 지웁니다' : undefined}
            onClick={() => void save(setLog(ws, rule.id, day, status === s ? null : s))}>
            <b aria-hidden="true">{statusMarks[s]}</b>{statusLabels[s]}
          </button>)}
        </div>}
      </li>
    })}
  </ul>
}
