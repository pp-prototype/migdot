import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { currentSeoulDay, type Workspace } from './model'
import { sampleWorkspace } from './samples'
import { loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot } from './storage'
import { KeeperContext, type KeeperStore } from './store'
import HomeView from './HomeView'
import GoalForm from './GoalForm'
import GoalView from './GoalView'
import ReviewFlow from './ReviewFlow'
import WeeksView from './WeeksView'
import RetrosView from './RetrosView'
import RetroFlow from './RetroFlow'
import RetroDocs from './RetroDocs'
import styles from './goal-keeper.module.css'

export default function GoalKeeperPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Keeper preview />
  if (!user) return null
  return <Keeper owner={user.id} />
}

function Keeper({ owner, preview }: { owner?: string; preview?: boolean }) {
  const [today] = useState(currentSeoulDay)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (preview ? { workspace: sampleWorkspace(currentSeoulDay()), revision: null } : null))
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!owner) return
    let live = true
    loadWorkspace(owner).then(
      result => { if (live) setSnapshot(result) },
      (error: Error) => { if (live) setLoadError(error.message || '기록을 불러오지 못했습니다.') },
    )
    return () => { live = false }
  }, [owner, attempt])

  const save = useCallback(async (next: Workspace) => {
    if (!snapshot) return false
    if (!owner) {
      setSnapshot({ workspace: next, revision: null })
      return true
    }
    setBusy(true)
    setNotice('')
    try {
      setSnapshot(await saveWorkspace(owner, next, snapshot.revision))
      return true
    } catch (error) {
      if (error instanceof WorkspaceConflict) setSnapshot(error.snapshot)
      setNotice(error instanceof Error ? error.message : '저장하지 못했습니다.')
      return false
    } finally {
      setBusy(false)
    }
  }, [owner, snapshot])

  const store = useMemo<KeeperStore | null>(() => (snapshot ? { ws: snapshot.workspace, today, busy, save } : null), [snapshot, today, busy, save])

  return <div className={styles.app}>
    <header className={styles.header}>
      <div>
        <h1>골. 키퍼</h1>
        <p className={styles.lede}>Objective 세 개, 점심마다 하나씩 점검합니다.</p>
      </div>
      <nav className={styles.tabs} aria-label="골. 키퍼 메뉴">
        <NavLink to="/goal-keeper" end>오늘</NavLink>
        <NavLink to="/goal-keeper/weeks">주간 기록</NavLink>
        <NavLink to="/goal-keeper/retros">회고</NavLink>
      </nav>
    </header>
    {preview && <p className={styles.notice}>로컬 체험 중 · 새로고침하면 기록이 처음 예시로 돌아갑니다</p>}
    {busy && <p className={styles.notice} role="status">저장 중…</p>}
    {notice && <p className={styles.alert} role="alert">{notice}</p>}
    {!store && (loadError
      ? <section className={styles.section}><p role="alert">{loadError}</p><button type="button" onClick={() => { setLoadError(''); setAttempt(attempt + 1) }}>다시 불러오기</button></section>
      : <p role="status">기록을 불러오는 중…</p>)}
    {store && <KeeperContext.Provider value={store}>
      <Routes>
        <Route index element={<HomeView />} />
        <Route path="weeks" element={<WeeksView />} />
        <Route path="goals/new" element={<GoalForm />} />
        <Route path="goals/:goalId" element={<GoalView />} />
        <Route path="review/:goalId" element={<ReviewFlow />} />
        <Route path="retros" element={<RetrosView />} />
        <Route path="retro/:goalId" element={<RetroFlow />} />
        <Route path="goals/:goalId/retros" element={<RetroDocs />} />
        <Route path="goals/:goalId/retros/:no" element={<RetroDocs />} />
        <Route path="*" element={<p className={styles.muted}>페이지를 찾을 수 없습니다 · <Link to="/goal-keeper">오늘로 이동</Link></p>} />
      </Routes>
    </KeeperContext.Provider>}
  </div>
}
