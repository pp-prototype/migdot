import '@fontsource/ibm-plex-sans-kr/400.css'
import '@fontsource/ibm-plex-sans-kr/600.css'
import '@fontsource/klee-one/400.css'
import '@fontsource/klee-one/600.css'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { seoulDay } from '../../../supabase/functions/_shared/penpal.ts'
import { askAi } from '../../shared/ai'
import { useAuth } from '../../shared/auth/context'
import { supabase } from '../../shared/lib/supabase'
import Album from './Album'
import Friends from './Friends'
import Post from './Post'
import { sampleAnswer, sampleStages, sampleWorkspace, type SampleStage } from './samples'
import { empty, loadWorkspace, saveWorkspace, WorkspaceConflict, type Snapshot, type Workspace } from './workspace'
import Words, { type Section } from './Words'
import styles from './stilla.module.css'

type View = 'post' | 'album' | 'words'
/** Pass a function when the change must survive whatever else was saved meanwhile, as with an answer that took a minute to write. */
export type Commit = (next: Workspace | ((current: Workspace) => Workspace)) => Promise<boolean>
export type Ask = <Answer>(job: string, input: unknown) => Promise<Answer>
/** The postcard written overnight, if there is one. */
export type Take = (day: string) => Promise<unknown>

export default function StillaPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Stilla />
  return user && <Stilla key={user.id} owner={user.id} />
}

/** No owner: the local preview, kept in memory only and answered from samples. */
function Stilla({ owner }: { owner?: string }) {
  const [now, setNow] = useState(Date.now)
  const today = seoulDay(now)
  const [stage, setStage] = useState<SampleStage>('new')
  const [round, setRound] = useState(0)
  const [snapshot, setShown] = useState<Snapshot | null>(owner ? null : empty)
  const [view, setView] = useState<View>('post')
  const [section, setSection] = useState<Section>('list')
  const [reading, setReading] = useState('')
  const [message, setMessage] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  // Saves run one after another, each against what the last one left.
  const latest = useRef(snapshot)
  const saving = useRef<Promise<boolean> | null>(null)
  function setSnapshot(next: Snapshot) { latest.current = next; setShown(next) }

  useEffect(() => {
    if (!owner) return
    let active = true
    loadWorkspace(owner).then(result => { if (active) setSnapshot(result) }, () => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [owner, attempt])

  useEffect(() => {
    const updateTime = () => setNow(Date.now())
    const timer = window.setInterval(updateTime, 15_000)
    window.addEventListener('focus', updateTime)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', updateTime) }
  }, [])

  async function write(next: Parameters<Commit>[0]) {
    if (!latest.current) return false
    setBusy(true)
    setMessage('')
    try {
      for (let tries = 0; ; tries++) {
        const before: Snapshot = latest.current
        const workspace = typeof next === 'function' ? next(before.workspace) : next
        if (workspace === before.workspace) return true
        try {
          setSnapshot(owner ? await saveWorkspace(owner, workspace, before.revision) : { workspace, revision: null })
          setNow(Date.now())
          return true
        } catch (error) {
          if (!(error instanceof WorkspaceConflict)) throw error
          setSnapshot(error.snapshot)
          if (typeof next !== 'function' || tries > 1) throw error
        }
      }
    } catch (error) {
      setMessage(error instanceof WorkspaceConflict ? error.message : '저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.')
      return false
    } finally { setBusy(false) }
  }
  const commit: Commit = async next => {
    if (typeof next !== 'function' && saving.current) return false
    const run = (saving.current ?? Promise.resolve(true)).then(() => write(next))
    saving.current = run
    const saved = await run
    if (saving.current === run) saving.current = null
    return saved
  }
  const ask: Ask = (job, input) => owner ? askAi(job, input) : sampleAnswer(job)
  const take: Take = async day => {
    if (!owner || !supabase) return null
    // Not finding it is no reason to stop: one is written on the spot instead.
    const { data } = await supabase.rpc('take_stilla_postcard', { target_day: day })
    return data
  }

  const workspace = snapshot?.workspace
  const penpal = workspace?.penpal
  function open(next: View) { setView(next); setMessage(''); setReading('') }
  function read(id: string) { setView('post'); setReading(id); window.scrollTo(0, 0) }
  const tabs: [View, string][] = [['post', '엽서'], ...penpal?.friend ? [['album', '받은 엽서'] as [View, string]] : [], ['words', '단어장']]

  return <div className={styles.app}>
    <header className={styles.header}>
      <h1>스틸라</h1>
      {workspace && <nav aria-label="스틸라 메뉴">{tabs.map(([id, label]) => <button key={id} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => open(id)}>{label}</button>)}</nav>}
    </header>
    {message && <p className={styles.alert} role="alert">{message}</p>}
    {!workspace && (loadError
      ? <section className={styles.panel}><p role="alert">기록을 불러오지 못했습니다.</p><button onClick={() => { setLoadError(false); setAttempt(attempt + 1) }}>다시 불러오기</button></section>
      : <p role="status">우체통을 여는 중…</p>)}
    {workspace && <div key={round} className={styles.main}>
      {/* Kept in place while another tab is open: a half-written reply stays, and so does a letter on its way. */}
      <div className={styles.tab} hidden={view !== 'post'}>{penpal?.friend
        ? <Post workspace={workspace} penpal={penpal} friend={penpal.friend} today={today} busy={busy} commit={commit} ask={ask} take={take} reading={reading} read={read} />
        : <Friends workspace={workspace} busy={busy} commit={commit} ask={ask} />}</div>
      {view === 'album' && penpal?.friend && <Album penpal={penpal} friend={penpal.friend} read={read} />}
      {view === 'words' && <Words workspace={workspace} section={section} open={next => { setSection(next); setMessage('') }} busy={busy} commit={commit} now={now} today={today} />}
    </div>}
    <footer className={styles.foot}>
      {!owner && <div><span>예시로 체험 중. 새로고침하면 처음으로 돌아갑니다.</span><span role="group" aria-label="체험할 시점">{sampleStages.map(item => <button key={item.id} type="button" aria-pressed={stage === item.id}
        onClick={() => { setStage(item.id); setRound(round + 1); setSection('list'); open('post'); setSnapshot({ workspace: sampleWorkspace(item.id, Date.now()), revision: null }); window.scrollTo(0, 0) }}>{item.label}</button>)}</span></div>}
      <p>엽서, 편지, 첨삭은 AI가 씁니다. 그때 담은 단어와 답장이 Anthropic에 전송됩니다. <Link to="/apps/stilla/guide">사용 안내</Link></p>
    </footer>
  </div>
}
