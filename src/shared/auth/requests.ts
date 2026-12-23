import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './context'

/*
 * The signed-in account's own module access requests (supabase/migrations/202612220002_app_access_requests.sql).
 * Until that migration is applied the table is missing: the state is then "unavailable" and the pages say so
 * instead of failing. The local preview opens every app, so it keeps requests in memory only.
 */
export type RequestsStatus = 'loading' | 'ready' | 'unavailable'

export function useAccessRequests() {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.status === 'ready' ? auth.user?.id : undefined
  const [status, setStatus] = useState<RequestsStatus>(preview ? 'ready' : 'loading')
  const [requested, setRequested] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sequence = useRef(0)

  const load = useCallback(async () => {
    if (!owner || !supabase) return
    const id = ++sequence.current
    const { data, error } = await supabase.from('app_access_requests').select('module_id').eq('user_id', owner)
    if (id !== sequence.current) return
    if (error) { setStatus('unavailable'); setRequested([]); return }
    setStatus('ready')
    setRequested((data as { module_id: string }[]).map(row => row.module_id))
  }, [owner])

  const invalidate = useCallback(() => { sequence.current++ }, [])
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => { if (!cancelled) void load() })
    return () => { cancelled = true; invalidate() }
  }, [load, invalidate])

  async function change(moduleId: string, ask: boolean) {
    if (busy) return
    setError('')
    if (preview) { setRequested(list => ask ? [...list, moduleId] : list.filter(id => id !== moduleId)); return }
    if (!supabase) return
    setBusy(true)
    try {
      const { error } = ask
        ? await supabase.rpc('request_module_access', { target_module: moduleId })
        : await supabase.rpc('cancel_module_access_request', { target_module: moduleId })
      // The owner may have granted the app in the meantime: refresh access so the page offers "open" instead.
      if (error) { await auth.refresh(); setError(ask ? '신청하지 못했어요. 이미 열렸는지 확인한 뒤 다시 시도해 주세요.' : '신청을 취소하지 못했어요. 다시 시도해 주세요.') }
      await load()
    } finally { setBusy(false) }
  }

  return { status, requested, busy, error, request: (id: string) => change(id, true), cancel: (id: string) => change(id, false) }
}
