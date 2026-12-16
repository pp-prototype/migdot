import { useState } from 'react'
import { modeLabels, weekdayNames, type Mode, type Settings } from './model'
import { addRule, archiveRule, rulesOn } from './log'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** Settings, the compass and the small promises. */
export default function SettingsView() {
  const { ws, today, save, busy } = useHangjeok()
  const [purpose, setPurpose] = useState(ws.purpose.content)
  const [constraints, setConstraints] = useState(ws.settings.constraints)
  const [baseline, setBaseline] = useState(ws.settings.baselineKg === null ? '' : String(ws.settings.baselineKg))
  const [title, setTitle] = useState('')
  const [modes, setModes] = useState<Mode[]>(['cruise', 'anchor', 'port'])
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const set = (patch: Partial<Settings>) => void save({ ...ws, settings: { ...ws.settings, ...patch } })

  async function run(next: () => typeof ws, done: string, after?: () => void) {
    setError(''); setSaved('')
    try { if (await save(next())) { setSaved(done); after?.() } } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }

  return <div className={styles.columns}>
    <div className={styles.stack}>
      {error && <p className={styles.alert} role="alert">{error}</p>}
      {saved && <p className={styles.notice} role="status">{saved}</p>}

      <section className={styles.section} aria-labelledby="settings-compass">
        <div className={styles.sectionHead}><h2 id="settings-compass">나침반</h2></div>
        <label className={styles.field}><span>내가 이 항해를 하는 이유</span><textarea value={purpose} onChange={e => setPurpose(e.target.value)} /></label>
        <label className={styles.check}><input type="checkbox" checked={ws.purpose.visible} disabled={busy} onChange={e => void save({ ...ws, purpose: { ...ws.purpose, visible: e.target.checked } })} />항로 복귀 창에서 보여 주기</label>
        <div className={styles.row}>
          <button type="button" className={styles.primary} disabled={busy} onClick={() => void run(() => ({ ...ws, purpose: { ...ws.purpose, content: purpose.trim() } }), '나침반을 저장했습니다.')}>나침반 저장</button>
          {ws.purpose.content && <button type="button" className={styles.quiet} disabled={busy} onClick={() => void run(() => ({ ...ws, purpose: { ...ws.purpose, content: '' } }), '나침반을 지웠습니다.', () => setPurpose(''))}>지우기</button>}
        </div>
      </section>

      <section id="rules" className={styles.section} aria-labelledby="settings-rules">
        <div className={styles.sectionHead}><h2 id="settings-rules">작은 약속</h2><span className={styles.meta}>보관한 약속의 지난 기록은 그대로 남습니다</span></div>
        <ul className={styles.entries}>
          {rulesOn(ws, today).map(r => <li key={r.id} className={styles.entry} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
            <div><p className={styles.entryTitle}>{r.title}</p><p className={styles.meta}>{r.modes.map(m => modeLabels[m]).join(' · ')}일에 적용</p></div>
            <button type="button" className={styles.quiet} disabled={busy} onClick={() => void run(() => archiveRule(ws, r.id, today), `"${r.title}"을 보관했습니다.`)}>보관</button>
          </li>)}
        </ul>
        <form className={`${styles.form} ${styles.sheet}`} onSubmit={e => { e.preventDefault(); void run(() => addRule(ws, title, modes, today), '약속을 더했습니다.', () => setTitle('')) }}>
          <label className={styles.field}><span>새 약속</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 점심 뒤 10분 걷기" /></label>
          <fieldset className={styles.row} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className={styles.meta} style={{ marginBottom: 4 }}>적용할 날</legend>
            {(Object.keys(modeLabels) as Mode[]).map(m => <label key={m} className={styles.check}><input type="checkbox" checked={modes.includes(m)} onChange={e => setModes(e.target.checked ? [...modes, m] : modes.filter(x => x !== m))} />{modeLabels[m]}</label>)}
          </fieldset>
          <div><button type="submit" className={styles.button} disabled={busy}>약속 더하기</button></div>
        </form>
      </section>
    </div>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="settings-voyage">
        <div className={styles.sectionHead}><h2 id="settings-voyage">항해 설정</h2></div>
        <div className={styles.fields}>
          <label className={styles.field}><span>주간 항해 회의 요일</span>
            <select value={ws.settings.reviewDay} disabled={busy} onChange={e => set({ reviewDay: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7].map(d => <option key={d} value={d}>{weekdayNames[d]}</option>)}
            </select>
          </label>
          <label className={styles.field}><span>기준점 kg (비우면 첫 측정값)</span>
            <input inputMode="decimal" value={baseline} onChange={e => setBaseline(e.target.value)} onBlur={() => {
              const value = baseline.trim() === '' ? null : Number(baseline)
              if (value === null || (Number.isFinite(value) && value > 0)) { if (value !== ws.settings.baselineKg) set({ baselineKg: value }) } else setError('기준점은 숫자로 적어 주세요.')
            }} />
          </label>
        </div>
        <label className={styles.check}><input type="checkbox" checked={!ws.settings.weightVisible} disabled={busy} onChange={e => set({ weightVisible: !e.target.checked })} />체중 수치 숨기기 (선교·항적도·항해 회의·메인 카드에서 흐름만 보기)</label>
        <label className={styles.check}><input type="checkbox" checked={ws.settings.showDailyPoints} disabled={busy} onChange={e => set({ showDailyPoints: e.target.checked })} />항적도에 날마다 실측 점 보이기</label>
      </section>

      <section className={styles.section} aria-labelledby="settings-care">
        <div className={styles.sectionHead}><h2 id="settings-care">의료진과 정한 제한</h2></div>
        <label className={styles.field}><span>메모 (선택)</span><textarea value={constraints} onChange={e => setConstraints(e.target.value)} /></label>
        <div><button type="button" className={styles.button} disabled={busy} onClick={() => void run(() => ({ ...ws, settings: { ...ws.settings, constraints: constraints.trim() } }), '메모를 저장했습니다.')}>메모 저장</button></div>
        <p className={styles.meta}>항적은 진단, 약물·용량, 열량·운동 강도를 추천하지 않습니다. 건강상 제약이 있으면 의료진과 정한 기준이 먼저입니다. 숨이 차거나 가슴이 아픈 증상이 있으면 바로 응급 도움을 요청하세요.</p>
      </section>
    </div>
  </div>
}
