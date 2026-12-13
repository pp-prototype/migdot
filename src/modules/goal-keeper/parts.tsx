import { useRef, useState, type CSSProperties } from 'react'
import { formatDay, weekdayNames, weekdayOf, type Day, type GrassColor, type Project } from './model'
import { checkedOn, currentVersion, planOf, recentDays, setPlan, toggleCheck, type Stages } from './rules'
import { dailyPrinciples, measureValue, percent } from './format'
import { coverHex } from './calendar'
import { useKeeper } from './store'
import { addLink, linkFor, type TaskLink } from './links'
import styles from './goal-keeper.module.css'

/** Achievement as a large light number with its name above it. */
export function Achievement({ value }: { value: number | null }) {
  return <p className={styles.achieve}><span className={styles.achieveLabel}>달성도</span>{percent(value)}</p>
}

const stageText = (state: Stages['items'][number]['state'], progress: number | null) =>
  state === 'done' ? '달성' : state === 'current' ? percent(progress ?? 0) : '대기'

/** One segment per KR stage: reached stages are full, the current one fills as it moves, later ones wait. */
export function StageBar({ stages, color }: { stages: Stages; color: GrassColor }) {
  if (!stages.items.length) return null
  const summary = stages.items.map((item, i) => `${i + 1}단계 ${stageText(item.state, item.progress)}`).join(', ')
  return <div className={styles.stageBar} style={{ '--stage': coverHex(color) } as CSSProperties} role="img" aria-label={`단계 진행: ${summary}`}>
    {stages.items.map((item, i) => <div key={item.measure.id} className={styles.stage} data-state={item.state}>
      <span className={styles.stageTrack}><span style={{ width: `${item.state === 'done' ? 100 : item.state === 'current' ? Math.round((item.progress ?? 0) * 100) : 0}%` }} /></span>
      <span className={styles.stageLabel}>{i + 1}단계 · {stageText(item.state, item.progress)}</span>
    </div>)}
  </div>
}

/** KR stages as plain values: name, current / target and where the stage stands. */
export function StageList({ stages }: { stages: Stages }) {
  const { ws } = useKeeper()
  if (!stages.items.length) return <p className={styles.muted}>Key Result가 없어요.</p>
  return <ol className={styles.stageList}>{stages.items.map((item, i) => <li key={item.measure.id} data-state={item.state}>
    <span className={styles.stageNo}>KR{i + 1}</span>
    <span className={styles.stageName}>{currentVersion(item.measure).title}</span>
    <span className={styles.stageValue}>{item.state === 'locked' ? '앞 단계 달성 후' : measureValue(item.measure, ws.progress)}</span>
    <span className={styles.stageState}>{stageText(item.state, item.progress)}</span>
  </li>)}</ol>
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

/** The routine principles, folded so they stay one line until opened. */
export function DailyPrinciples() {
  return <details className={styles.principles}>
    <summary>오늘의 일과 원칙</summary>
    <p className={styles.muted}>프로젝트는 Objective를 향해 매일 끌고 가는 실제 행동입니다. 판단은 점심 점검에서, 일과에서는 손을 대고 기록만 합니다.</p>
    <ol>{dailyPrinciples.map(line => <li key={line}>{line}</li>)}</ol>
  </details>
}

/** Per project: today's one-line plan and the last 7 days it was actually worked on. Each change saves straight away. */
export function ProjectRoutine({ projects }: { projects: Project[] }) {
  const { ws, today, busy, save } = useKeeper()
  if (!projects.length) return <p className={styles.muted}>프로젝트가 없어요. Objective 화면에서 추가할 수 있어요.</p>
  return <div className={styles.routine}>
    {projects.map(p => <div key={p.id} className={styles.routineRow}>
      <div className={styles.dayRow}>
        <span className={styles.routineTitle}>{p.title}</span>
        <DayToggles title={p.title} today={today} isOn={day => checkedOn(p, day)} onToggle={day => void save(toggleCheck(ws, p.id, day))} disabled={busy} />
      </div>
      <PlanLine project={p} onSave={text => void save(setPlan(ws, p.id, text, today))} />
    </div>)}
  </div>
}

const sentLabels: Record<TaskLink['status'], string> = { open: '실행 중', paused: '실행 보류', completed: '실행 완료', cancelled: '실행 취소됨' }

function PlanLine({ project, onSave }: { project: Project; onSave: (text: string) => void }) {
  const { ws, today, busy, save, execution } = useKeeper()
  const plan = planOf(project, today)
  const [text, setText] = useState(plan.today)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const sendButton = useRef<HTMLButtonElement>(null)
  const commit = () => { if (text.trim() !== plan.today) onSave(text) }
  const sent = linkFor(ws, project.id, today)
  const live = sent && sent.status !== 'cancelled'
  const line = text.trim()

  /** Sends the line as typed; an unsaved edit is saved together with the link so the two writes cannot race. */
  async function send() {
    if (!execution || !line) return
    setSending(true)
    setError('')
    try {
      const taskId = await execution.sendTask(line, { module: 'goal-keeper', ref: project.id, label: project.title })
      const base = line !== plan.today ? setPlan(ws, project.id, line, today) : ws
      if (!await save(addLink(base, { taskId, projectId: project.id, sentOn: today, text: line }))) setError('익스큐셔너에는 보냈지만 여기에 표시하지 못했어요. 새로고침해 주세요.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '보내지 못했어요.')
    } finally {
      setSending(false)
    }
  }

  return <div className={styles.planRow}>
    <label className={styles.planLine}>
      <span>오늘</span>
      <input value={text} onChange={e => setText(e.target.value)} onBlur={e => { if (e.relatedTarget !== sendButton.current) commit() }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit() } }}
        aria-label={`${project.title} 오늘 할 일`} placeholder={plan.previous ? `지난번: ${plan.previous.text}` : '오늘 이 프로젝트에서 할 한 가지'} />
    </label>
    {live
      ? <span className={styles.sentState} data-status={sent.status}>{sentLabels[sent.status]}{plan.today && sent.text !== plan.today ? ' · 보낸 뒤 고침' : ''}</span>
      : execution && line && <button ref={sendButton} type="button" className={styles.textButton} disabled={busy || sending} onClick={() => void send()} aria-label={`${project.title} 오늘 할 일을 익스큐셔너에 보내기`}>
        {sending ? '보내는 중…' : '실행에 보내기'}
      </button>}
    {error && <p className={styles.sendError} role="alert">{error}</p>}
  </div>
}
