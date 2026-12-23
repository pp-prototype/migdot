import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { dailyDots, seoulDay, type ActivityRow, type DailyDots } from '../../../supabase/functions/_shared/daily-dots.ts'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/context'

/*
 * The signed-in account's daily dots (supabase/migrations/202612220003_app_activity_days.sql), shared by the home
 * card and the gold-dot launcher so both show the same streak from one request. It reloads when the window comes
 * back and whenever a reader asks (opening the home, opening the switcher), since saves happen inside the apps.
 * Before the migration the function is missing and the state is "unavailable": the dots then stay out of sight.
 * The local preview shows a sample: a token already used, today still open, and a few earlier months.
 */
export type DotsState = { status: 'hidden' | 'loading' | 'unavailable' } | { status: 'ready'; dots: DailyDots }

const states = new Map<string, DotsState>()
const listeners = new Set<() => void>()
const running = new Map<string, Promise<void>>()
const emit = () => listeners.forEach(listener => listener())
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

function previewRows(today: string): ActivityRow[] {
  const at = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) - offset * 86_400_000).toISOString().slice(0, 10)
  const apps = ['execution-tracker', 'habit-ninja', 'goal-keeper', 'stilla']
  // Earlier months: every other day (no run, so no tokens), for past pictures in the strip.
  const earlier = Array.from({ length: 46 }, (_, i) => 120 - i * 2)
    .flatMap(offset => apps.slice(0, 1 + (offset % 3)).map(module_id => ({ day: at(offset), module_id })))
  const recent = Array.from({ length: 16 }, (_, i) => 16 - i).filter(offset => offset !== 6)
    .flatMap(offset => apps.slice(0, 1 + (offset % 2)).map(module_id => ({ day: at(offset), module_id })))
  return [...earlier, ...recent]
}

function load(owner: string) {
  if (running.has(owner)) return running.get(owner)!
  if (!states.has(owner)) { states.set(owner, { status: 'loading' }); emit() }
  const task = (async () => {
    try {
      const today = seoulDay()
      if (owner === 'preview') { states.set(owner, { status: 'ready', dots: dailyDots(previewRows(today), today) }); return }
      if (!supabase) return
      const { data, error } = await supabase.rpc('get_activity_days')
      if (error) { states.set(owner, { status: 'unavailable' }); return }
      const rows = (data as { day: string; modules: string[] }[]).flatMap(({ day, modules }) => modules.map(module_id => ({ day, module_id })))
      states.set(owner, { status: 'ready', dots: dailyDots(rows, today) })
    } catch {
      states.set(owner, { status: 'unavailable' })
    } finally {
      running.delete(owner)
      emit()
    }
  })()
  running.set(owner, task)
  return task
}

export function useDailyDots() {
  const auth = useAuth()
  // Only accounts that can open apps make dots; a pending account has nothing to record yet.
  const owner = auth.status === 'preview' ? 'preview' : auth.status === 'ready' && auth.access?.approved && auth.user ? auth.user.id : null
  const state = useSyncExternalStore(subscribe, () => (owner ? states.get(owner) : undefined))
  const refresh = useCallback(() => { if (owner) void load(owner) }, [owner])
  useEffect(() => {
    if (!owner) return
    queueMicrotask(() => void load(owner))
    const again = () => { if (document.visibilityState === 'visible') void load(owner) }
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again) }
  }, [owner])
  return { state: owner ? state ?? { status: 'loading' as const } : { status: 'hidden' as const }, refresh }
}
