import { useEffect, useState } from 'react'
import ActionButton from './ActionButton'
import { Icon } from '../../shared/Icon'
import { elapsedTime, formatDuration, type ExecutionStep, type TaskSession } from './taskSession'
import { isOverrun } from './overrun'
import styles from './executionFlow.module.css'

export function TaskSessionDetails({ task, readOnly, available, changeStep, editStep, confirmRunning }: {
  task: TaskSession
  readOnly?: boolean
  available?: boolean
  changeStep?: (command: 'start_step' | 'complete_step', step: ExecutionStep) => void
  editStep?: (step?: ExecutionStep) => void
  /** Shown once the running task passes the overrun threshold (overrun.ts). */
  confirmRunning?: () => void
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!task.running_since) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [task.running_since])
  const steps = task.steps ?? []
  const showClock = task.first_started_at || task.target_minutes
  if (!task.completion_goal && !showClock && !steps.length && !editStep) return null
  return <div className={styles.session}>
    {task.completion_goal && <p><strong>완료 기준</strong> · {task.completion_goal}</p>}
    {showClock && <p className={styles.clock} data-running={!!task.running_since}>
      <span>{task.running_since ? '실행 중' : '실행 시간'}</span> <time>{formatDuration(elapsedTime(task.elapsed_ms, task.running_since, now))}</time>
      {task.target_minutes && <small>목표 {task.target_minutes}분</small>}
    </p>}
    {confirmRunning && isOverrun(task, now) && <p className={styles.overrun}>아직 집행 중인가? <ActionButton icon="play" label="계속 집행" visibleLabel="계속 집행" disabled={readOnly} onClick={confirmRunning} /></p>}
    {!!steps.length && <ol className={styles.steps} aria-label="실행 단위">{steps.map(step => {
      const running = step.id === task.active_step_id && !!task.step_started_at
      return <li key={step.id} data-done={step.completed} data-running={running}>
        <div>{step.completed && <span role="img" aria-label="완료"><Icon name="check" /></span>}<span>{step.title}</span> {(running || step.elapsed_ms > 0) && <time>{formatDuration(elapsedTime(step.elapsed_ms, running ? task.step_started_at : null, now))}</time>}</div>
        {!step.completed && changeStep && <div className={styles.controls}>
          {!running && <ActionButton icon="play" label={`${step.title} 시작`} visibleLabel="시작" disabled={readOnly || !available} onClick={() => changeStep('start_step', step)} />}
          <ActionButton icon="check" label={`${step.title} 단위 완료`} visibleLabel="단위 완료" disabled={readOnly || !available} onClick={() => changeStep('complete_step', step)} />
          {editStep && <ActionButton icon="edit" label={`${step.title} 수정`} disabled={readOnly} onClick={() => editStep(step)} />}
        </div>}
      </li>
    })}</ol>}
    {editStep && <ActionButton icon="plus" label="실행 단위 추가" visibleLabel="실행 단위 추가" disabled={readOnly || steps.length >= 20} onClick={() => editStep()} />}
  </div>
}

export function TaskReview({ task }: { task: TaskSession }) {
  if (!task.result_note && !task.review_note) return null
  return <dl className={styles.review}>
    {task.result_note && <div><dt>끝낸 일</dt><dd>{task.result_note}</dd></div>}
    {task.review_note && <div><dt>다음에 바꿀 점</dt><dd>{task.review_note}</dd></div>}
  </dl>
}
