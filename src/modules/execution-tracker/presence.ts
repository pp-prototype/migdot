import { useEffect, useRef, useState } from 'react'

/** Presence rules (docs/meetings/2026-12-13-executioner-presence.md). The clock runs only while a watch window is open and the user is here. */
export const AWAY_AFTER_MS = 3 * 60_000
export const HEARTBEAT_MS = 45_000
/** A running clock nobody has reported on for this long belongs to a watch window that died. Same grace as the SQL auto-stop. */
export const STALE_AFTER_MS = 150_000

export type Clock = { active: boolean; running: boolean; lastSeen: number | null }
export type Presence = { watching: boolean; away: boolean; awaySince: number | null; closedHere: boolean; now: number }
export type ClockMove = { kind: 'hold'; at: number } | { kind: 'resume' } | null

export function clockMove(clock: Clock, p: Presence): ClockMove {
  if (!clock.active) return null
  if (!clock.running) return p.watching && !p.away ? { kind: 'resume' } : null
  if (p.watching) return p.away ? { kind: 'hold', at: p.awaySince ?? p.now } : null
  if (p.closedHere) return { kind: 'hold', at: p.now }
  // Another tab or device may be watching; it keeps the heartbeat fresh. Without one, stop where it went quiet.
  if (clock.lastSeen !== null && p.now - clock.lastSeen > STALE_AFTER_MS) return { kind: 'hold', at: clock.lastSeen }
  return null
}

/** Idle Detection API: Chrome/Edge only, secure contexts only, not in lib.dom yet. */
type IdleState = { userState: 'active' | 'idle' | null; screenState: 'locked' | 'unlocked' | null }
type IdleDetectorInstance = IdleState & EventTarget & { start(options: { threshold: number; signal: AbortSignal }): Promise<void> }
type IdleDetectorClass = { new(): IdleDetectorInstance; requestPermission(): Promise<'granted' | 'denied'> }
const detectorClass = () => (window as Window & { IdleDetector?: IdleDetectorClass }).IdleDetector
export const idleSupported = () => typeof detectorClass() === 'function' && window.isSecureContext

export type IdleWatch = {
  /** Detection is running: `away` is meaningful. */
  available: boolean
  away: boolean
  /** When the user went quiet: the moment input stopped, not the moment the threshold passed. */
  awaySince: number | null
  /** The browser could ask for permission (a click must call `request`). */
  askable: boolean
  request: () => void
}

async function permissionState(): Promise<PermissionStatus | null> {
  try { return await navigator.permissions.query({ name: 'idle-detection' as PermissionName }) } catch { return null }
}

/** Watches whether the user is at the computer (any app, not just this tab). Off when `enabled` is false. */
export function useIdle(enabled: boolean): IdleWatch {
  const [permission, setPermission] = useState<PermissionState | 'unsupported'>(() => idleSupported() ? 'prompt' : 'unsupported')
  const [state, setState] = useState<{ running: boolean; away: boolean; awaySince: number | null }>({ running: false, away: false, awaySince: null })

  useEffect(() => {
    if (!idleSupported()) return
    let status: PermissionStatus | null = null
    let cancelled = false
    const update = () => { if (status && !cancelled) setPermission(status.state) }
    void permissionState().then(result => { status = result; update(); status?.addEventListener('change', update) })
    return () => { cancelled = true; status?.removeEventListener('change', update) }
  }, [])

  const on = enabled && permission === 'granted'
  useEffect(() => {
    const Detector = detectorClass()
    if (!on || !Detector) return
    const controller = new AbortController()
    const detector = new Detector()
    const read = () => {
      const idle = detector.userState === 'idle'
      const away = idle || detector.screenState === 'locked'
      const now = Date.now()
      setState(current => ({ running: true, away, awaySince: away ? current.away ? current.awaySince : idle ? now - AWAY_AFTER_MS : now : null }))
    }
    detector.addEventListener('change', read)
    detector.start({ threshold: AWAY_AFTER_MS, signal: controller.signal }).then(read, () => setState({ running: false, away: false, awaySince: null }))
    return () => { controller.abort(); detector.removeEventListener('change', read); setState({ running: false, away: false, awaySince: null }) }
  }, [on])

  return {
    available: on && state.running,
    away: on && state.running && state.away,
    awaySince: on && state.running ? state.awaySince : null,
    askable: permission === 'prompt',
    request: () => {
      const Detector = detectorClass()
      if (Detector) void Detector.requestPermission().then(result => setPermission(result), () => setPermission('denied'))
    },
  }
}

/** Whether this tab is on screen. The in-page watch (no PiP) only counts while it is. */
export function useDocumentVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const change = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  return visible
}

type Result = Promise<boolean> | boolean
/**
 * Keeps the saved clock in step with presence: holds it when the watch closes, the user leaves or the window went quiet,
 * resumes it when both are back, and sends a heartbeat while it runs. One request at a time; a failure waits for the next tick.
 */
export function usePresenceClock({ taskId, running, lastSeen, watching, away, awaySince, timer, hold, resume, touch }: {
  taskId: string | null; running: boolean; lastSeen: number | null; watching: boolean; away: boolean; awaySince: number | null
  /** The window whose timers to use: the watch window when open, since a hidden opener tab is throttled. */
  timer: Window
  hold: (id: string, at: number) => Result; resume: (id: string) => Result; touch: (id: string) => Result
}) {
  const [tick, setTick] = useState(0)
  const closedHere = useRef<string | null>(null)
  const watchedTask = useRef<string | null>(null)
  const inFlight = useRef(false)
  const failedAt = useRef(0)
  const lastTouch = useRef(0)

  useEffect(() => {
    if (watching && taskId) { watchedTask.current = taskId; if (closedHere.current === taskId) closedHere.current = null }
    else if (!watching && watchedTask.current) { closedHere.current = watchedTask.current; watchedTask.current = null }
  }, [watching, taskId])

  useEffect(() => {
    const id = timer.setInterval(() => setTick(value => value + 1), 15_000)
    return () => timer.clearInterval(id)
  }, [timer])

  useEffect(() => {
    if (!taskId || inFlight.current) return
    const now = Date.now()
    if (now - failedAt.current < 15_000) return
    const move = clockMove({ active: true, running, lastSeen }, { watching, away, awaySince, closedHere: closedHere.current === taskId, now })
    let request: Result | null = null
    if (move?.kind === 'hold') request = hold(taskId, move.at)
    else if (move?.kind === 'resume') { request = resume(taskId); lastTouch.current = now }
    else if (running && watching && !away && now - lastTouch.current >= HEARTBEAT_MS) { request = touch(taskId); lastTouch.current = now }
    if (request === null) return
    inFlight.current = true
    void Promise.resolve(request).then(ok => { if (!ok) failedAt.current = Date.now() }, () => { failedAt.current = Date.now() })
      .finally(() => { inFlight.current = false; setTick(value => value + 1) })
  }, [taskId, running, lastSeen, watching, away, awaySince, hold, resume, touch, tick])
}

const time = (value?: string | null) => value ? Date.parse(value) : null
/**
 * Everything a tracker page needs for presence. `task` is the active task (null when none). With Document PiP the
 * watch window counts while open; without it the page shows the watch inline and counts while the tab is on screen.
 */
export function useWatchPresence({ task, watched, win, supported, hold, resume, touch }: {
  task: { id: string; running_since?: string | null; last_seen_at?: string | null } | null
  /** Whatever the watch shows, including a task whose completion stamp is still playing. */
  watched: boolean
  win: Window | null; supported: boolean
  hold: (id: string, at: number) => Result; resume: (id: string) => Result; touch: (id: string) => Result
}) {
  const visible = useDocumentVisible()
  const idle = useIdle(!!task)
  const watching = !!task && (supported ? !!win : visible)
  usePresenceClock({
    taskId: task?.id ?? null, running: !!task?.running_since, lastSeen: time(task?.last_seen_at) ?? time(task?.running_since),
    watching, away: idle.away, awaySince: idle.awaySince, timer: win ?? window, hold, resume, touch,
  })
  return { idle, watching, inline: !supported && watched, away: idle.available ? idle.away : null }
}
