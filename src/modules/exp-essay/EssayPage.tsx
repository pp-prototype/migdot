import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { EssayConflict, loadEssayWorkspace, saveEssayWorkspace, type EssayHub, type Snapshot } from './workspace'
import { postitSource } from './postits'
import styles from './essay.module.css'

type FrameWindow = Window & { connectEssayHub?: (hub: EssayHub) => boolean }

export default function EssayPage() {
  const { user, status } = useAuth()
  const preview = status === 'preview'
  return <EssayFrame key={user?.id ?? 'preview'} owner={user?.id} preview={preview} />
}

function EssayFrame({ owner, preview }: { owner?: string; preview: boolean }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const revision = useRef<string | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const active = useRef(false)

  useEffect(() => {
    active.current = true
    let canceled = false
    if (owner) void loadEssayWorkspace(owner).then(result => {
      if (canceled) return
      revision.current = result.revision
      setSnapshot(result)
    }).catch(() => { if (!canceled) setLoadError(true) })
    return () => { canceled = true; active.current = false }
  }, [owner, attempt])

  function connect() {
    const app = frame.current?.contentWindow as FrameWindow | null | undefined
    if (!app?.connectEssayHub?.({
      workspace: snapshot?.workspace ?? null,
      save: owner ? async workspace => {
        if (!active.current || frame.current?.contentWindow !== app) return 'unavailable'
        try {
          revision.current = await saveEssayWorkspace(owner, workspace, revision.current)
          return 'saved'
        } catch (error) {
          return error instanceof EssayConflict ? 'conflict' : 'unavailable'
        }
      } : undefined,
      postits: owner ? postitSource(owner) : undefined,
    })) setLoadError(true)
  }

  if (loadError) return <section className="access-panel">
    <h1>exp=essay</h1><p role="alert">연구 작업실을 불러오지 못했습니다.</p>
    <button onClick={() => { setLoadError(false); setSnapshot(null); setAttempt(value => value + 1) }}>다시 불러오기</button>
    <Link to="/">MIG DOT 홈</Link>
  </section>

  if (!preview && !snapshot) return <p role="status">계정의 연구 기록을 불러오는 중…</p>

  return <iframe ref={frame} title="exp=essay 연구 작업실" className={styles.frame}
    src="/_exp-essay/index.html" onLoad={connect} />
}
