import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ActionButton from './ActionButton'
import WatchStage from './WatchStage'
import { elapsedTime, type TaskSession } from './taskSession'
import { formatElapsed } from './watchBehavior'
import { isOverrun } from './overrun'
import styles from './watch.module.css'

type Result = Promise<boolean> | boolean
export function WatchWindow({ win, title, stepTitle, session, busy, onPause, onComplete, onDone, onContinue }: {
  win: Window; title: string; stepTitle?: string; session: TaskSession; busy: boolean
  onPause: () => Result; onComplete: () => Result; onDone: () => void
  /** "계속 집행": confirms a task that passed the overrun threshold. */
  onContinue?: () => Result
}) {
  const [now, setNow] = useState(() => Date.now())
  const [finishing, setFinishing] = useState(false)
  const [failed, setFailed] = useState(false)
  const sealTimer = useRef(0)
  useEffect(() => () => win.clearTimeout(sealTimer.current), [win])
  useEffect(() => {
    const timer = win.setInterval(() => setNow(Date.now()), 1000)
    return () => win.clearInterval(timer)
  }, [win])

  async function act(kind: 'pause' | 'complete' | 'continue') {
    setFailed(false)
    if (!await (kind === 'pause' ? onPause() : kind === 'continue' ? onContinue?.() ?? true : onComplete())) { setFailed(true); return }
    if (kind === 'continue') return
    if (kind === 'pause') return onDone()
    setFinishing(true)
    sealTimer.current = win.setTimeout(onDone, 1400)
  }

  const elapsed = elapsedTime(session.elapsed_ms, session.running_since, now)
  const over = !!session.target_minutes && elapsed > session.target_minutes * 60_000
  const asking = !!onContinue && !finishing && isOverrun(session, now)
  return createPortal(<div className={styles.window} data-open={asking || failed || finishing || undefined}>
    <WatchStage win={win} elapsedMs={elapsed} finishing={finishing} asking={asking} />
    <div className={styles.header}>
      <div className={styles.titles}><strong>{title}</strong>{stepTitle && <span>└ {stepTitle}</span>}</div>
    </div>
    <time className={styles.clock} aria-label="집행 시간" data-over={over || undefined}>{formatElapsed(elapsed)}</time>
    {asking && <p className={styles.asking}>아직 집행 중인가?</p>}
    {failed && <p className={styles.error} role="alert">저장하지 못했습니다. 메인 화면을 확인하세요.</p>}
    <div className={styles.actions}>
      <ActionButton icon="pause" label="멈춤" disabled={busy || finishing} onClick={() => void act('pause')} />
      <ActionButton icon="check" label="완료" tone={asking ? 'default' : 'primary'} disabled={busy || finishing} onClick={() => void act('complete')} />
      {asking && <ActionButton icon="play" label="계속 집행" visibleLabel="계속 집행" tone="primary" disabled={busy} onClick={() => void act('continue')} />}
    </div>
  </div>, win.document.body)
}
