import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { growthProgress, growthShape, nextWatchStep, type WatchAction, type WatchStep } from './watchBehavior'
import styles from './watch.module.css'

const base = `${import.meta.env.BASE_URL}executioner/`
type Pose = WatchAction | 'idle' | 'finish' | 'peek' | 'hunt' | 'peek-still' | 'calm' | 'calm-still'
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
  /** Away: the same search, twice as frantic (presence design, section 5). */
  hunt: { frames: ['peek-raise', ...LOOK, 'peek-glint', ...LOOK, 'peek-glint'], ms: 200, loopFrom: 1 },
  'peek-still': { frames: ['peek-center'], ms: 0 },
  calm: { frames: ['peek-lower', 'calm-nod'], ms: 500, loopFrom: 1 },
  'calm-still': { frames: ['calm-nod'], ms: 0 },
}
const CALM_MS = 1000
/** Where the executioner bursts to next while hunting: anywhere in the stage, larger than life, never twice in the same spot. */
type Spot = { x: number; y: number; zoom: number; tilt: number }
function huntSpot(random: () => number, from: Spot): Spot {
  let x = random(), y = random()
  for (let tries = 0; tries < 4 && Math.hypot(x - from.x, y - from.y) < 0.4; tries++) { x = random(); y = random() }
  return { x, y, zoom: 1.25 + random() * 0.45, tilt: (random() - 0.5) * 24 }
}
const HOME: Spot = { x: 0.5, y: 0, zoom: 1, tilt: 0 }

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

/** Size of the stage in CSS pixels, observed with the watch window's own ResizeObserver. */
function useStageSize(win: Window) {
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ w: 220, h: 170 })
  useEffect(() => {
    if (!node) return
    const Observer = (win as typeof window).ResizeObserver ?? ResizeObserver
    const observer = new Observer(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [win, node])
  return [setNode, size] as const
}

/**
 * Every timer runs on the watch window itself: the opener tab is throttled once it is hidden.
 * While the user is here the executioner slowly grows until it is pressed flat against the window; a click springs it back.
 * `away` (null when unknown): while true it hunts with the magnifier, and calms down by itself when the user returns.
 * Growth pauses while it hunts. `onShrink` runs on that click, inside the user gesture.
 */
export default function WatchStage({ win, elapsedMs, finishing, asking = false, away = null, onShrink }: { win: Window; elapsedMs: number; finishing: boolean; asking?: boolean; away?: boolean | null; onShrink?: () => void }) {
  const reduced = useReducedMotion(win)
  const elapsed = useRef(elapsedMs)
  const [step, setStep] = useState<WatchStep | null>(null)
  const [x, setX] = useState(0.5)
  const [left, setLeft] = useState(false)
  const [frame, setFrame] = useState<{ pose: Pose; index: number }>({ pose: 'idle', index: 0 })
  const [now, setNow] = useState(() => Date.now())
  const [growth, setGrowth] = useState<{ since: number; pausedAt: number | null }>(() => ({ since: Date.now(), pausedAt: null }))
  const [spring, setSpring] = useState(false)
  const [stageRef, stage] = useStageSize(win)
  const [peeking, setPeeking] = useState(false)
  const [calming, setCalming] = useState(false)
  const [spot, setSpot] = useState<Spot>(HOME)
  useEffect(() => { elapsed.current = elapsedMs }, [elapsedMs])

  /* Presence known: peek while away, calm on return. Adjusting state while rendering, as React recommends for derived resets. */
  const [seenAway, setSeenAway] = useState(away)
  if (seenAway !== away) {
    setSeenAway(away)
    if (away === true && !peeking) { setStep(null); setCalming(false); setPeeking(true) }
    if (away === false && peeking) { setPeeking(false); setCalming(true) }
  }
  if (away === true && !peeking && !calming) { setStep(null); setPeeking(true) }

  /* Growth pauses while the executioner hunts, calms down or stamps; the paused span is added back to `since`. */
  const paused = peeking || calming || finishing
  if (paused && growth.pausedAt === null) setGrowth({ ...growth, pausedAt: now })
  if (!paused && growth.pausedAt !== null) setGrowth({ since: growth.since + Math.max(0, now - growth.pausedAt), pausedAt: null })
  const progress = growthProgress((growth.pausedAt ?? now) - growth.since)
  const shape = growthShape(progress, stage.w, stage.h)
  const pressed = !paused && shape.phase > 0
  useEffect(() => {
    const timer = win.setInterval(() => setNow(Date.now()), 1000)
    return () => win.clearInterval(timer)
  }, [win])
  useEffect(() => {
    if (!spring) return
    const timer = win.setTimeout(() => setSpring(false), 500)
    return () => win.clearTimeout(timer)
  }, [win, spring])
  function shrink() {
    const at = Date.now()
    setNow(at); setGrowth({ since: at, pausedAt: null }); setSpring(true)
    onShrink?.()
  }

  const hunting = peeking && away === true && !reduced && !finishing && !asking
  useEffect(() => {
    if (!hunting) return
    let timer = 0
    const jump = (from: Spot) => {
      const next = huntSpot(Math.random, from)
      setSpot(next)
      timer = win.setTimeout(() => jump(next), 280 + Math.random() * 520)
    }
    timer = win.setTimeout(() => jump(HOME), 120)
    return () => { win.clearTimeout(timer); setSpot(HOME) }
  }, [win, hunting])

  useEffect(() => {
    if (!calming) return
    const timer = win.setTimeout(() => setCalming(false), CALM_MS)
    return () => win.clearTimeout(timer)
  }, [win, calming])

  useEffect(() => {
    if (reduced || finishing || asking || peeking || calming || pressed) return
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
  }, [win, reduced, finishing, asking, peeking, calming, pressed])

  const pose: Pose = finishing ? 'finish' : asking ? 'glare'
    : calming ? (reduced ? 'calm-still' : 'calm')
    : peeking ? (reduced ? 'peek-still' : hunting ? 'hunt' : 'peek')
    : pressed ? 'glare'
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
  const moving = pose === 'run' && step && !asking && !pressed
  const watching = pose === 'peek' || pose === 'hunt' || pose === 'peek-still'
  const marked = watching ? 'peek' : pose === 'calm' || pose === 'calm-still' ? 'calm' : reduced ? undefined : pose
  const settled = reduced || watching || pressed || pose === 'calm' || pose === 'calm-still'
  const growing = !paused
  const place = hunting
    ? { left: `calc(${spot.x} * (100% - 108px))`, bottom: `max(0px, calc(${spot.y} * (100% - 126px)))`, '--zoom': spot.zoom, '--tilt': `${spot.tilt}deg` }
    : { left: `calc(${reduced || pressed ? 0.5 : x} * (100% - 108px))`, transition: moving ? `left ${step.durationMs}ms linear` : 'none',
        ...(growing ? { '--gx': shape.x.toFixed(3), '--gy': shape.y.toFixed(3) } : {}) }
  return <div className={styles.stage} ref={stageRef} data-action={marked} data-away={away === true || undefined} data-reduced={reduced || undefined}
    data-growth={growing ? progress.toFixed(2) : undefined}>
    {growing && !asking && <button type="button" className={styles.shrink} aria-label="집행관 줄이기" title="집행관 줄이기" onClick={shrink} />}
    <div className={styles.actor} data-pose={pose} data-left={(left && !settled) || undefined} data-hunt={hunting || undefined}
      data-grow={growing ? shape.phase : undefined} data-spring={spring || undefined}
      style={place as CSSProperties}>
      <img className={styles.sprite} src={`${base}${spriteFile(name)}.png`} data-frame={name} width={108} height={126} alt="" aria-hidden="true" draggable={false} />
      {watching && <button type="button" className={styles.calm} aria-label="집행관 진정시키기" title="집행관 진정시키기"
        onClick={() => { setPeeking(false); setCalming(true) }} />}
    </div>
    {finishing && <span className={styles.seal} aria-hidden="true">집행 완료</span>}
  </div>
}
