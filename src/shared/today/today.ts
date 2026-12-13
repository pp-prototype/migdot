import { useEffect, useRef, useState } from 'react'

/*
 * The main page's "today" board. Each module may export a TodayCard (registered as `today` in shell/modules.ts)
 * that loads its own data and renders it in this frame: one key line, one supporting line, one action.
 */

export type TodayView = { headline: string; detail?: string; action: { label: string; to: string } }
export type FrameState = { status: 'loading' } | { status: 'error'; retry: () => void } | { status: 'ready'; view: TodayView }

/** Loads once on mount and again when the window regains focus; the last result stays visible while it reloads. */
export function useTodayData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; error: boolean }>({ data: null, error: false })
  const [attempt, setAttempt] = useState(0)
  const loader = useRef(load)
  useEffect(() => { loader.current = load })
  useEffect(() => {
    let live = true
    loader.current().then(
      data => { if (live) setState({ data, error: false }) },
      () => { if (live) setState(previous => (previous.data === null ? { data: null, error: true } : previous)) },
    )
    return () => { live = false }
  }, [attempt])
  useEffect(() => {
    const reload = () => setAttempt(value => value + 1)
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])
  const retry = () => { setState({ data: null, error: false }); setAttempt(value => value + 1) }
  return { ...state, retry }
}

/** Turns a loader result into the frame's state. */
export function frameState<T>(result: { data: T | null; error: boolean; retry: () => void }, view: (data: T) => TodayView): FrameState {
  if (result.data !== null) return { status: 'ready', view: view(result.data) }
  return result.error ? { status: 'error', retry: result.retry } : { status: 'loading' }
}

/** What the board passes to every module's TodayCard. */
export type TodayCardProps = { id: string; title: string; icon: string }
