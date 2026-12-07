import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { cloudBackend, type GalpiBackend, type SpaceSummary } from './backend'
import { GalpiContext, useSpaceData, type GalpiStore } from './store'
import { sampleBackend } from './samples'
import { loadKakao, type KakaoMaps } from './kakao'
import CoursesView from './CoursesView'
import CourseView from './CourseView'
import HomeView from './HomeView'
import SettingsView, { CreateSpaceForm } from './SettingsView'
import SharesView from './SharesView'
import type { Share } from './shares'
import styles from './galpi.module.css'

export default function GalpiPage() {
  const { user, status } = useAuth()
  const backend = useMemo<GalpiBackend | null>(() => {
    if (status === 'preview') return sampleBackend()
    return user ? cloudBackend(user.id) : null
  }, [status, user])
  if (!backend) return null
  return <Galpi key={backend.userId} backend={backend} />
}

const spaceKey = (userId: string) => `galpi:space:${userId}`

function Galpi({ backend }: { backend: GalpiBackend }) {
  const [spaces, setSpaces] = useState<SpaceSummary[] | null>(null)
  const [listError, setListError] = useState('')
  const [spaceId, setSpaceId] = useState<string | null>(() => localStorage.getItem(spaceKey(backend.userId)))
  const [maps, setMaps] = useState<KakaoMaps | null | undefined>(undefined)
  const [shares, setShares] = useState<Share[]>([])
  // Share requests are not tied to a space; a missing table (migration not run yet) just means none.
  const reloadShares = useCallback(async () => {
    setShares(await backend.listShares().catch(() => []))
  }, [backend])
  useEffect(() => {
    let live = true
    backend.listShares().then(list => { if (live) setShares(list) }, () => {})
    const stop = backend.subscribeShares(() => { void reloadShares() })
    return () => { live = false; stop() }
  }, [backend, reloadShares])
  const waiting = shares.filter(share => share.toUser === backend.userId && share.status === 'pending').length

  const reloadSpaces = useCallback(async () => {
    try {
      setSpaces(await backend.listSpaces())
      setListError('')
    } catch (error) {
      setListError(error instanceof Error ? error.message : '갈피 목록을 불러오지 못했어요')
    }
  }, [backend])

  useEffect(() => {
    let live = true
    backend.listSpaces().then(
      list => { if (live) setSpaces(list) },
      (error: Error) => { if (live) setListError(error.message) },
    )
    loadKakao().then(result => { if (live) setMaps(result) })
    return () => { live = false }
  }, [backend])

  const current = spaces?.find(space => space.id === spaceId) ?? spaces?.[0] ?? null
  const chooseSpace = useCallback((id: string) => {
    localStorage.setItem(spaceKey(backend.userId), id)
    setSpaceId(id)
  }, [backend.userId])

  const space = useSpaceData(backend, current?.id ?? null)
  const store = useMemo<GalpiStore | null>(() => (current && space.data
    ? { backend, maps, spaces: spaces ?? [], current, data: space.data, reload: space.reload, reloadSpaces, chooseSpace, shares, reloadShares }
    : null), [backend, maps, spaces, current, space.data, space.reload, reloadSpaces, chooseSpace, shares, reloadShares])

  return <div className={styles.app}>
    <header className={styles.header}>
      <div className={styles.brand}>
        <span className={styles.ribbon} aria-hidden="true" />
        <div>
          <h1>갈피</h1>
          <p className={styles.lede}>갈까? 싶으면 갈피에 꽂아 두세요</p>
        </div>
      </div>
      {current && <nav className={styles.tabs} aria-label="갈피 메뉴">
        <NavLink to="/galpi" end>지도</NavLink>
        <NavLink to="/galpi/courses">코스</NavLink>
        <NavLink to="/galpi/shares" aria-label={waiting ? `공유, 받은 요청 ${waiting}개` : '공유'}>공유{waiting > 0 && <span className={styles.badge}>{waiting}</span>}</NavLink>
        <NavLink to="/galpi/settings">{current.name} 설정</NavLink>
      </nav>}
    </header>
    {backend.mode === 'preview' && <p className={styles.notice}>로컬 체험 중 · 예시 데이터이며 새로고침하면 처음으로 돌아갑니다</p>}
    {listError && <p className={styles.alert} role="alert">{listError} <button className={styles.linkButton} onClick={() => void reloadSpaces()}>다시 시도</button></p>}
    {!spaces && !listError && <p className={styles.notice} role="status">갈피를 불러오는 중…</p>}
    {spaces && !current && <section className={styles.onboarding} aria-labelledby="galpi-first">
      <h2 id="galpi-first">첫 갈피를 만들어 주세요</h2>
      <p className={styles.muted}>함께 갈 곳을 모아 둘 공간이에요. 만든 뒤 설정에서 같이 쓸 사람을 초대할 수 있어요.</p>
      <CreateSpaceForm backend={backend} onCreated={async id => { chooseSpace(id); await reloadSpaces() }} />
    </section>}
    {current && space.error && <p className={styles.alert} role="alert">{space.error} <button className={styles.linkButton} onClick={() => void space.reload()}>다시 시도</button></p>}
    {current && !space.data && !space.error && <p className={styles.notice} role="status">{current.name}을 펼치는 중…</p>}
    {store && <GalpiContext.Provider value={store}>
      <Routes>
        <Route index element={<HomeView />} />
        <Route path="courses" element={<CoursesView />} />
        <Route path="courses/:courseId" element={<CourseView />} />
        <Route path="shares" element={<SharesView />} />
        <Route path="settings" element={<SettingsView />} />
      </Routes>
    </GalpiContext.Provider>}
  </div>
}
