import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import type { LensWorkspace, Project } from '../../../supabase/functions/_shared/lens.ts'
import { useAuth } from '../../shared/auth/context'
import { preparePhoto } from '../../shared/lib/prepare-photo'
import { Dashboard, type Photos, type Save } from './Dashboard'
import { Supplement } from './Supplement'
import { Intake } from './Intake'
import { Editor } from './Editor'
import { Explore } from './Explore'
import { Gallery } from './Gallery'
import { Growth } from './Growth'
import { Profile } from './Profile'
import { Library } from './Library'
import s from './lens.module.css'
import { sampleWorkspace } from './samples'
import { loadWorkspace, removePhotoFiles, saveWorkspace, signPhotos, signedFor, uploadPhoto, WorkspaceConflict, type Snapshot } from './storage'

/** Paths that are already something a browser can show: the preview's own pictures. */
const local = (path: string) => path.startsWith('data:') || path.startsWith('blob:')

const photoPaths = (p: Project) => [...p.captures.map(c => c.path), ...(p.photo ? [p.photo] : [])]

const workspacePhotos = (w: LensWorkspace) => [
  ...w.projects.flatMap(photoPaths), ...(w.profile?.photo ? [w.profile.photo] : []),
]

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

  const stored = useMemo(() => [...new Set(snapshot ? workspacePhotos(snapshot.workspace).filter(path => !local(path)) : [])], [snapshot])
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
      const retained = new Set(latest.current ? workspacePhotos(latest.current.workspace) : [])
      const unused = paths.filter(path => !retained.has(path))
      for (const path of unused) if (path.startsWith('blob:')) URL.revokeObjectURL(path)
      const files = unused.filter(path => !local(path))
      if (owner && files.length) removePhotoFiles(files).catch(() => undefined)
    },
  }), [owner, signed])

  async function deleteProject(target: Project) {
    let removed = false
    const saved = await save(current => {
      // A queued save or conflict may have changed the project since confirmation.
      if (!current.projects.includes(target)) return current
      removed = true
      const projects = current.projects.filter(p => p.id !== target.id)
      const activeProject = current.activeProject === target.id
        ? projects.find(p => p.status !== 'closed')?.id ?? null
        : current.activeProject
      return { ...current, projects, activeProject }
    })
    if (!saved) return
    if (!removed) {
      setNotice('프로젝트가 변경되었습니다. 내용을 확인한 뒤 다시 삭제해 주세요.')
      return
    }
    const retained = new Set(workspacePhotos(saved))
    const unused = [...new Set(photoPaths(target))].filter(path => !retained.has(path))
    for (const path of unused) if (path.startsWith('blob:')) URL.revokeObjectURL(path)
    if (owner) {
      try {
        await removePhotoFiles(unused.filter(path => !local(path)))
      } catch {
        setNotice('프로젝트를 삭제했지만 저장소의 사진 파일을 정리하지 못했습니다.')
      }
    }
  }

  if (failed) return <div className={s.lens}><div className={s.wrap}><p className={s.notice}>보드를 불러오지 못했습니다. 새로고침해 주세요.</p></div></div>
  if (!snapshot) return <div className={s.lens} />
  const { workspace } = snapshot
  const first = workspace.projects.find(p => p.id === workspace.activeProject && p.status !== 'closed') ?? workspace.projects.find(p => p.status !== 'closed')
  return <div className={s.lens}>
    <div className={s.wrap}>
      {notice && <p className={s.notice} role="alert">{notice}</p>}
      <Routes>
        <Route index element={first ? <Navigate to={`p/${first.id}`} replace /> : <Navigate to="library" replace />} />
        <Route path="library" element={<><Profile workspace={workspace} photos={photos} save={save} /><Library workspace={workspace} onDelete={deleteProject} /></>} />
        <Route path="explore" element={<Explore workspace={workspace} save={save} preview={!owner} />} />
        <Route path="gallery/:pid?/:aid?" element={<Gallery workspace={workspace} photos={photos} save={save} today={today} />} />
        <Route path="p/:id/growth" element={<ProjectBoard workspace={workspace} today={today} save={save} photos={photos} growth />} />
        <Route path="new" element={<Intake save={save} photos={photos} today={today} />} />
        <Route path="p/:id/supplement" element={<ProjectEditor workspace={workspace} save={save} supplement />} />
        <Route path="p/:id/edit" element={<ProjectEditor workspace={workspace} save={save} />} />
        <Route path="p/:id" element={<ProjectBoard workspace={workspace} today={today} save={save} photos={photos} />} />
        <Route path="*" element={<Navigate to="/lens" replace />} />
      </Routes>
    </div>
  </div>
}

function ProjectEditor({ workspace, save, supplement }: { workspace: LensWorkspace; save: Save; supplement?: boolean }) {
  const { id } = useParams()
  const project = workspace.projects.find(p => p.id === id)
  if (!project) return <Navigate to="/lens" replace />
  if (supplement) return <Supplement key={project.id} project={project} save={save} />
  return <Editor project={project} save={save} />
}

function ProjectBoard({ workspace, today, save, photos, growth }: { workspace: LensWorkspace; today: string; save: Save; photos: Photos; growth?: boolean }) {
  const { id } = useParams()
  const project = workspace.projects.find(p => p.id === id)
  if (!project) return <Navigate to="/lens" replace />
  if (growth) return <Growth key={project.id} project={project} today={today} save={save} />
  return <Dashboard key={project.id} workspace={workspace} project={project} today={today} save={save} photos={photos} />
}
