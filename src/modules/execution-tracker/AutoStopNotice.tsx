import ActionButton from './ActionButton'
import type { TaskSession } from './taskSession'
import { formatElapsed } from './watchBehavior'
import styles from './executionFlow.module.css'

/** Tasks the server stopped because nobody answered the overrun warning. */
export default function AutoStopNotice({ tasks, dismiss, disabled }: {
  tasks: (TaskSession & { id: string; title: string; status?: string })[]
  dismiss: (id: string) => void
  disabled?: boolean
}) {
  const stopped = tasks.filter(task => task.auto_stopped_at && task.status !== 'cancelled')
  if (!stopped.length) return null
  return <>{stopped.map(task => <div key={task.id} className={styles.autoStop} role="status">
    <p>‘{task.title}’ 타이머를 반응이 없어 멈췄습니다. 기록된 시간 {formatElapsed(Number(task.elapsed_ms ?? 0))}</p>
    <ActionButton icon="check" label="확인" visibleLabel="확인" disabled={disabled} onClick={() => dismiss(task.id)} />
  </div>)}</>
}
