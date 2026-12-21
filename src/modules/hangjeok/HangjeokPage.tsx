import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { currentSeoulDay, emptyWorkspace, type Workspace } from './model'
import { sampleWorkspace } from './samples'
import { loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot } from './storage'
import { HangjeokContext, type HangjeokStore } from './store'
import Dashboard, { Departure } from './Dashboard'
import ReturnSheet from './ReturnSheet'
import Onboarding from './Onboarding'
import BridgeView from './BridgeView'
import LogView from './LogView'
import VoyageView from './VoyageView'
import ChartView from './ChartView'
import RecordsView from './RecordsView'
import ReviewView from './ReviewView'
import SettingsView from './SettingsView'
import PhotosView from './PhotosView'
import { usePhotoLibrary } from './usePhotoLibrary'
import styles from './hangjeok.module.css'

export default function HangjeokPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Hangjeok preview />
  if (!user) return null
  return <Hangjeok owner={user.id} />
}

function Hangjeok({ owner, preview }: { owner?: string; preview?: boolean }) {
  const [today] = useState(currentSeoulDay)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (preview ? { workspace: sampleWorkspace(currentSeoulDay()), revision: null } : null))
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [returning, setReturning] = useState(false)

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
      // Never show a failed save as saved: the screen keeps the last stored state and says why.
      setNotice(`${error instanceof Error ? error.message : '저장하지 못했습니다.'} 연결을 확인하고 다시 시도해 주세요.`)
      return false
    } finally {
      setBusy(false)
    }
  }, [owner, snapshot])

  const report = useCallback((message: string) => setNotice(message), [])
  const photos = usePhotoLibrary({ owner, ws: snapshot?.workspace ?? null, today, save, report })
  const openReturn = useCallback(() => setReturning(true), [])
  const closeReturn = useCallback(() => setReturning(false), [])
  const store = useMemo<HangjeokStore | null>(() => (snapshot ? { ws: snapshot.workspace, today, busy, save, openReturn, photos } : null), [snapshot, today, busy, save, openReturn, photos])
  const onboarded = store?.ws.settings.onboarded ?? false

  return <div className={styles.app}>
    <HangjeokContext.Provider value={store}>
      <header className={styles.deck}>
        <div className={styles.inner}>
          <div className={styles.coverTop}>
            <div className={styles.brand}>
              <img src="/icons/hangjeok-mark.png" alt="" width="48" height="48" />
              <div>
                <h1>항적 <span className={styles.slogan}>오늘의 한 줄이 내일의 항적이 됩니다</span></h1>
                <p className={styles.about}>항적(航跡)은 배가 지나간 뒤 물 위에 남는 자국입니다. 매일 적는 작은 약속과 체중의 흐름이 쌓여 지나온 길을 비추는 거울이 됩니다.</p>
              </div>
            </div>
            {onboarded && <div className={styles.coverActions}>
              <button type="button" className={styles.returnButton} onClick={openReturn}>항로 복귀</button>
              <Link to="/hangjeok/settings">설정</Link>
            </div>}
          </div>
          {store && (onboarded ? <Dashboard /> : <Departure />)}
          {onboarded ? <nav className={styles.tabs} aria-label="항적 메뉴">
            <NavLink to="/hangjeok" end>선교</NavLink>
            <NavLink to="/hangjeok/log">오늘 일지</NavLink>
            <NavLink to="/hangjeok/voyage">항로</NavLink>
            <NavLink to="/hangjeok/chart">항적도</NavLink>
            <NavLink to="/hangjeok/photos">항해 사진</NavLink>
            <NavLink to="/hangjeok/records">측정 기록</NavLink>
            <NavLink to="/hangjeok/review">항해 회의</NavLink>
          </nav> : <div style={{ height: 28 }} />}
        </div>
      </header>
      <div className={styles.paper}>
        <div className={`${styles.inner} ${styles.page}`}>
          {preview && <p className={styles.notice}>로컬 체험 중 · 새로고침하면 기록이 처음 예시로 돌아갑니다{onboarded && <> · <button type="button" className={styles.inlineLink} onClick={() => { setSnapshot({ workspace: emptyWorkspace(), revision: null }); window.scrollTo(0, 0) }}>출항 전부터 체험하기</button></>}</p>}
          {busy && <p className={styles.notice} role="status">저장 중…</p>}
          {photos.progress && <p className={styles.notice} role="status">{photos.progress}</p>}
          {notice && <p className={styles.alert} role="alert">{notice}</p>}
          {!store && (loadError
            ? <section className={styles.section}><p role="alert">{loadError}</p><button type="button" className={styles.button} onClick={() => { setLoadError(''); setAttempt(attempt + 1) }}>다시 불러오기</button></section>
            : <p role="status">항해 일지를 펴는 중…</p>)}
          {store && (!onboarded ? <Onboarding /> : <Routes>
            <Route index element={<BridgeView />} />
            <Route path="log" element={<LogView />} />
            <Route path="voyage" element={<VoyageView />} />
            <Route path="chart" element={<ChartView />} />
            <Route path="photos" element={<PhotosView />} />
            <Route path="records" element={<RecordsView />} />
            <Route path="review" element={<ReviewView />} />
            <Route path="settings" element={<SettingsView />} />
            <Route path="*" element={<p className={styles.muted}>페이지를 찾을 수 없습니다 · <Link className={styles.textLink} to="/hangjeok">선교로 이동</Link></p>} />
          </Routes>)}
          {store && returning && <ReturnSheet onClose={closeReturn} />}
        </div>
      </div>
    </HangjeokContext.Provider>
  </div>
}
