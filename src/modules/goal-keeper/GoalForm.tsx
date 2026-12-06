import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { newId, weekdayNames, type Goal, type GrassColor, type Weekday, type Workspace } from './model'
import { activate, MAX_KEY_RESULTS, nextCoverColor, overLimit, suggestReviewDay } from './rules'
import { CoverPicker } from './CoverPicker'
import { MeasureFields } from './MeasureFields'
import { blankMeasure, draftToVersion, measureDraftValid, type MeasureDraft } from './format'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

const NEW_AREA = '__new'

export function ReviewDayField({ value, onChange }: { value: Weekday; onChange: (day: Weekday) => void }) {
  return <label className={styles.field}><span>점검 요일</span>
    <select value={value} onChange={e => onChange(Number(e.target.value) as Weekday)}>
      {([1, 2, 3, 4, 5] as Weekday[]).map(day => <option key={day} value={day}>{weekdayNames[day]} 점심</option>)}
    </select>
  </label>
}

export default function GoalForm() {
  const { ws, today, busy, save } = useKeeper()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [why, setWhy] = useState('')
  const [areaId, setAreaId] = useState(ws.areas[0]?.id ?? NEW_AREA)
  const [areaName, setAreaName] = useState('')
  const [end, setEnd] = useState('')
  const [state, setState] = useState<'active' | 'waiting'>(overLimit(ws) ? 'waiting' : 'active')
  const [reviewDay, setReviewDay] = useState<Weekday>(() => suggestReviewDay(ws))
  const [reason, setReason] = useState('')
  const [measures, setMeasures] = useState<MeasureDraft[]>([blankMeasure()])
  const [color, setColor] = useState<GrassColor>(() => nextCoverColor(ws))
  const [projects, setProjects] = useState<string[]>([''])
  const [error, setError] = useState('')

  const full = state === 'active' && overLimit(ws)
  const missing = [
    title.trim() ? '' : '이루고 싶은 것',
    areaId === NEW_AREA && ws.areas.length && !areaName.trim() ? '새 분야 이름' : '',
    full && !reason.trim() ? '진행으로 올리는 이유' : '',
    ...measures.map((m, i) => (measureDraftValid(m) ? '' : `KR${i + 1}의 ${m.title.trim() ? '목표값' : '이름'}`)),
  ].filter(Boolean)
  const ready = missing.length === 0
  const startsWaiting = overLimit(ws)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    const goalId = newId()
    let next: Workspace = ws
    let area: string | null = areaId === NEW_AREA ? null : areaId
    if (areaId === NEW_AREA && areaName.trim()) {
      area = newId()
      next = { ...next, areas: [...next.areas, { id: area, name: areaName.trim() }] }
    }
    const goal: Goal = { id: goalId, areaId: area, title: title.trim(), why: why.trim(), start: today, end: end || null, state: 'waiting', reviewDay: null, activatedAt: null, overLimitReason: null, directions: [], closed: null, color }
    next = {
      ...next,
      goals: [...next.goals, goal],
      measures: [...next.measures, ...measures.map(m => ({ id: newId(), goalId, kind: m.kind, versions: [draftToVersion(m, today, null)] }))],
      projects: [...next.projects, ...projects.filter(p => p.trim()).map(p => ({ id: newId(), goalId, areaId: area, title: p.trim(), state: 'active' as const, due: null, checks: [] }))],
    }
    try {
      if (state === 'active') next = activate(next, goalId, { reviewDay, reason, today })
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.')
      return
    }
    if (await save(next)) navigate(`/goal-keeper/goals/${goalId}`)
  }

  return <form className={styles.form} onSubmit={submit} aria-labelledby="gk-new">
    <h2 id="gk-new">Objective 설정</h2>
    <fieldset className={styles.group}>
      <legend>Objective</legend>
      <CoverPicker value={color} onChange={setColor} />
      <label className={styles.field}><span>이루고 싶은 것</span><input value={title} onChange={e => setTitle(e.target.value)} required /></label>
      <label className={styles.field}><span>왜 중요한가요 · 선택</span><textarea rows={2} value={why} onChange={e => setWhy(e.target.value)} /></label>
      <div className={styles.row}>
        <label className={styles.field}><span>분야</span>
          <select value={areaId} onChange={e => setAreaId(e.target.value)}>
            {ws.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value={NEW_AREA}>새 분야</option>
          </select>
        </label>
        {areaId === NEW_AREA && <label className={styles.field}><span>새 분야 이름</span><input value={areaName} onChange={e => setAreaName(e.target.value)} placeholder="업무, 개인, 공부" /></label>}
        <label className={styles.field}><span>끝 날짜 · 선택</span><input type="date" value={end} onChange={e => setEnd(e.target.value)} /></label>
      </div>
    </fieldset>

    <fieldset className={styles.group}>
      <legend>지금 진행할까요?</legend>
      <div className={styles.segmented} role="radiogroup" aria-label="Objective 상태">
        <label><input type="radio" checked={state === 'active'} onChange={() => setState('active')} /> 진행</label>
        <label><input type="radio" checked={state === 'waiting'} onChange={() => setState('waiting')} /> 대기</label>
      </div>
      {startsWaiting && state === 'waiting' && <p className={styles.muted}>진행 중인 Objective가 이미 {ws.settings.activeLimit}개라 대기로 시작해요. 진행을 고르면 이유를 적고 올릴 수 있어요.</p>}
      {state === 'active' && <ReviewDayField value={reviewDay} onChange={setReviewDay} />}
      {full && <label className={styles.field}><span>진행 중인 Objective가 이미 {ws.settings.activeLimit}개예요. 그래도 올리는 이유를 적어 주세요.</span><textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} /></label>}
    </fieldset>

    <p className={styles.muted}>Key Result는 순서대로 달성하는 단계예요. KR1을 달성해야 KR2가 열려요. 최대 {MAX_KEY_RESULTS}단계.</p>
    {measures.map((m, i) => <MeasureFields key={i} label={`KR${i + 1} · ${i + 1}단계`} draft={m} onChange={next => setMeasures(measures.map((x, j) => (j === i ? next : x)))} />)}
    <div className={styles.inlineActions}>
      {measures.length < MAX_KEY_RESULTS && <button type="button" className={styles.ghost} onClick={() => setMeasures([...measures, blankMeasure()])}>KR{measures.length + 1} 단계 추가</button>}
      {measures.length > 1 && <button type="button" className={styles.ghost} onClick={() => setMeasures(measures.slice(0, -1))}>마지막 단계 빼기</button>}
    </div>

    <fieldset className={styles.group}>
      <legend>프로젝트 · 선택</legend>
      {projects.map((p, i) => <label key={i} className={styles.field}><span>프로젝트 {i + 1}</span><input value={p} onChange={e => setProjects(projects.map((x, j) => (j === i ? e.target.value : x)))} placeholder="실제로 손을 대는 일" /></label>)}
      <button type="button" className={styles.ghost} onClick={() => setProjects([...projects, ''])}>프로젝트 추가</button>
    </fieldset>

    {error && <p className={styles.alert} role="alert">{error}</p>}
    <div className={styles.inlineActions}>
      <button type="submit" className={styles.primary} disabled={!ready || busy}>Objective 저장</button>
      {!ready && <span className={styles.muted} role="status">저장하려면 적어 주세요: {missing.join(', ')}</span>}
      <button type="button" className={styles.ghost} onClick={() => navigate('/goal-keeper')}>취소</button>
    </div>
  </form>
}
