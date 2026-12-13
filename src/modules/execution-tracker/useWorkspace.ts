import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { supabase } from '../../shared/lib/supabase'
import { parseWorkspace, type Workspace } from './workspace'

export function useWorkspace(editing: boolean) {
  const auth = useAuth()
  const owner = auth.user!.id
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadRequired, setReloadRequired] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const sequence = useRef(0)
  const writeLock = useRef(false)
  const pendingRequest = useRef<{ id: string; signature: string } | null>(null)
  const load = useCallback(async () => {
    const request = ++sequence.current
    try {
      const { data, error } = await supabase!.rpc('get_execution_workspace')
      if (error) throw error
      const next = parseWorkspace(data, owner)
      if (request === sequence.current) { setWorkspace(next); setError(''); setReloadRequired(false) }
    } catch {
      if (request === sequence.current) { setReloadRequired(true); setError('기록을 불러오지 못했습니다. 다시 연결한 뒤 최신 기록을 불러오세요.') }
    }
  }, [owner])
  const invalidate = useCallback(() => { sequence.current++ }, [])
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => { if (!cancelled) void load() })
    return () => { cancelled = true; invalidate() }
  }, [load, invalidate])
  useEffect(() => {
    const refresh = () => { setOnline(navigator.onLine); if (!writeLock.current && !editing && document.visibilityState === 'visible') void load() }
    const offline = () => setOnline(false)
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh); window.addEventListener('offline', offline); document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); window.removeEventListener('offline', offline); document.removeEventListener('visibilitychange', refresh) }
  }, [load, editing])
  async function change(command: string, payload: Record<string, unknown>, message: string) {
    if (!workspace || writeLock.current || !navigator.onLine || reloadRequired) return false
    writeLock.current = true; setBusy(true); setError(''); setNotice('')
    const request = ++sequence.current
    try {
      const signature = JSON.stringify({ command, payload })
      const requestId = pendingRequest.current?.signature === signature ? pendingRequest.current.id : crypto.randomUUID()
      pendingRequest.current = { id: requestId, signature }
      const { data, error } = await supabase!.rpc('change_execution_workspace', { expected_revision: workspace.revision, command, payload: { ...payload, request_id: requestId } })
      if (error) throw error
      const next = parseWorkspace(data, owner)
      if (request === sequence.current) {
        setWorkspace(next)
        setNotice(data.replayed ? '앞서 저장된 요청을 확인했습니다. 중복 처리하지 않았습니다. 추가 수정은 다시 열어 진행하세요.' : message)
        pendingRequest.current = null
      }
      return true
    } catch (failure) {
      if (request !== sequence.current) return false
      const code = (failure as { code?: string }).code
      setReloadRequired(true)
      if (code === '40001' || code === '22023') pendingRequest.current = null
      setError(code === '40001' ? '다른 화면에서 기록이 변경되었습니다. 입력은 유지됩니다. 최신 기록을 불러온 뒤 내용을 확인해 다시 저장하세요.' : '저장 결과를 확인하지 못했습니다. 입력은 유지됩니다. 최신 기록을 불러와 반영 여부를 확인한 뒤 다시 시도하세요.')
      return false
    } finally { writeLock.current = false; setBusy(false) }
  }
  /** Holds or resumes the active task's clock, or records a heartbeat. Quiet: no notice, no revision, never blocks other saves. */
  const presence = useCallback(async (id: string, present: boolean, since?: number) => {
    if (writeLock.current || !navigator.onLine) return false
    const request = sequence.current
    try {
      const { data, error } = await supabase!.rpc('mark_execution_presence', { task_id: id, present, since: since === undefined ? null : new Date(since).toISOString() })
      if (error) throw error
      const next = parseWorkspace(data, owner)
      if (request === sequence.current && !writeLock.current) setWorkspace(next)
      return true
    } catch { return false }
  }, [owner])
  return { workspace, busy, error, notice, reloadRequired, online, load, change, presence }
}
