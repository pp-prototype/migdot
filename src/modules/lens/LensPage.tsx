import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import type { LensWorkspace } from '../../../supabase/functions/_shared/lens.ts'
import { useAuth } from '../../shared/auth/context'
import { Board, type Save } from './Board'
import s from './lens.module.css'
import { sampleWorkspace } from './samples'
import { loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot } from './storage'

export default function LensPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Lens />
  return user && <Lens key={user.id} owner={user.id} />
}

/** No owner: the local preview, kept in memory only. */
function Lens({ owner }: { owner?: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (owner ? null : { workspace: sampleWorkspace(new Date()), revision: null }))
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const [today, setToday] = useState(() => seoulDay())
  const latest = useRef(snapshot)
  useEffect(() => { latest.current = snapshot }, [snapshot])
  const busy = useRef(false)

  useEffect(() => {
    if (!owner) return
    let live = true
    loadWorkspace(owner).then(result => { if (live) setSnapshot(result) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [owner])

  useEffect(() => {
    const turn = () => setToday(seoulDay())
    const timer = window.setInterval(turn, 60_000)
    window.addEventListener('focus', turn)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', turn) }
  }, [])

  const save: Save = useCallback(async make => {
    const current = latest.current
    if (!current || busy.current) return false
    const workspace = make(current.workspace)
    setNotice('')
    if (!owner) {
      const next = { ...current, workspace }
      latest.current = next
      setSnapshot(next)
      return true
    }
    busy.current = true
    try {
      const next = await saveWorkspace(owner, workspace, current.revision)
      latest.current = next
      setSnapshot(next)
      return true
    } catch (error) {
      if (error instanceof WorkspaceConflict) {
        latest.current = error.snapshot
        setSnapshot(error.snapshot)
        setNotice('다른 기기에서 바뀐 보드를 불러왔습니다. 방금 누른 것을 다시 눌러 주세요.')
      } else setNotice('저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.')
      return false
    } finally { busy.current = false }
  }, [owner])

  if (failed) return <div className={s.lens}><div className={s.wrap}><p className={s.notice}>보드를 불러오지 못했습니다. 새로고침해 주세요.</p></div></div>
  if (!snapshot) return <div className={s.lens} />
  const { workspace } = snapshot
  const first = workspace.projects.find(p => p.id === workspace.activeProject && p.status !== 'closed') ?? workspace.projects.find(p => p.status !== 'closed')
  return <div className={s.lens}>
    <div className={s.wrap}>
      {notice && <p className={s.notice} role="alert">{notice}</p>}
      <Routes>
        <Route index element={first ? <Navigate to={`p/${first.id}`} replace /> : <p className={s.empty}>아직 프로젝트가 없습니다.</p>} />
        <Route path="p/:id" element={<ProjectBoard workspace={workspace} today={today} save={save} />} />
        <Route path="*" element={<Navigate to="/lens" replace />} />
      </Routes>
    </div>
  </div>
}

function ProjectBoard({ workspace, today, save }: { workspace: LensWorkspace; today: string; save: Save }) {
  const { id } = useParams()
  const project = workspace.projects.find(p => p.id === id)
  if (!project) return <Navigate to="/lens" replace />
  return <Board workspace={workspace} project={project} today={today} save={save} />
}
