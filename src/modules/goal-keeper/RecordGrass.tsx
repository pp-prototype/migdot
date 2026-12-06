import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { formatDay, weekdayNames, type Day, type GrassColor } from './model'
import { grassColorOf, grassPalettes, recordCalendar, recordsOn } from './calendar'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

const WEEKS = 52

/** GitHub-style record grass: one square per day, darker for more records. */
export default function RecordGrass({ goalIds, name, single, colorPicker }: { goalIds: string[]; name: string; single?: boolean; colorPicker?: boolean }) {
  const { ws, today, busy, save } = useKeeper()
  const [selected, setSelected] = useState<Day | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => { scroller.current?.scrollTo({ left: scroller.current.scrollWidth }) }, [])

  const color = grassColorOf(ws)
  const calendar = recordCalendar(ws, today, WEEKS, goalIds)
  const records = selected ? recordsOn(ws, selected, goalIds) : []
  const ramp = Object.fromEntries(grassPalettes[color].steps.map((hex, i) => [`--g${i + 1}`, hex])) as CSSProperties
  // A month is named on the week holding its 1st; the opening partial month only if it has room.
  const months = calendar.weeks.map((week, i) => {
    const first = calendar.days[i].find(cell => cell.day.endsWith('-01'))
    return first ? `${Number(first.day.slice(5, 7))}월` : i === 0 ? `${Number(week.slice(5, 7))}월` : ''
  })
  const monthLabel = (i: number) => (i === 0 && (months[1] || months[2]) ? '' : months[i])
  const pick = (next: GrassColor) => void save({ ...ws, settings: { ...ws.settings, grassColor: next } })
  const headingId = `gk-grass-${name}`

  return <section className={styles.grassSection} style={ramp} aria-labelledby={headingId}>
    <div className={styles.sectionHead}>
      <h3 id={headingId} className={styles.eyebrow}>기록</h3>
      <span className={styles.muted}>최근 {WEEKS}주 · {calendar.total}개</span>
    </div>

    <div className={styles.grassScroll} ref={scroller}>
      <div className={styles.grass} style={{ gridTemplateColumns: `20px repeat(${WEEKS}, var(--cell))` }}>
        {calendar.weeks.map((week, i) => <span key={week} className={styles.grassMonth} style={{ gridColumn: i + 2, gridRow: 1 }} aria-hidden="true">{monthLabel(i)}</span>)}
        {[0, 2, 4].map(d => <span key={d} className={styles.grassWeekday} style={{ gridColumn: 1, gridRow: d + 2 }} aria-hidden="true">{weekdayNames[d + 1].slice(0, 1)}</span>)}
        {calendar.days.flatMap((week, w) => week.map((cell, d) => {
          const place = { gridColumn: w + 2, gridRow: d + 2 }
          if (cell.future) return <span key={cell.day} style={place} />
          const label = `${formatDay(cell.day)} ${weekdayNames[d + 1]} 기록 ${cell.count}개`
          return cell.count
            ? <button key={cell.day} type="button" className={styles.grassCell} data-level={cell.level} style={place} title={label} aria-label={label} aria-pressed={selected === cell.day} onClick={() => setSelected(selected === cell.day ? null : cell.day)} />
            : <span key={cell.day} className={styles.grassCell} data-level={0} style={place} title={label} aria-hidden="true" />
        }))}
      </div>
    </div>

    <div className={styles.grassFoot}>
      {colorPicker ? <div className={styles.swatches} role="radiogroup" aria-label="잔디 색">
        <span className={styles.swatchLabel} aria-hidden="true">잔디 색</span>
        {(Object.keys(grassPalettes) as GrassColor[]).map(key => <label key={key} title={grassPalettes[key].label}>
          <input type="radio" name={`${headingId}-color`} checked={color === key} disabled={busy} onChange={() => pick(key)} aria-label={grassPalettes[key].label} />
          <span style={{ background: grassPalettes[key].steps[2] }} aria-hidden="true" />
        </label>)}
      </div> : <span />}
      <span className={styles.grassLegend} aria-hidden="true">적음 {[0, 1, 2, 3, 4].map(l => <i key={l} className={styles.grassCell} data-level={l} />)} 많음</span>
    </div>
    {selected && <ul className={styles.grassRecords} data-single={single ? '' : undefined} aria-label={`${formatDay(selected)} 기록`}>
      {records.map((r, i) => <li key={i}>{!single && <span className={styles.muted}>{r.goalTitle}</span>}<span>{r.text}</span></li>)}
    </ul>}
  </section>
}
