import { useCallback, useEffect, useRef, useState } from 'react'
import { modules } from '../../shell/modules'
import { supabase } from '../../shared/lib/supabase'

/* Requests left from the app introduction pages, on top of the owner's access page: grant opens the app (and approves
   the account if it was still waiting), dismiss removes the request. */
type AccessRequest = { user_id: string; email: string; module_id: string; requested_at: string; approved: boolean }

function parseRequests(value: unknown): AccessRequest[] {
  if (!Array.isArray(value)) throw new Error('Invalid request response')
  return value.filter((item): item is AccessRequest => !!item && typeof item.user_id === 'string' && typeof item.email === 'string'
    && typeof item.module_id === 'string' && typeof item.requested_at === 'string' && typeof item.approved === 'boolean')
}

const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const moduleName = (id: string) => modules.find(module => module.id === id)?.title ?? id

export default function AccessRequests({ onChange }: { onChange: () => Promise<void> }) {
  const [requests, setRequests] = useState<AccessRequest[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const load = useCallback(async () => {
    if (!supabase) return
    const id = ++sequence.current
    const { data, error } = await supabase.rpc('admin_list_access_requests')
    if (id !== sequence.current) return
    try {
      if (error) throw error
      setRequests(parseRequests(data)); setState('ready')
    } catch { setRequests([]); setState('unavailable') }
  }, [])
  const invalidate = useCallback(() => { sequence.current++ }, [])
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => { if (!cancelled) void load() })
    return () => { cancelled = true; invalidate() }
  }, [load, invalidate])

  async function act(request: AccessRequest, grant: boolean) {
    if (busy || !supabase) return
    setBusy(true); setError('')
    try {
      if (grant) {
        if (!request.approved) {
          const approved = await supabase.rpc('admin_set_app_member', { target_user: request.user_id, approved: true })
          if (approved.error) throw approved.error
        }
        const granted = await supabase.rpc('admin_set_module_access', { target_user: request.user_id, target_module: request.module_id, allowed: true })
        if (granted.error) throw granted.error
      } else {
        const dismissed = await supabase.rpc('admin_dismiss_access_request', { target_user: request.user_id, target_module: request.module_id })
        if (dismissed.error) throw dismissed.error
      }
      await load(); await onChange()
    } catch { setError('신청을 처리하지 못했습니다. 연결과 운영자 권한을 확인한 뒤 다시 시도해 주세요.') }
    finally { setBusy(false) }
  }

  if (state === 'loading') return null
  if (state === 'unavailable') return <p className="requests-note">이용 신청 목록을 불러오지 못했습니다. <code>202612220002_app_access_requests.sql</code> 마이그레이션을 적용했는지 확인해 주세요.</p>
  return <section className="requests-panel" aria-labelledby="requests-title">
    <h2 id="requests-title">이용 신청 <span className="count">{requests.length}</span></h2>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {requests.length === 0 ? <p className="requests-empty">새 이용 신청이 없습니다.</p> : <ul>{requests.map(request => <li key={`${request.user_id}:${request.module_id}`}>
      <div><strong>{request.email || '이메일 없는 계정'}</strong><span>{moduleName(request.module_id)} · <time dateTime={request.requested_at}>{dateFormat.format(new Date(request.requested_at))}</time>{!request.approved && ' · 승인 대기 계정'}</span></div>
      <button type="button" className="auth-secondary grant" disabled={busy} onClick={() => void act(request, true)} aria-label={`${request.email} ${moduleName(request.module_id)} 허용`}>허용</button>
      <button type="button" className="auth-secondary" disabled={busy} onClick={() => void act(request, false)} aria-label={`${request.email} ${moduleName(request.module_id)} 거절`}>거절</button>
    </li>)}</ul>}
  </section>
}
