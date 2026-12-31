import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import type { LensWorkspace } from '../../../supabase/functions/_shared/lens.ts'
import { useAuth } from '../../shared/auth/context'
import { preparePhoto } from '../../shared/lib/prepare-photo'
import { Dashboard, type Photos, type Save } from './Dashboard'
import { Intake } from './Intake'
import { Editor } from './Editor'
import { Library } from './Library'
import s from './lens.module.css'
import { sampleWorkspace } from './samples'
import { loadWorkspace, removePhotoFiles, saveWorkspace, signPhotos, signedFor, uploadPhoto, WorkspaceConflict, type Snapshot } from './storage'

/** Paths that are already something a browser can show: the preview's own pictures. */
const local = (path: string) => path.startsWith('data:') || path.startsWith('blob:')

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
  /** Saves run one after another, each on top of the last saved board, so a quick second tap is never dropped. */
  const queue = useRef<Promise<unknown>>(Promise.resolve())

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

  const save: Save = useCallback(make => {
    const run = async (): Promise<LensWorkspace | null> => {
      const current = latest.current
      if (!current) return null
      const workspace = make(current.workspace)
      if (workspace === current.workspace) return workspace
      setNotice('')
      if (!owner) {
        const next = { ...current, workspace }
        latest.current = next
        setSnapshot(next)
        return workspace
      }
      try {
        const next = await saveWorkspace(owner, workspace, current.revision)
        latest.current = next
        setSnapshot(next)
        return next.workspace
      } catch (error) {
        if (error instanceof WorkspaceConflict) {
          latest.current = error.snapshot
          setSnapshot(error.snapshot)
          setNotice('다른 기기에서 바뀐 보드를 불러왔습니다. 방금 누른 것을 다시 눌러 주세요.')
        } else setNotice('저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.')
        return null
      }
    }
    const result = queue.current.then(run, run)
    queue.current = result.catch(() => null)
    return result
  }, [owner])

  const stored = useMemo(() => [...new Set(snapshot?.workspace.projects.flatMap(p => [...p.captures.map(c => c.path), ...(p.photo ? [p.photo] : [])]).filter(path => !local(path)) ?? [])], [snapshot])
  const [signed, setSigned] = useState<Record<string, string>>({})
  const [round, setRound] = useState(0)
  /** Paths asked for in this round: a file that is gone is asked for once, not again on every render. */
  const tried = useRef(new Set<string>())
  useEffect(() => {
    const missing = stored.filter(path => !signed[path] && !tried.current.has(path))
    if (!owner || !missing.length) return
    missing.forEach(path => tried.current.add(path))
    signPhotos(missing).then(urls => { if (Object.keys(urls).length) setSigned(current => ({ ...current, ...urls })) }, () => undefined)
  }, [owner, stored, signed])
  // Sign again well before the URLs run out.
  useEffect(() => {
    if (!owner) return
    const timer = window.setTimeout(() => { tried.current.clear(); setSigned({}); setRound(n => n + 1) }, (signedFor - 600) * 1000)
    return () => window.clearTimeout(timer)
  }, [owner, round])

  const photos: Photos = useMemo(() => ({
    url: path => (local(path) ? path : signed[path]),
    upload: async file => {
      const prepared = await preparePhoto(file, { jpegFallback: true, longEdge: 1280, maxBytes: 300 * 1024 })
      return owner ? uploadPhoto(owner, prepared.blob, prepared.type) : URL.createObjectURL(prepared.blob)
    },
    remove: paths => {
      const files = paths.filter(path => !local(path))
      if (owner && files.length) removePhotoFiles(files).catch(() => undefined)
    },
  }), [owner, signed])

  if (failed) return <div className={s.lens}><div className={s.wrap}><p className={s.notice}>보드를 불러오지 못했습니다. 새로고침해 주세요.</p></div></div>
  if (!snapshot) return <div className={s.lens} />
  const { workspace } = snapshot
  const first = workspace.projects.find(p => p.id === workspace.activeProject && p.status !== 'closed') ?? workspace.projects.find(p => p.status !== 'closed')
  return <div className={s.lens}>
    <div className={s.wrap}>
      {notice && <p className={s.notice} role="alert">{notice}</p>}
      <Routes>
        <Route index element={first ? <Navigate to={`p/${first.id}`} replace /> : <Navigate to="library" replace />} />
        <Route path="library" element={<Library workspace={workspace} />} />
        <Route path="new" element={<Intake save={save} photos={photos} today={today} />} />
        <Route path="p/:id/edit" element={<ProjectEditor workspace={workspace} save={save} />} />
        <Route path="p/:id" element={<ProjectBoard workspace={workspace} today={today} save={save} photos={photos} />} />
        <Route path="*" element={<Navigate to="/lens" replace />} />
      </Routes>
    </div>
  </div>
}

function ProjectEditor({ workspace, save }: { workspace: LensWorkspace; save: Save }) {
  const { id } = useParams()
  const project = workspace.projects.find(p => p.id === id)
  if (!project) return <Navigate to="/lens" replace />
  return <Editor project={project} save={save} />
}

function ProjectBoard({ workspace, today, save, photos }: { workspace: LensWorkspace; today: string; save: Save; photos: Photos }) {
  const { id } = useParams()
  const project = workspace.projects.find(p => p.id === id)
  if (!project) return <Navigate to="/lens" replace />
  return <Dashboard key={project.id} workspace={workspace} project={project} today={today} save={save} photos={photos} />
}
