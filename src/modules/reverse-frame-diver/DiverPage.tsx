import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { Icon } from '../../shared/Icon'
import { currentSeoulDay, emptyWorkspace, type Workspace } from './model'
import { sampleWorkspace } from './samples'
import { loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot } from './storage'
import { DiverContext, type DiverStore } from './store'
import { usePhotos } from './usePhotos'
import { base } from './paths'
import TargetsView from './TargetsView'
import DiveView from './DiveView'
import PaperView from './PaperView'
import SearchView from './SearchView'
import styles from './diver.module.css'

export default function DiverPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Diver preview />
  if (!user) return null
  return <Diver owner={user.id} />
}

function Diver({ owner, preview }: { owner?: string; preview?: boolean }) {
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
      (error: Error) => { if (live) setLoadError(error.message || '연구 기록을 불러오지 못했습니다.') },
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
      // A failed save never looks saved: the screen keeps the last stored state and says why.
      setNotice(`${error instanceof Error ? error.message : '저장하지 못했습니다.'} 연결을 확인하고 다시 시도해 주세요.`)
      return false
    } finally {
      setBusy(false)
    }
  }, [owner, snapshot])

  const report = useCallback((message: string) => setNotice(message), [])
  const photos = usePhotos(owner, snapshot?.workspace ?? null, report)
  const { pathname } = useLocation()
  // A target's question card and paper live under 탐사 대상, so that tab stays selected there.
  const inTargets = pathname === base || pathname.startsWith(`${base}/t/`)
  const store = useMemo<DiverStore | null>(() => (snapshot ? { ws: snapshot.workspace, today, busy, save, photos, report } : null), [snapshot, today, busy, save, photos, report])

  return <div className={styles.app}>
    <DiverContext.Provider value={store}>
      <header className={styles.deck}>
        <div className={styles.inner}>
          <div className={styles.brand}>
            <span className={styles.mark}><Icon name="dive" style={{ width: 26, height: 26 }} /></span>
            <div>
              <h1>리버스프레임 다이버</h1>
              <p className={styles.slogan}>제품을 한 프레임씩 내려가며, 보이지 않던 것을 질문으로 건져 올립니다.</p>
            </div>
          </div>
          <nav className={styles.tabs} aria-label="리버스프레임 다이버 메뉴">
            <Link to={base} aria-current={inTargets ? 'page' : undefined}>탐사 대상</Link>
            <NavLink to={`${base}/search`}>찾기</NavLink>
          </nav>
        </div>
      </header>
      <div className={styles.floor}>
        <div className={`${styles.inner} ${styles.page}`}>
          {preview && <p className={styles.notice}>로컬 체험 중 · 새로고침하면 처음 예시로 돌아갑니다 · <button type="button" className={styles.inlineLink} onClick={() => setSnapshot({ workspace: emptyWorkspace(), revision: null })}>빈 상태로 시작하기</button></p>}
          {busy && <p className={styles.notice} role="status">저장 중…</p>}
          {notice && <p className={styles.alert} role="alert">{notice} <button type="button" className={styles.inlineLink} onClick={() => setNotice('')}>닫기</button></p>}
          {!store && (loadError
            ? <section className={styles.panel}><p role="alert">{loadError}</p><button type="button" className={styles.button} onClick={() => { setLoadError(''); setAttempt(attempt + 1) }}>다시 불러오기</button></section>
            : <p role="status">연구 기록을 불러오는 중…</p>)}
          {store && <Routes>
            <Route index element={<TargetsView />} />
            <Route path="t/:id" element={<DiveView />} />
            <Route path="t/:id/paper" element={<PaperView />} />
            <Route path="search" element={<SearchView />} />
            <Route path="*" element={<p className={styles.muted}>페이지를 찾을 수 없습니다 · <Link to={base}>탐사 대상으로</Link></p>} />
          </Routes>}
        </div>
      </div>
    </DiverContext.Provider>
  </div>
}
