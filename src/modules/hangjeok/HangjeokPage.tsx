import SelfPT from './SelfPT'
import BodyProgress from './BodyProgress'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { Icon } from '../../shared/Icon'
import { drillDay, type Workspace } from './model'
import { sampleStages, sampleWorkspace, type SampleStage } from './samples'
import { loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot } from './storage'
import { HangjeokContext, type HangjeokStore } from './store'
import { usePhotoLibrary } from './usePhotoLibrary'
import Enlist from './Enlist'
import TodayBoard from './TodayBoard'
import Records from './Records'
import Setup from './Setup'
import { GoalCard } from './Goal'
import s from './board.module.css'

export default function HangjeokPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Gym preview />
  if (!user) return null
  return <Gym owner={user.id} />
}

function Gym({ owner, preview }: { owner?: string; preview?: boolean }) {
  const [today, setToday] = useState(() => drillDay(Date.now()))
  const [stage, setStage] = useState<SampleStage>('train')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (preview ? { workspace: sampleWorkspace(today), revision: null } : null))
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!owner) return
    let live = true
    loadWorkspace(owner).then(
      result => { if (live) setSnapshot(result) },
      (error: Error) => { if (live) setLoadError(error.message || '기록을 불러오지 못했다.') },
    )
    return () => { live = false }
  }, [owner, attempt])

  // A page left open overnight moves on to the new day.
  useEffect(() => {
    const turn = () => setToday(drillDay(Date.now()))
    const timer = window.setInterval(turn, 60_000)
    window.addEventListener('focus', turn)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', turn) }
  }, [])

  const write = useCallback(async (next: Workspace) => {
    if (!snapshot) return false
    if (!owner) { setSnapshot({ workspace: next, revision: null }); return true }
    setBusy(true)
    try {
      setSnapshot(await saveWorkspace(owner, next, snapshot.revision))
      return true
    } catch (error) {
      if (error instanceof WorkspaceConflict) { setSnapshot(error.snapshot); setNotice('다른 기기에서 바뀐 기록을 불러왔다. 확인하고 다시 적어라.') }
      else setNotice('저장하지 못했다. 연결을 확인하고 다시 적어라.')
      return false
    } finally { setBusy(false) }
  }, [owner, snapshot])

  const save = useCallback(async (make: (ws: Workspace) => Workspace) => {
    if (!snapshot || busy) return false
    setNotice('')
    let next: Workspace
    try { next = make(snapshot.workspace) } catch (error) { setNotice(error instanceof Error ? error.message : '적지 못했다.'); return false }
    return write(next)
  }, [busy, snapshot, write])

  const report = useCallback((message: string) => setNotice(message), [])
  const photos = usePhotoLibrary({ owner, ws: snapshot?.workspace ?? null, today, save: write, report })
  const store = useMemo<HangjeokStore | null>(() => (snapshot ? { ws: snapshot.workspace, today, busy, save, report, photos } : null), [snapshot, today, busy, save, report, photos])
  const enlisted = !!store?.ws.training

  return <div className={s.gym}>
    <HangjeokContext.Provider value={store}>
      <header className={s.top}>
        <h1><img src="/icons/hangjeok-128.png" alt="" />1일 1극기</h1>
        {enlisted && <nav aria-label="1일 1극기 메뉴"><NavLink to="/hangjeok" end>오늘</NavLink><NavLink to="/hangjeok/pt">셀프 PT</NavLink><NavLink to="/hangjeok/records">기록</NavLink><NavLink to="/hangjeok/setup">준비</NavLink></nav>}
      </header>
      {(notice || photos.progress) && <p className={s.notice} role={notice ? 'alert' : 'status'}>{notice || photos.progress}</p>}
      {!store ? <section className={s.board}>{loadError
        ? <><p role="alert">{loadError}</p><button type="button" className={s.main} onClick={() => { setLoadError(''); setAttempt(attempt + 1) }}>다시 불러오기</button></>
        : <p className={s.say} role="status">보드를 가져온다.</p>}</section>
        : !enlisted ? <Enlist key={stage} />
          : <Routes>
            <Route index element={<><GoalCard key={stage} /><TodayBoard key={`${stage}${today}`} /></>} />
            <Route path="pt" element={<SelfPT />} />
            <Route path="pt/body" element={<BodyProgress key={stage} />} />
            <Route path="records" element={<Records />} />
            <Route path="setup" element={<Setup />} />
            <Route path="*" element={<section className={s.board}><h2 className={s.say}>없는 페이지다.</h2><Link to="/hangjeok">오늘 보드로 이동</Link></section>} />
          </Routes>}
      <footer className={s.foot}>
        {preview && <div className={s.trial}><span>예시로 체험 중. 새로고침하면 처음으로 돌아갑니다.</span>
          <span className={s.stages} role="group" aria-label="체험할 시점">{sampleStages.map(item => <button key={item.id} type="button" aria-pressed={stage === item.id}
            onClick={() => { setStage(item.id); setSnapshot({ workspace: sampleWorkspace(today, item.id), revision: null }); setNotice(''); window.scrollTo(0, 0) }}>{item.label}</button>)}</span></div>}
        <Link to="/apps/hangjeok/guide">사용 안내<Icon name="arrow" /></Link>
      </footer>
    </HangjeokContext.Provider>
  </div>
}
