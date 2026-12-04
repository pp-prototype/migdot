import { useEffect, useRef, useState } from 'react'
import { nextWatchStep, type WatchAction, type WatchStep } from './watchBehavior'
import styles from './watch.module.css'

const base = `${import.meta.env.BASE_URL}executioner/`
type Pose = WatchAction | 'idle' | 'finish'
/** Cut-only frame lists (design section 5). `loopFrom` is where the cycle restarts. */
const FRAMES: Record<Pose, { frames: string[]; ms: number; loopFrom?: number }> = {
  idle: { frames: ['idle'], ms: 0 },
  run: { frames: ['run-1', 'run-2', 'run-3', 'run-4'], ms: 120 },
  jump: { frames: ['run-2'], ms: 0 },
  polish: { frames: ['polish-1', 'polish-2'], ms: 200 },
  breathe: { frames: ['breathe', 'breathe', 'breathe', 'polish-1', 'polish-2'], ms: 200, loopFrom: 3 },
  glare: { frames: ['glare'], ms: 0 },
  ledger: { frames: ['ledger-1', 'ledger-2'], ms: 400, loopFrom: 1 },
  stamp: { frames: ['stamp-ready', 'stamp'], ms: 160 },
  finish: { frames: ['stamp-ready', 'stamp'], ms: 240, loopFrom: 1 },
}

function useReducedMotion(win: Window) {
  const [reduced, setReduced] = useState(() => win.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = win.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduced(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [win])
  return reduced
}

/** Every timer runs on the watch window itself: the opener tab is throttled once it is hidden. */
export default function WatchStage({ win, elapsedMs, finishing, asking = false }: { win: Window; elapsedMs: number; finishing: boolean; asking?: boolean }) {
  const reduced = useReducedMotion(win)
  const elapsed = useRef(elapsedMs)
  const [step, setStep] = useState<WatchStep | null>(null)
  const [x, setX] = useState(0.5)
  const [left, setLeft] = useState(false)
  const [frame, setFrame] = useState<{ pose: Pose; index: number }>({ pose: 'idle', index: 0 })
  useEffect(() => { elapsed.current = elapsedMs }, [elapsedMs])

  useEffect(() => {
    if (reduced || finishing || asking) return
    let timer = 0
    const next = (previous: WatchAction | null, from: number) => {
      const chosen = nextWatchStep({ elapsedMs: elapsed.current, previous, x: from, random: Math.random })
      setStep(chosen); setX(chosen.toX)
      if (chosen.action === 'run') setLeft(chosen.toX < from)
      timer = win.setTimeout(() => {
        setStep(null)
        timer = win.setTimeout(() => next(chosen.action, chosen.toX), chosen.pauseMs)
      }, chosen.durationMs)
    }
    timer = win.setTimeout(() => next(null, 0.5), 300)
    return () => win.clearTimeout(timer)
  }, [win, reduced, finishing, asking])

  const pose: Pose = finishing ? 'finish' : reduced ? 'idle' : asking ? 'glare' : step?.action ?? 'idle'
  const { frames, ms, loopFrom = 0 } = FRAMES[pose]
  useEffect(() => {
    if (!ms) return
    const timer = win.setInterval(() => setFrame(current => {
      const index = current.pose === pose ? current.index : 0
      return { pose, index: index + 1 < frames.length ? index + 1 : loopFrom }
    }), ms)
    return () => win.clearInterval(timer)
  }, [win, pose, ms, frames.length, loopFrom])

  const name = frames[frame.pose === pose ? Math.min(frame.index, frames.length - 1) : 0]
  const moving = pose === 'run' && step && !asking
  return <div className={styles.stage} data-action={reduced ? undefined : pose} data-reduced={reduced || undefined} aria-hidden="true">
    <div className={styles.actor} data-pose={pose} data-left={left || undefined}
      style={{ left: `calc(${reduced ? 0.5 : x} * (100% - 108px))`, transition: moving ? `left ${step.durationMs}ms linear` : 'none' }}>
      <img className={styles.sprite} src={`${base}${name}.png`} data-frame={name} width={108} height={126} alt="" draggable={false} />
    </div>
    {finishing && <span className={styles.seal}>집행 완료</span>}
  </div>
}
