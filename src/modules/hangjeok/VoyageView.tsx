import { useState } from 'react'
import { formatDay, phaseLabels, portStatusLabels, type Phase, type Port, type PortCriteria } from './model'
import { addPort, checkStateLabels, currentPort, editPort, evaluatePort, holdPort, noCriteria, rangeLabel, reachPort, resumePort, setPhase } from './voyage'
import { AnchorGlyph } from './parts'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

const phaseHints: Record<Phase, string> = { cut: '기항지를 향해 조금씩 나아갑니다', keep: '체중 감소를 요구하지 않고 지금을 지킵니다' }

/** 항로: the ports in order, what each one asks, and every arrival ever made. */
export default function VoyageView() {
  const { ws, today, save, busy } = useHangjeok()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [error, setError] = useState('')
  const current = currentPort(ws)
  const visible = ws.settings.weightVisible

  async function run(next: () => ReturnType<typeof addPort>) {
    setError('')
    try { if (await save(next())) setEditing(null) } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }

  return <div className={styles.columns}>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="voyage-ports">
        <div className={styles.sectionHead}>
          <h2 id="voyage-ports">기항지</h2>
          <button type="button" className={styles.button} onClick={() => setEditing('new')}>기항지 더하기</button>
        </div>
        {editing === 'new' && <PortForm onCancel={() => setEditing(null)} onSubmit={input => void run(() => addPort(ws, input, today))} />}
        {!ws.ports.length && editing !== 'new' && <p className={styles.muted}>기항지가 없어도 항해는 이어집니다. 필요할 때 하나씩 정해요.</p>}
        <ol className={styles.route}>
          {ws.ports.map((port, i) => {
            const evaluation = evaluatePort(ws, port, today)
            return <li key={port.id} className={styles.port} data-status={port.status} data-current={port === current}>
              <span className={styles.pin}>{port.status === 'reached' && <AnchorGlyph />}</span>
              <p className={styles.eyebrow}>기항지 {String(i + 1).padStart(2, '0')} · {portStatusLabels[port.status]}{port === current ? ' · 지금 향하는 곳' : ''}</p>
              <h3>{port.title}</h3>
              {port.note && <p className={styles.muted}>{port.note}</p>}
              {editing === port.id
                ? <PortForm port={port} onCancel={() => setEditing(null)} onSubmit={input => void run(() => editPort(ws, port.id, input, today))} />
                : <>
                  {evaluation.checks.length > 0
                    ? <ul className={styles.checks} aria-label={`${port.title} ${port.status === 'reached' ? '지금 상태' : '도착 조건'}`}>
                      {evaluation.checks.map(c => <li key={c.label}><b>{checkStateLabels[c.state]}</b><span>{visible ? c.label : c.blindLabel}</span><span className={styles.meta}>{visible || !c.detail.includes('kg') ? c.detail : ''}</span></li>)}
                    </ul>
                    : <p className={styles.meta}>조건 없음 · 준비되면 도착을 확인해요</p>}
                  {port.status === 'reached' && <p className={styles.meta}>도착 기록은 지금 상태와 상관없이 남습니다.</p>}
                  <div className={styles.row}>
                    {port.status === 'sailing' && <button type="button" className={styles.primary} disabled={busy || evaluation.state !== 'ready'} onClick={() => void run(() => reachPort(ws, port.id, today))}>도착 확인</button>}
                    {port.status === 'sailing' && evaluation.state === 'insufficient' && <span className={styles.meta}>측정이 부족해 판단을 미룹니다</span>}
                    <button type="button" className={styles.button} onClick={() => setEditing(port.id)}>고치기</button>
                    {port.status === 'sailing' && <button type="button" className={styles.quiet} disabled={busy} onClick={() => void save(holdPort(ws, port.id))}>보류</button>}
                    {port.status === 'held' && <button type="button" className={styles.button} disabled={busy} onClick={() => void save(resumePort(ws, port.id, today))}>다시 향하기</button>}
                  </div>
                  {port.history.length > 0 && <details className={styles.history}>
                    <summary>고친 이력 {port.history.length}번</summary>
                    <ul>{port.history.map(h => <li key={h.version}>{formatDay(h.at)} 이전 · {h.title}{rangeLabel(h.criteria) && visible ? ` · ${rangeLabel(h.criteria)}` : ''}{h.criteria.minDays ? ` · ${h.criteria.minDays}일` : ''}</li>)}</ul>
                  </details>}
                </>}
            </li>
          })}
        </ol>
        {error && <p className={styles.alert} role="alert">{error}</p>}
      </section>
    </div>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="voyage-phase">
        <div className={styles.sectionHead}><h2 id="voyage-phase">항해 방식</h2></div>
        <div className={styles.segments} role="radiogroup" aria-label="항해 방식">
          {(['cut', 'keep'] as Phase[]).map(p => <label key={p}>
            <input type="radio" name="phase" checked={ws.settings.phase === p} disabled={busy} onChange={() => void save(setPhase(ws, p))} />
            {phaseLabels[p]}
          </label>)}
        </div>
        <p className={styles.meta}>{phaseHints[ws.settings.phase]}</p>
      </section>
      <section className={styles.section} aria-labelledby="voyage-arrivals">
        <div className={styles.sectionHead}><h2 id="voyage-arrivals">도착 기록</h2><span className={styles.meta}>체중이 다시 늘어도 지워지지 않습니다</span></div>
        {ws.arrivals.length
          ? <ul className={styles.arrivals}>{ws.arrivals.map(a => <li key={a.id}><span className={styles.value}>{formatDay(a.at)}</span><strong>{a.title}</strong><span className={styles.meta}>{visible ? a.evidence : ''}</span></li>)}</ul>
          : <p className={styles.muted}>아직 도착한 기항지가 없습니다.</p>}
      </section>
    </div>
  </div>
}

type PortInput = { title: string; note: string; criteria: PortCriteria }
const num = (value: string) => (value.trim() === '' ? null : Number(value))
const str = (value: number | null) => (value === null ? '' : String(value))

function PortForm({ port, onSubmit, onCancel }: { port?: Port; onSubmit: (input: PortInput) => void; onCancel: () => void }) {
  const c = port?.criteria ?? noCriteria()
  const [title, setTitle] = useState(port?.title ?? '')
  const [note, setNote] = useState(port?.note ?? '')
  const [minDays, setMinDays] = useState(str(c.minDays))
  const [avgMin, setAvgMin] = useState(str(c.avgMin))
  const [avgMax, setAvgMax] = useState(str(c.avgMax))
  const [holdWeeks, setHoldWeeks] = useState(str(c.holdWeeks))
  return <form className={`${styles.form} ${styles.sheet}`} onSubmit={event => {
    event.preventDefault()
    onSubmit({ title, note, criteria: { minDays: num(minDays), avgMin: num(avgMin), avgMax: num(avgMax), holdWeeks: num(holdWeeks) } })
  }}>
    <label className={styles.field}><span>기항지 이름</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 첫 번째 변화" /></label>
    <label className={styles.field}><span>메모 (선택)</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="예: 100kg 미만 진입" /></label>
    <div className={styles.fields}>
      <label className={styles.field}><span>최소 항해 일수</span><input inputMode="numeric" value={minDays} onChange={e => setMinDays(e.target.value)} /></label>
      <label className={styles.field}><span>7일 평균 아래값 kg</span><input inputMode="decimal" value={avgMin} onChange={e => setAvgMin(e.target.value)} /></label>
      <label className={styles.field}><span>7일 평균 위값 kg</span><input inputMode="decimal" value={avgMax} onChange={e => setAvgMax(e.target.value)} /></label>
      <label className={styles.field}><span>범위 유지 주</span><input inputMode="numeric" value={holdWeeks} onChange={e => setHoldWeeks(e.target.value)} /></label>
    </div>
    <p className={styles.meta}>모든 조건은 비워 둘 수 있습니다. 체중 범위는 내가 정한 계획이며, 건강상 제약이 있으면 의료진과 정한 기준을 따르세요.</p>
    <div className={styles.row}>
      <button type="submit" className={styles.primary}>{port ? '고친 내용 저장' : '기항지 저장'}</button>
      <button type="button" className={styles.button} onClick={onCancel}>취소</button>
    </div>
  </form>
}
