import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { supabase } from '../../shared/lib/supabase'
import { applyLocal, parseDuty, sampleDuty, type Command, type Duty, type Payload } from './shift'

export const shiftMigration = 'supabase/migrations/202612240004_execution_shifts.sql'
type Failure = { text: string; resend: boolean }

/**
 * The day's state and its one write path. A request whose answer was lost is kept and can be sent again as it was:
 * its ids are the same, so the server applies it once.
 */
export function useDuty() {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const [duty, setDuty] = useState<Duty | null>(() => (preview ? sampleDuty() : null))
  /** Server clock minus this device's clock. */
  const [skew, setSkew] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const lock = useRef(false)
  const lost = useRef<{ command: Command; payload: Payload } | null>(null)
  const sequence = useRef(0)

  const accept = useCallback((data: unknown) => {
    const next = parseDuty(data)
    setSkew(Date.parse(next.now) - Date.now())
    setDuty(next)
  }, [])
  const load = useCallback(async () => {
    if (preview) return
    const request = ++sequence.current
    try {
      const { data, error } = await supabase!.rpc('get_execution_shift')
      if (error) throw error
      if (request !== sequence.current) return
      accept(data); lost.current = null; setFailure(null)
    } catch (error) {
      if (request !== sequence.current) return
      const missing = ['PGRST202', '42883'].includes((error as { code?: string }).code ?? '')
      setFailure({ resend: false, text: missing ? `데이터베이스에 새 집행장이 아직 없습니다. ${shiftMigration}을 적용하세요.` : '기록을 불러오지 못했습니다. 연결을 확인하고 다시 불러오세요.' })
    }
  }, [preview, accept])

  useEffect(() => {
    if (preview) return
    queueMicrotask(() => void load())
    const refresh = () => { if (!lock.current && !lost.current && document.visibilityState === 'visible') void load() }
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh) }
  }, [preview, load])

  async function change(command: Command, payload: Payload = {}): Promise<boolean> {
    if (!duty || lock.current) return false
    if (preview) {
      try { setDuty(applyLocal(duty, command, payload)); return true } catch { return false }
    }
    lock.current = true; setBusy(true); setFailure(null)
    sequence.current++
    try {
      const { data, error } = await supabase!.rpc('change_execution_shift', { command, payload })
      if (error) throw error
      accept(data); lost.current = null
      return true
    } catch (error) {
      // A five-character code is the database's own answer: nothing was saved. Anything else may have been.
      const refused = /^[0-9A-Z]{5}$/.test((error as { code?: string }).code ?? '')
      lost.current = refused ? null : { command, payload }
      setFailure(refused
        ? { resend: false, text: '다른 화면에서 먼저 바뀌어 저장하지 않았습니다. 최신 기록을 불러오세요.' }
        : { resend: true, text: '저장 결과를 확인하지 못했습니다. 다시 보내도 두 번 기록되지 않습니다.' })
      return false
    } finally { lock.current = false; setBusy(false) }
  }
  const resend = () => { const request = lost.current; return request ? change(request.command, request.payload) : Promise.resolve(false) }
  return { duty, skew, busy, failure, preview, load, change, resend }
}

/** The current time on the server's clock, once a second. */
export function useNow(skew: number) {
  const [now, setNow] = useState(() => Date.now() + skew)
  useEffect(() => {
    const tick = () => setNow(Date.now() + skew)
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [skew])
  return now
}
