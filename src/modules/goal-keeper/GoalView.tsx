import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { decisionLabels, decisionMarks, formatDay, newId, stateLabels, weekdayNames, type Measure, type Project, type Weekday } from './model'
import { activate, checkedOn, closeGoal, currentVersion, goalProgress, isReviewDue, measureProgress, overLimit, reviewsOf, suggestReviewDay, toggleCheck, waitingGoals } from './rules'
import { MeasureFields } from './MeasureFields'
import { areaName, blankMeasure, draftToVersion, measureDraftValid, measureValue, percent, versionSummary, type MeasureDraft } from './format'
import { ReviewDayField } from './GoalForm'
import { Achievement, DayToggles } from './parts'
import { useKeeper } from './store'
import RecordGrass from './RecordGrass'
import styles from './goal-keeper.module.css'

export default function GoalView() {
  const { goalId } = useParams()
  const { ws, today } = useKeeper()
  const goal = ws.goals.find(g => g.id === goalId)
  if (!goal) return <p className={styles.muted}>Objective를 찾을 수 없어요 · <Link to="/goal-keeper">오늘로 이동</Link></p>
  const measures = ws.measures.filter(m => m.goalId === goal.id)
  const projects = ws.projects.filter(p => p.goalId === goal.id)
  const reviews = reviewsOf(ws, goal.id).reverse()
  const meta = [stateLabels[goal.state], areaName(ws.areas, goal.areaId), goal.end ? `${formatDay(goal.end)}까지` : '', goal.reviewDay && goal.state === 'active' ? `${weekdayNames[goal.reviewDay]} 점검` : ''].filter(Boolean)

  return <article className={styles.stack} aria-labelledby="gk-goal">
    <Link className={styles.back} to="/goal-keeper"><Icon name="back" /> 오늘</Link>
    <header className={styles.goalHeader}>
      <p className={styles.meta}>Objective · {meta.join(' · ')}</p>
      <div className={styles.goalTop}>
        <h2 id="gk-goal" className={styles.goalHeading}>{goal.title}</h2>
        <Achievement value={goalProgress(ws, goal.id)} />
      </div>
      {goal.why && <p className={styles.why}>{goal.why}</p>}
      {goal.closed && <p className={styles.meta}>{formatDay(goal.closed.at)} {stateLabels[goal.state]} · {goal.closed.reason}</p>}
      {goal.state === 'active' && <Link className={isReviewDue(ws, goal, today) ? styles.primary : styles.ghost} to={`/goal-keeper/review/${goal.id}`}>{isReviewDue(ws, goal, today) ? '점검 시작' : '지금 점검하기'}</Link>}
    </header>

    <RecordGrass name={goal.id} goalIds={[goal.id]} single />

    <section aria-labelledby="gk-measures">
      <h3 id="gk-measures" className={styles.eyebrow}>Key Result</h3>
      <ul className={styles.measureList}>{measures.map(m => <MeasureItem key={m.id} measure={m} />)}</ul>
      {goal.state === 'active' || goal.state === 'waiting' ? <AddMeasure goalId={goal.id} /> : null}
    </section>

    {goal.directions.length > 0 && <section aria-labelledby="gk-directions">
      <h3 id="gk-directions" className={styles.eyebrow}>Pivot 이력</h3>
      <ol className={styles.history}>{goal.directions.map((d, i) => <li key={i}><span className={styles.historyDate}>{formatDay(d.at)}</span><span><s>{d.previousTitle}</s> → {d.reason}</span></li>)}</ol>
    </section>}

    <ProjectsSection goalId={goal.id} areaId={goal.areaId} projects={projects} editable={goal.state === 'active' || goal.state === 'waiting'} />

    <section aria-labelledby="gk-reviews">
      <h3 id="gk-reviews" className={styles.eyebrow}>점검 기록</h3>
      {reviews.length ? <ol className={styles.history}>{reviews.map(r => <li key={r.id}>
        <span className={styles.historyDate}>{formatDay(r.at)}</span>
        <span><span className={styles.mark} aria-hidden="true">{decisionMarks[r.decision]}</span>{decisionLabels[r.decision]}{r.reason ? ` · ${r.reason}` : ''}</span>
      </li>)}</ol> : <p className={styles.muted}>아직 점검하지 않았어요.</p>}
    </section>

    {goal.state === 'waiting' && <Promote goalId={goal.id} />}
    {goal.state === 'active' && <CloseGoal goalId={goal.id} />}
  </article>
}

function MeasureItem({ measure }: { measure: Measure }) {
  const { ws, today, busy, save } = useKeeper()
  const v = currentVersion(measure)
  const progress = measureProgress(measure, ws.progress)
  const entries = ws.progress.filter(p => p.measureId === measure.id).sort((a, b) => b.at.localeCompare(a.at))
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [done, setDone] = useState(false)
  const [evidence, setEvidence] = useState('')

  async function record(event: FormEvent) {
    event.preventDefault()
    if (measure.kind === 'number' && (value.trim() === '' || Number.isNaN(Number(value)))) return
    const entry = measure.kind === 'number' ? { value: Number(value) } : { done }
    if (await save({ ...ws, progress: [...ws.progress, { id: newId(), measureId: measure.id, at: today, ...entry, evidence: evidence.trim(), note: '' }] })) {
      setValue(''); setEvidence(''); setOpen(false)
    }
  }

  return <li className={styles.measureItem}>
    <div className={styles.measureHead}>
      <span className={styles.measureTitle}>{v.title}</span>
      <span className={styles.measureValue}>{measureValue(measure, ws.progress)}<span className={styles.measurePct}>{percent(progress)}</span></span>
    </div>
    <p className={styles.meta}>{versionSummary(measure.kind, v)}</p>
    {measure.versions.length > 1 && <details className={styles.fold}>
      <summary>기준 이력 {measure.versions.length}개</summary>
      <ol className={styles.history}>{measure.versions.map((ver, i) => <li key={i}>
        <span className={styles.historyDate}>{formatDay(ver.at)}</span>
        <span>{i === 0 ? '처음 기준' : '고친 기준'} · {versionSummary(measure.kind, ver)}{ver.reason ? ` · ${ver.reason}` : ''}</span>
      </li>)}</ol>
    </details>}
    {entries.length > 0 && <details className={styles.fold}>
      <summary>값 기록 {entries.length}개</summary>
      <ol className={styles.history}>{entries.map(p => <li key={p.id}>
        <span className={styles.historyDate}>{formatDay(p.at)}</span>
        <span>{measure.kind === 'number' ? `${p.value}${v.unit ?? ''}` : p.done ? '완성' : '미완성'}{p.evidence ? ` · ${p.evidence}` : ''}</span>
      </li>)}</ol>
    </details>}
    {!open ? <button type="button" className={styles.textButton} onClick={() => setOpen(true)}>값 적기</button> : <form className={styles.inlineForm} onSubmit={record} aria-label={`${v.title} 값 적기`}>
      {measure.kind === 'number'
        ? <label className={styles.field}><span>지금 값</span><input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} /></label>
        : <label className={styles.check}><input type="checkbox" checked={done} onChange={e => setDone(e.target.checked)} /> 완성됨</label>}
      <label className={styles.field}><span>근거 · 선택</span><input value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="링크나 확인한 곳" /></label>
      <button type="submit" className={styles.ghost} disabled={busy}>저장</button>
      <button type="button" className={styles.textButton} onClick={() => setOpen(false)}>취소</button>
    </form>}
  </li>
}

function AddMeasure({ goalId }: { goalId: string }) {
  const { ws, today, busy, save } = useKeeper()
  const [draft, setDraft] = useState<MeasureDraft | null>(null)
  if (!draft) return <button type="button" className={styles.ghost} onClick={() => setDraft(blankMeasure())}><Icon name="plus" /> Key Result 추가</button>
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft || !measureDraftValid(draft)) return
    if (await save({ ...ws, measures: [...ws.measures, { id: newId(), goalId, kind: draft.kind, versions: [draftToVersion(draft, today, null)] }] })) setDraft(null)
  }
  return <form className={styles.form} onSubmit={submit}>
    <MeasureFields label="새 Key Result" draft={draft} onChange={setDraft} />
    <div className={styles.inlineActions}>
      <button type="submit" className={styles.primary} disabled={busy || !measureDraftValid(draft)}>Key Result 저장</button>
      <button type="button" className={styles.ghost} onClick={() => setDraft(null)}>취소</button>
    </div>
  </form>
}

const projectStates: Record<Project['state'], string> = { active: '진행', done: '완료', stopped: '중단' }

function ProjectsSection({ goalId, areaId, projects, editable }: { goalId: string; areaId: string | null; projects: Project[]; editable: boolean }) {
  const { ws, today, busy, save } = useKeeper()
  const [title, setTitle] = useState('')
  async function add(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    if (await save({ ...ws, projects: [...ws.projects, { id: newId(), goalId, areaId, title: title.trim(), state: 'active', due: null, checks: [] }] })) setTitle('')
  }
  const setState = (id: string, state: Project['state']) => void save({ ...ws, projects: ws.projects.map(p => (p.id === id ? { ...p, state } : p)) })
  return <section aria-labelledby="gk-projects">
    <h3 id="gk-projects" className={styles.eyebrow}>프로젝트</h3>
    {projects.length ? <ul className={styles.plainList}>{projects.map(p => <li key={p.id} className={styles.projectRow}>
      {editable && p.state === 'active'
        ? <>
            <span className={styles.projectName}>{p.title} <span className={styles.muted}>총 {p.checks?.length ?? 0}일 실행</span></span>
            <DayToggles title={p.title} today={today} isOn={day => checkedOn(p, day)} onToggle={day => void save(toggleCheck(ws, p.id, day))} disabled={busy} />
          </>
        : <span className={styles.projectName}>{p.title} <span className={styles.muted}>총 {p.checks?.length ?? 0}일 실행</span></span>}
      {editable
        ? <select aria-label={`${p.title} 상태`} value={p.state} disabled={busy} onChange={e => setState(p.id, e.target.value as Project['state'])}>
            {Object.entries(projectStates).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        : <span className={styles.muted}>{projectStates[p.state]}</span>}
    </li>)}</ul> : <p className={styles.muted}>아직 없어요.</p>}
    {editable && <form className={styles.inlineForm} onSubmit={add}>
      <label className={styles.field}><span>새 프로젝트</span><input value={title} onChange={e => setTitle(e.target.value)} /></label>
      <button type="submit" className={styles.ghost} disabled={busy || !title.trim()}>추가</button>
    </form>}
  </section>
}

function Promote({ goalId }: { goalId: string }) {
  const { ws, today, busy, save } = useKeeper()
  const [reviewDay, setReviewDay] = useState<Weekday>(() => suggestReviewDay(ws))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const full = overLimit(ws, goalId)
  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await save(activate(ws, goalId, { reviewDay, reason, today }))
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.')
    }
  }
  return <form className={styles.panel} onSubmit={submit} aria-labelledby="gk-promote">
    <h3 id="gk-promote">진행으로 올리기</h3>
    <ReviewDayField value={reviewDay} onChange={setReviewDay} />
    {full && <label className={styles.field}><span>진행 중인 Objective가 이미 {ws.settings.activeLimit}개예요. 그래도 올리는 이유를 적어 주세요.</span><textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} /></label>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
    <button type="submit" className={styles.primary} disabled={busy || (full && !reason.trim())}>진행으로 올리기</button>
  </form>
}

function CloseGoal({ goalId }: { goalId: string }) {
  const { ws, today, busy, save } = useKeeper()
  const navigate = useNavigate()
  const [outcome, setOutcome] = useState<'achieved' | 'stopped'>('achieved')
  const [reason, setReason] = useState('')
  const [promote, setPromote] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    const result = closeGoal(ws, goalId, outcome, reason, today)
    if (await save(result.workspace)) {
      if (result.suggestPromote) setPromote(true)
      else navigate('/goal-keeper')
    }
  }
  if (promote) return <section className={styles.panel} aria-labelledby="gk-next">
    <h3 id="gk-next">대기 중인 Objective 중 하나를 올릴까요?</h3>
    <ul className={styles.plainList}>{waitingGoals(ws).map(g => <li key={g.id}><Link to={`/goal-keeper/goals/${g.id}`}>{g.title}</Link></li>)}</ul>
    <Link className={styles.ghost} to="/goal-keeper">나중에</Link>
  </section>
  return <details className={styles.fold}>
    <summary>Objective 종료</summary>
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.segmented} role="radiogroup" aria-label="끝내는 방식">
        <label><input type="radio" checked={outcome === 'achieved'} onChange={() => setOutcome('achieved')} /> 달성</label>
        <label><input type="radio" checked={outcome === 'stopped'} onChange={() => setOutcome('stopped')} /> 중단</label>
      </div>
      <label className={styles.field}><span>{outcome === 'achieved' ? '무엇으로 달성했나요?' : '중단하는 이유'}</span><textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <button type="submit" className={styles.primary} disabled={busy || !reason.trim()}>{outcome === 'achieved' ? '달성으로 끝내기' : '중단으로 끝내기'}</button>
    </form>
  </details>
}
