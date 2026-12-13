import { useEffect, useRef, useState } from 'react'
import { nextWatchStep, peekDue, type WatchAction, type WatchStep } from './watchBehavior'
import styles from './watch.module.css'

const base = `${import.meta.env.BASE_URL}executioner/`
type Pose = WatchAction | 'idle' | 'finish' | 'peek' | 'peek-still' | 'calm' | 'calm-still'
const LOOK = ['peek-left', 'peek-center', 'peek-right', 'peek-center']
/** Cut-only frame lists (design section 5, peek design section 2). `loopFrom` is where the cycle restarts. */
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
  peek: { frames: ['peek-raise', ...LOOK, ...LOOK, ...LOOK, ...LOOK, 'peek-glint'], ms: 450, loopFrom: 1 },
  'peek-still': { frames: ['peek-center'], ms: 0 },
  calm: { frames: ['peek-lower', 'calm-nod'], ms: 500, loopFrom: 1 },
  'calm-still': { frames: ['calm-nod'], ms: 0 },
}
const CALM_MS = 1000

/** Peek frames drawn so far; any missing one shows a stand-in (peek design, section 5). */
const ART_READY: ReadonlySet<string> = new Set(['peek-raise', 'peek-left', 'peek-center', 'peek-right', 'peek-glint', 'peek-lower', 'calm-nod'])
const STAND_IN: Record<string, string> = {
  'peek-raise': 'glare', 'peek-left': 'glare', 'peek-center': 'glare', 'peek-right': 'glare', 'peek-glint': 'glare',
  'peek-lower': 'ledger-2', 'calm-nod': 'ledger-2',
}
function spriteFile(name: string): string {
  return ART_READY.has(name) ? name : STAND_IN[name] ?? name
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
  const [since, setSince] = useState(() => Date.now())
  const [peeking, setPeeking] = useState(false)
  const [calming, setCalming] = useState(false)
  useEffect(() => { elapsed.current = elapsedMs }, [elapsedMs])

  useEffect(() => {
    if (peeking || calming) return
    const timer = win.setInterval(() => { if (peekDue(since, Date.now())) { setStep(null); setPeeking(true) } }, 1000)
    return () => win.clearInterval(timer)
  }, [win, since, peeking, calming])

  useEffect(() => {
    if (!calming) return
    const timer = win.setTimeout(() => { setCalming(false); setSince(Date.now()) }, CALM_MS)
    return () => win.clearTimeout(timer)
  }, [win, calming])

  useEffect(() => {
    if (reduced || finishing || asking || peeking || calming) return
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
  }, [win, reduced, finishing, asking, peeking, calming])

  const pose: Pose = finishing ? 'finish' : asking ? 'glare'
    : calming ? (reduced ? 'calm-still' : 'calm')
    : peeking ? (reduced ? 'peek-still' : 'peek')
    : reduced ? 'idle' : step?.action ?? 'idle'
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
  const watching = pose === 'peek' || pose === 'peek-still'
  const marked = watching ? 'peek' : pose === 'calm' || pose === 'calm-still' ? 'calm' : reduced ? undefined : pose
  const settled = reduced || watching || pose === 'calm' || pose === 'calm-still'
  return <div className={styles.stage} data-action={marked} data-reduced={reduced || undefined}>
    <div className={styles.actor} data-pose={pose} data-left={(left && !settled) || undefined}
      style={{ left: `calc(${reduced ? 0.5 : x} * (100% - 108px))`, transition: moving ? `left ${step.durationMs}ms linear` : 'none' }}>
      <img className={styles.sprite} src={`${base}${spriteFile(name)}.png`} data-frame={name} width={108} height={126} alt="" aria-hidden="true" draggable={false} />
      {watching && <button type="button" className={styles.calm} aria-label="집행관 진정시키기" title="집행관 진정시키기"
        onClick={() => { setPeeking(false); setCalming(true) }} />}
    </div>
    {finishing && <span className={styles.seal} aria-hidden="true">집행 완료</span>}
  </div>
}
