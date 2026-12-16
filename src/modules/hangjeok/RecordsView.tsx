import { useState } from 'react'
import { formatDayWithWeekday, kg, seoulTime, type Measurement } from './model'
import { addMeasurement, editMeasurement, removeMeasurement, toggleRepresentative, type MeasurementInput } from './records'
import { representatives } from './trend'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

const sourceLabels: Record<Measurement['source'], string> = { scale: '체중계', inbody: '체성분계', manual: '직접 입력' }

/** 측정 기록: every original value, newest first. Nothing here is averaged away. */
export default function RecordsView() {
  const { ws, save, busy } = useHangjeok()
  const [editing, setEditing] = useState<string | null>(null)
  const [error, setError] = useState('')
  const chosen = representatives(ws.measurements)
  const byDay = new Map<string, Measurement[]>()
  for (const m of [...ws.measurements].sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time))) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m])

  async function run(next: () => typeof ws) {
    setError('')
    try { if (await save(next())) setEditing(null) } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }

  return <div className={styles.columnsSide}>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="records-new">
        <div className={styles.sectionHead}><h2 id="records-new">측정 적기</h2></div>
        <MeasurementForm key={ws.measurements.length} busy={busy} onSubmit={input => void run(() => addMeasurement(ws, input))} />
        <p className={styles.meta}>측정은 선택입니다. 하루에 여러 번 재면 대표값 하나만 추세에 들어가고, 원본은 모두 남습니다.</p>
      </section>
      {error && <p className={styles.alert} role="alert">{error}</p>}
    </div>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="records-list">
        <div className={styles.sectionHead}><h2 id="records-list">기록</h2><span className={styles.meta}>{ws.measurements.length}개</span></div>
        {!byDay.size && <p className={styles.muted}>아직 측정 기록이 없습니다.</p>}
        <ul className={styles.entries} aria-label="측정 기록">
          {[...byDay].map(([day, list]) => list.map(m => <li key={m.id} className={styles.entry} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
            {editing === m.id
              ? <div style={{ gridColumn: '1 / -1' }}><MeasurementForm initial={m} busy={busy} onCancel={() => setEditing(null)} onSubmit={input => void run(() => editMeasurement(ws, m.id, input))} /></div>
              : <>
                <div>
                  <p><span className={styles.value}>{kg(m.weightKg)}</span> <span className={styles.meta}>{formatDayWithWeekday(day)} {m.time} · {sourceLabels[m.source]}{m.conditions ? ` · ${m.conditions}` : ''}</span></p>
                  {list.length > 1 && <p className={styles.meta}>{chosen.get(day)?.id === m.id ? (m.representative ? '이날 대표값 (직접 고름)' : '이날 대표값 (가장 늦은 측정)') : '원본 보관'}</p>}
                </div>
                <div className={styles.row}>
                  {list.length > 1 && <button type="button" className={styles.quiet} disabled={busy} aria-pressed={m.representative} onClick={() => void save(toggleRepresentative(ws, m.id))}>{m.representative ? '대표값 해제' : '대표값으로'}</button>}
                  <button type="button" className={styles.quiet} onClick={() => setEditing(m.id)}>고치기</button>
                  <button type="button" className={styles.quiet} disabled={busy} onClick={() => { if (window.confirm(`${formatDayWithWeekday(day)} ${m.time} 측정을 지울까요?`)) void save(removeMeasurement(ws, m.id)) }}>지우기</button>
                </div>
              </>}
          </li>))}
        </ul>
      </section>
    </div>
  </div>
}

function MeasurementForm({ initial, busy, onSubmit, onCancel }: { initial?: Measurement; busy: boolean; onSubmit: (input: MeasurementInput) => void; onCancel?: () => void }) {
  const { today } = useHangjeok()
  const [day, setDay] = useState(initial?.day ?? today)
  const [time, setTime] = useState(() => initial?.time ?? seoulTime(Date.now()))
  const [weight, setWeight] = useState(initial ? String(initial.weightKg) : '')
  const [source, setSource] = useState<Measurement['source']>(initial?.source ?? 'scale')
  const [conditions, setConditions] = useState(initial?.conditions ?? '')
  return <form className={styles.form} onSubmit={event => { event.preventDefault(); onSubmit({ day, time, weightKg: Number(weight), source, conditions }) }}>
    <div className={styles.fields}>
      <label className={styles.field}><span>체중 kg</span><input inputMode="decimal" required value={weight} onChange={e => setWeight(e.target.value)} placeholder="예: 101.2" /></label>
      <label className={styles.field}><span>날짜</span><input type="date" required max={today} value={day} onChange={e => setDay(e.target.value)} /></label>
      <label className={styles.field}><span>시각</span><input type="time" required value={time} onChange={e => setTime(e.target.value)} /></label>
      <label className={styles.field}><span>측정 도구</span>
        <select value={source} onChange={e => setSource(e.target.value as Measurement['source'])}>
          {(Object.keys(sourceLabels) as Measurement['source'][]).map(s => <option key={s} value={s}>{sourceLabels[s]}</option>)}
        </select>
      </label>
    </div>
    <label className={styles.field}><span>측정 조건 (선택)</span><input value={conditions} onChange={e => setConditions(e.target.value)} placeholder="예: 아침 공복, 화장실 다녀온 뒤" /></label>
    <div className={styles.row}>
      <button type="submit" className={styles.primary} disabled={busy}>{initial ? '고친 값 저장' : '측정 저장'}</button>
      {onCancel && <button type="button" className={styles.button} onClick={onCancel}>취소</button>}
    </div>
  </form>
}
