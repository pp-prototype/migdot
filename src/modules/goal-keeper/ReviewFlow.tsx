import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { decisionHints, decisionLabels, type Day, type Decision } from './model'
import { activeGoals, checkedOn, completeReview, coverOf, currentVersion, latestEntry, measureProgress, projectedProgress, projectedStages, recentDays, stages, waitingGoals } from './rules'
import { reviewFacts } from './facts'
import { MeasureFields } from './MeasureFields'
import { draftToChanges, measureDraftValid, measureValue, percent, versionToDraft, type MeasureDraft } from './format'
import { Achievement, DayToggles, StageBar } from './parts'
import { Folder } from './Folder'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

export type SavedReview = { title: string; decision: Decision; promote: boolean }

export default function ReviewFlow() {
  const { goalId } = useParams()
  const { ws } = useKeeper()
  const goal = ws.goals.find(g => g.id === goalId)
  if (!goal || goal.state !== 'active') return <p className={styles.muted}>점검할 수 있는 Objective가 아니에요 · <Link to="/goal-keeper">오늘로 이동</Link></p>
  return <Review key={goal.id} goalId={goal.id} />
}

/** One short form: Key Result values, project days, and whether to keep, revise, pivot, stop or close as achieved. */
function Review({ goalId }: { goalId: string }) {
  const { ws, today, busy, save } = useKeeper()
  const navigate = useNavigate()
  const goal = ws.goals.find(g => g.id === goalId)!
  const measures = ws.measures.filter(m => m.goalId === goalId)
  const projects = ws.projects.filter(p => p.goalId === goalId && p.state === 'active')
  const [facts] = useState(() => reviewFacts(ws, goalId, today))

  const [values, setValues] = useState<Record<string, string>>({})
  const [acted, setActed] = useState<Record<string, Day[]>>(() => Object.fromEntries(projects.map(p => [p.id, recentDays(today).filter(d => checkedOn(p, d))])))
  const [choice, setChoice] = useState<Decision>('keep')
  const [reason, setReason] = useState('')
  const [reviseId, setReviseId] = useState(measures[0]?.id ?? '')
  const [revision, setRevision] = useState<MeasureDraft | null>(() => (measures[0] ? versionToDraft(measures[0].kind, currentVersion(measures[0])) : null))
  const [pivotKr, setPivotKr] = useState(false)
  const [newTitle, setNewTitle] = useState(goal.title)
  const [error, setError] = useState('')

  const readings: Record<string, number | true> = Object.fromEntries(measures.flatMap((m): [string, number | true][] => {
    const raw = values[m.id]?.trim() ?? ''
    if (m.kind === 'deliverable') return raw === 'done' ? [[m.id, true]] : []
    return raw !== '' && !Number.isNaN(Number(raw)) ? [[m.id, Number(raw)]] : []
  }))
  const projected = projectedProgress(ws, goalId, readings, today)
  const before = stages(ws, goalId)
  const after = projectedStages(ws, goalId, readings, today)
  const color = coverOf(goal, Math.max(0, activeGoals(ws).indexOf(goal)))
  const canAchieve = (projected ?? 0) >= 1
  // '달성' is offered only while the new values reach 100%; if they drop, the choice falls back to 유지.
  const decision: Decision = choice === 'achieve' && !canAchieve ? 'keep' : choice
  const options: Decision[] = canAchieve ? ['achieve', 'keep', 'revise', 'redirect', 'stop'] : ['keep', 'revise', 'redirect', 'stop']
  const changesKr = decision === 'revise' || (decision === 'redirect' && pivotKr)

  const missing = [
    decision !== 'keep' && !reason.trim() ? '이유' : '',
    decision === 'redirect' && newTitle.trim() === goal.title ? '바뀐 Objective' : '',
    changesKr && !(revision && measureDraftValid(revision)) ? 'Key Result 새 기준' : '',
  ].filter(Boolean)

  function chooseRevise(id: string) {
    const m = measures.find(x => x.id === id)
    setReviseId(id)
    setRevision(m ? versionToDraft(m.kind, currentVersion(m)) : null)
  }

  async function finish(event: FormEvent) {
    event.preventDefault()
    if (missing.length) return
    const reviseKind = measures.find(m => m.id === reviseId)?.kind
    try {
      const next = completeReview(ws, {
        goalId,
        values: readings,
        acted,
        decision,
        reason,
        facts: facts.map(f => f.text),
        revision: changesKr && revision && reviseKind ? { measureId: reviseId, changes: draftToChanges({ ...revision, kind: reviseKind }) } : undefined,
        newTitle,
      }, today)
      if (!(await save(next))) return
      const saved: SavedReview = {
        title: decision === 'redirect' ? newTitle.trim() : goal.title,
        decision,
        promote: (decision === 'stop' || decision === 'achieve') && waitingGoals(next).length > 0,
      }
      navigate('/goal-keeper', { state: { saved } })
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.')
    }
  }

  const toggleDay = (projectId: string, day: Day) => {
    const days = acted[projectId] ?? []
    setActed({ ...acted, [projectId]: days.includes(day) ? days.filter(d => d !== day) : [...days, day] })
  }

  return <div className={styles.stack}>
    <Link className={styles.back} to={`/goal-keeper/goals/${goalId}`}><Icon name="back" /> Objective</Link>
    <Folder color={color} label="점검 중인 서류철" tabs={[{ key: goalId, label: `점검 · ${goal.title}`, color, current: true }]}>
    <form className={styles.review} onSubmit={finish} aria-labelledby="gk-review">
    <header className={styles.goalTop}>
      <div>
        <p className={styles.meta}>점검 · Objective</p>
        <h2 id="gk-review" className={styles.goalHeading}>{goal.title}</h2>
      </div>
      <Achievement value={after.overall} />
    </header>
    <StageBar stages={after} color={color} />

    {facts.length > 0 && <ul className={styles.facts} aria-label="점검 신호">{facts.map(f => <li key={f.id}>{f.text}</li>)}</ul>}

    <section className={styles.step} aria-labelledby="gk-kr">
      <h3 id="gk-kr" className={styles.eyebrow}>Key Result 단계</h3>
      <ul className={styles.krInputs}>{after.items.map(({ measure: m, state }, i) => {
        const v = currentVersion(m)
        const last = latestEntry(m, ws.progress)
        // Inputs stay on the stage that was open when the review began, and on any stage this review's values open.
        const open = before.items[i]?.state === 'current' || state !== 'locked' && before.items[i]?.state !== 'done'
        return <li key={m.id} data-state={state}>
          <span className={styles.krName}><span className={styles.stageNo}>KR{i + 1}</span>{v.title}</span>
          <span className={styles.krNow}>{before.items[i]?.state === 'locked' && state === 'locked' ? '대기' : `${measureValue(m, ws.progress)} · ${before.items[i]?.state === 'done' ? '달성' : percent(measureProgress(m, ws.progress))}`}</span>
          {!open ? <span className={styles.muted}>{state === 'locked' ? '앞 단계를 달성하면 열려요' : '달성한 단계'}</span>
            : m.kind === 'number'
            ? <input aria-label={`${v.title} 새 값`} inputMode="decimal" placeholder={`새 값${v.unit ? ` (${v.unit})` : ''} · 그대로면 비워 두기`} value={values[m.id] ?? ''} onChange={e => setValues({ ...values, [m.id]: e.target.value })} />
            : last?.done ? <span className={styles.muted}>완성됨</span>
            : <label className={styles.check}><input type="checkbox" checked={values[m.id] === 'done'} onChange={e => setValues({ ...values, [m.id]: e.target.checked ? 'done' : '' })} /> 완성</label>}
        </li>
      })}</ul>
    </section>

    {projects.length > 0 && <section className={styles.step} aria-labelledby="gk-acted">
      <h3 id="gk-acted" className={styles.eyebrow}>프로젝트 실행 · 최근 7일</h3>
      <div className={styles.checks}>{projects.map(p => <div key={p.id} className={styles.dayRow}>
        <span>{p.title}</span>
        <DayToggles title={p.title} today={today} isOn={day => (acted[p.id] ?? []).includes(day)} onToggle={day => toggleDay(p.id, day)} />
      </div>)}</div>
    </section>}

    <section className={styles.step} aria-labelledby="gk-decide">
      <h3 id="gk-decide" className={styles.eyebrow}>결정</h3>
      <div className={styles.segmented} role="radiogroup" aria-label="결정">
        {options.map(d => <label key={d} title={decisionHints[d]}>
          <input type="radio" name="decision" checked={decision === d} onChange={() => setChoice(d)} disabled={d === 'revise' && !measures.length} /> {decisionLabels[d]}
        </label>)}
      </div>
      <p className={styles.muted}>{canAchieve && decision !== 'achieve' ? '모든 Key Result가 100%예요. 달성으로 끝낼 수 있어요.' : decisionHints[decision]}</p>
      {decision === 'redirect' && <>
        <label className={styles.field}><span>새 Objective</span><input value={newTitle} onChange={e => setNewTitle(e.target.value)} /></label>
        {measures.length > 0 && <label className={styles.check}><input type="checkbox" checked={pivotKr} onChange={e => setPivotKr(e.target.checked)} /> Key Result도 고치기</label>}
      </>}
      {changesKr && revision && <>
        {measures.length > 1 && <label className={styles.field}><span>고칠 Key Result</span>
          <select value={reviseId} onChange={e => chooseRevise(e.target.value)}>{measures.map(m => <option key={m.id} value={m.id}>{currentVersion(m).title}</option>)}</select>
        </label>}
        <MeasureFields label="새 기준" draft={revision} onChange={setRevision} fixedKind />
      </>}
      {decision !== 'keep' && <label className={styles.field}><span>{decision === 'achieve' ? '무엇으로 달성했나요' : '이유'}</span><input value={reason} onChange={e => setReason(e.target.value)} /></label>}
    </section>

    {error && <p className={styles.alert} role="alert">{error}</p>}
    <div className={styles.inlineActions}>
      <button type="submit" className={styles.primary} disabled={missing.length > 0 || busy}>점검 마치기</button>
      {missing.length > 0 && <span className={styles.muted} role="status">마치려면 적어 주세요: {missing.join(', ')}</span>}
    </div>
    </form>
    </Folder>
  </div>
}
