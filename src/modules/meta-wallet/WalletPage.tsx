import '@fontsource/nanum-gothic-coding/400.css'
import '@fontsource/nanum-gothic-coding/700.css'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import type { Program } from '../../../supabase/functions/_shared/money.ts'
import Desk, { type Save } from './Desk'
import { seoulToday } from './format'
import Opening from './Opening'
import Records from './Records'
import { useSoundOn, warmSounds } from './sound'
import { sampleProgram, sampleStages, type SampleStage } from './samples'
import Setup from './Setup'
import { loadWallet, saveWallet, WalletConflict, type Snapshot } from './storage'
import s from './terminal.module.css'

export default function WalletPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Counter />
  return user && <Counter key={user.id} owner={user.id} />
}

const sample = (today: string, stage: SampleStage): Snapshot => ({ program: sampleProgram(today, stage), stored: {}, revision: null })

/** No owner: the local preview, kept in memory only. */
function Counter({ owner }: { owner?: string }) {
  const [today, setToday] = useState(seoulToday)
  const [stage, setStage] = useState<SampleStage>('rest')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (owner ? null : sample(today, 'rest')))
  const [soundOn, toggleSound] = useSoundOn()
  useEffect(warmSounds, [])
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  /** Opened just now: the first report follows without another tap. */
  const [opened, setOpened] = useState(false)
  /** Counts records taken from another device: what was typed against the old ones starts over. */
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!owner) return
    let live = true
    loadWallet(owner).then(result => { if (live) setSnapshot(result) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [owner, attempt])

  useEffect(() => {
    const turn = () => setToday(seoulToday())
    const timer = window.setInterval(turn, 60_000)
    window.addEventListener('focus', turn)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', turn) }
  }, [])

  const write = useCallback(async (program: Program) => {
    if (!snapshot) return null
    setNotice('')
    if (!owner) { setSnapshot({ ...snapshot, program }); return program }
    setBusy(true)
    try {
      const next = await saveWallet(owner, program, snapshot)
      setSnapshot(next)
      return next.program
    } catch (error) {
      if (error instanceof WalletConflict) {
        setSnapshot(error.snapshot)
        setRound(n => n + 1)
        setNotice('다른 기기에서 바뀐 기록을 불러왔습니다. 확인하고 다시 하세요.')
      } else setNotice('저장하지 못했습니다. 연결을 확인하고 다시 하세요.')
      return null
    } finally { setBusy(false) }
  }, [owner, snapshot])
  const save: Save = useCallback(async make => (snapshot?.program && !busy ? write(make(snapshot.program)) : null), [snapshot, busy, write])

  const p = snapshot?.program ?? null
  const started = !!p?.reports.length
  return <div className={s.counter}>
    <header className={s.top}>
      <h1>메타 월렛</h1>
      {started && <nav aria-label="메타 월렛 메뉴"><NavLink to="/meta-wallet" end>단말기</NavLink><NavLink to="/meta-wallet/records">기록</NavLink><NavLink to="/meta-wallet/setup">설정</NavLink></nav>}
      <button type="button" className={s.sound} aria-label="효과음" aria-pressed={soundOn} onClick={toggleSound}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
          {soundOn ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
        </svg>
      </button>
    </header>
    {notice && <p className={s.notice} role="alert">{notice}</p>}
    {!snapshot ? <div className={s.loading}>{failed
      ? <><p role="alert">기록을 불러오지 못했습니다.</p><button type="button" onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>다시 불러오기</button></>
      : <p role="status">단말기를 켜는 중입니다.</p>}</div>
      : !p ? <Opening key={`${stage}${round}`} today={today} busy={busy} create={async program => { const made = await write(program); if (made) setOpened(true); return made }} />
        : <Routes>
          <Route index element={<Desk key={`${stage}${round}`} p={p} today={today} busy={busy} save={save} begin={opened || !started} />} />
          <Route path="records" element={<Records p={p} today={today} busy={busy} save={save} />} />
          <Route path="setup" element={<Setup key={round} p={p} busy={busy} save={save} />} />
          <Route path="*" element={<div className={s.loading}><p>없는 화면입니다.</p><Link to="/meta-wallet">단말기로 이동</Link></div>} />
        </Routes>}
    <footer className={s.foot}>
      {!owner && <div><span>예시로 체험 중. 새로고침하면 처음으로 돌아갑니다.</span><span role="group" aria-label="체험할 시점">{sampleStages.map(item => <button key={item.id} type="button" aria-pressed={stage === item.id}
        onClick={() => { setStage(item.id); setRound(round + 1); setOpened(false); setNotice(''); setSnapshot(sample(today, item.id)); window.scrollTo(0, 0) }}>{item.label}</button>)}</span></div>}
      <Link to="/apps/meta-wallet/guide">사용 안내</Link>
    </footer>
  </div>
}
