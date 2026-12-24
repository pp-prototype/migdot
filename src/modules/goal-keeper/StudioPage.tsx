import '@fontsource/ibm-plex-sans-kr/400.css'
import '@fontsource/ibm-plex-sans-kr/600.css'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import {
  awaits, isOpen, judged, nextStep, onTime, ratioOf, usualRatio, type Day, type Design, type Step,
} from '../../../supabase/functions/_shared/plan.ts'
import { useAuth } from '../../shared/auth/context'
import { randomId } from '../../shared/lib/uuid'
import { Drawing } from './Drawing'
import { dateLabel, resultLabels, seoulToday, times } from './format'
import { TitleQuestion } from './Questions'
import { sampleDesigns, sampleStages, type SampleStage } from './samples'
import { Sheet, type Save } from './Sheet'
import { loadStudio, saveStudio, WorkspaceConflict, type Snapshot } from './storage'
import s from './studio.module.css'

export default function StudioPage() {
  const { user, status } = useAuth()
  if (status === 'preview') return <Studio />
  return user && <Studio key={user.id} owner={user.id} />
}

const sample = (today: Day, stage: SampleStage): Snapshot => ({ designs: sampleDesigns(today, stage), stored: {}, revision: null })

/** No owner: the local preview, kept in memory only. */
function Studio({ owner }: { owner?: string }) {
  const navigate = useNavigate()
  const [today, setToday] = useState(seoulToday)
  const [stage, setStage] = useState<SampleStage>('desk')
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (owner ? null : sample(today, 'desk')))
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  /** Counts records taken from another device: half-typed answers against the old ones start over. */
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!owner) return
    let live = true
    loadStudio(owner).then(result => { if (live) setSnapshot(result) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [owner, attempt])

  useEffect(() => {
    const turn = () => setToday(seoulToday())
    const timer = window.setInterval(turn, 60_000)
    window.addEventListener('focus', turn)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', turn) }
  }, [])

  const save: Save = useCallback(async make => {
    if (!snapshot || busy) return false
    const designs = make(snapshot.designs)
    setNotice('')
    if (!owner) { setSnapshot({ ...snapshot, designs }); return true }
    setBusy(true)
    try {
      setSnapshot(await saveStudio(owner, designs, snapshot))
      return true
    } catch (error) {
      if (error instanceof WorkspaceConflict) {
        setSnapshot(error.snapshot)
        setRound(n => n + 1)
        setNotice('다른 기기에서 바뀐 설계도를 불러왔습니다. 확인하고 다시 답해 주십시오.')
      } else setNotice('저장하지 못했습니다. 연결을 확인하고 다시 해 주십시오.')
      return false
    } finally { setBusy(false) }
  }, [owner, snapshot, busy])

  const start = async (title: string) => {
    const id = randomId()
    if (await save(list => [...list, { id, createdAt: today, title }])) navigate(`/goal-keeper/${id}`)
  }
  const all = snapshot?.designs ?? []
  const shared = { all, today, busy, save }
  return <div className={s.studio}>
    <header className={s.top}>
      <h1>목표 설계실</h1>
      {all.length > 0 && <nav aria-label="목표 설계실 메뉴"><NavLink to="/goal-keeper" end>설계도</NavLink><NavLink to="/goal-keeper/accuracy">정확도</NavLink></nav>}
    </header>
    {notice && <p className={s.notice} role="alert">{notice}</p>}
    {!snapshot ? <div className={s.loading}>{failed
      ? <><p role="alert">설계도를 불러오지 못했습니다.</p><button type="button" className={s.main} onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>다시 불러오기</button></>
      : <p role="status">설계도를 펴는 중입니다.</p>}</div>
      : <Routes key={round}>
        <Route index element={all.length ? <Wall {...shared} /> : <First today={today} busy={busy} start={start} />} />
        <Route path="new" element={<First today={today} busy={busy} start={start} />} />
        <Route path="accuracy" element={<Accuracy all={all} today={today} />} />
        <Route path=":id" element={<One {...shared} />} />
        <Route path="*" element={<Missing />} />
      </Routes>}
    <footer className={s.foot}>
      {!owner && <div><span>예시로 체험 중. 새로고침하면 처음으로 돌아갑니다.</span><span role="group" aria-label="체험할 시점">{sampleStages.map(item => <button key={item.id} type="button" aria-pressed={stage === item.id}
        onClick={() => { setStage(item.id); setRound(round + 1); setNotice(''); setSnapshot(sample(today, item.id)); navigate('/goal-keeper'); window.scrollTo(0, 0) }}>{item.label}</button>)}</span></div>}
      <Link to="/apps/goal-keeper/guide">사용 안내</Link>
    </footer>
  </div>
}

type Shared = { all: Design[]; today: Day; busy: boolean; save: Save }

const Missing = () => <div className={s.loading}><p>없는 설계도입니다.</p><Link className={s.main} to="/goal-keeper">설계도로 이동</Link></div>

function One(shared: Shared) {
  const { id } = useParams()
  const d = shared.all.find(item => item.id === id)
  return d ? <Sheet key={d.id} d={d} {...shared} /> : <Missing />
}

/** Nothing drawn yet: an empty sheet and the first question. */
function First({ today, busy, start }: { today: Day; busy: boolean; start: (title: string) => void }) {
  return <article className={s.sheet} data-state="pencil" data-first="panel" aria-label="새 설계도">
    <div className={s.paper}><Drawing d={{ id: '', createdAt: today, title: '' }} today={today} /></div>
    <section className={s.panel} aria-label="코치의 질문"><TitleQuestion busy={busy} submit={start} /></section>
    <div className={s.block}><p className={s.how}>답할 때마다 도면에 선이 생깁니다. 지표, 여유, 기간이 모두 맞으면 확정합니다. 기한이 지나면 결과를 한 번 묻습니다.</p></div>
  </article>
}

const waitingFor: Record<Step, string> = {
  title: '목표를 적을 차례', metric: '지표를 정할 차례', result: '지표를 확인할 차례', drift: '지표를 확인할 차례', act: '할 일을 정할 차례', slots: '여유를 찾을 차례',
  clash: '겹친 시간을 볼 차례', giveUp: '뺄 것을 정할 차례', due: '기한을 정할 차례', ratio: '기한을 확인할 차례', fit: '계산이 맞지 않음', confirm: '확정만 남음',
}

function Card({ d, note, today }: { d: Design; note: string; today: Day }) {
  return <li><Link className={s.card} data-state={d.confirmedAt ? 'inked' : 'pencil'} to={`/goal-keeper/${d.id}`}><Drawing small d={d} today={today} /><b>{d.title}</b><span>{note}</span></Link></li>
}

/** The first screen: a design whose period ended asks here at once; otherwise the drafts and what hangs until its day. */
function Wall(shared: Shared) {
  const { all, today } = shared
  const [ended] = useState(() => all.find(d => awaits(d, today))?.id)
  const asking = all.find(d => d.id === ended)
  const drafts = all.filter(d => !d.confirmedAt)
  const open = all.filter(d => isOpen(d) && d !== asking).sort((a, b) => a.due!.localeCompare(b.due!))
  const next = open.find(d => !awaits(d, today))
  return <>
    {asking ? <Sheet key={asking.id} d={asking} {...shared} /> : <div className={s.lead}>
      <h2>{drafts.length ? '그리다 만 설계도가 있습니다. 이어서 답하겠습니까?' : next ? `다음 판정은 ${dateLabel(next.due!, today)}입니다.` : '무엇을 이루고 싶습니까?'}</h2>
      {drafts.length > 0 && <Link className={s.main} to={`/goal-keeper/${drafts[0].id}`}>이어서 답하기</Link>}
      <Link className={drafts.length ? s.second : s.main} to="/goal-keeper/new">새로 설계하기</Link>
    </div>}
    <div className={s.racks}>
    {drafts.length > 0 && <section className={s.rack}><h3>초안</h3><ul>{drafts.map(d => <Card key={d.id} d={d} today={today} note={waitingFor[nextStep(d, all, today)]} />)}</ul></section>}
    {open.length > 0 && <section className={s.rack}><h3>확정</h3><ul>{open.map(d => <Card key={d.id} d={d} today={today} note={awaits(d, today) ? '판정할 차례' : `${dateLabel(d.due!, today)}에 판정`} />)}</ul></section>}
    </div>
    {asking && <Link className={s.second} to="/goal-keeper/new">새로 설계하기</Link>}
  </>
}

/** Planned = 1. Each judged design is a bar from the plan's end to where it really ended. */
function Accuracy({ all, today }: { all: Design[]; today: Day }) {
  const list = judged(all), usual = usualRatio(all), { hit } = onTime(all)
  if (!list.length) return <div className={s.lead}><h2>판정한 설계도가 아직 없습니다.</h2><p>기한이 끝난 설계도를 판정하면 계획보다 얼마나 걸리는지 여기에 쌓입니다.</p></div>
  const measured = list.flatMap(d => { const r = ratioOf(d); return r ? [{ d, ...r }] : [] })
  const most = Math.max(2, ...measured.map(item => item.ratio))
  return <div className={s.accuracy}>
    <div className={s.lead}>
      <h2>{usual !== null ? `보통 계획의 ${times(usual)}가 걸립니다.` : '배수를 두 번 재면 보통 얼마나 걸리는지 말할 수 있습니다.'}</h2>
      <p>판정 {list.length}번 가운데 {hit}번을 기한 안에 이뤘습니다.{usual !== null && ' 다음 설계에서 기한을 정할 때 이 숫자로 묻겠습니다.'}</p>
    </div>
    {measured.length > 0 && <ol className={s.bars} aria-label="설계도마다 걸린 배수">
      {measured.map(({ d, ratio, guess }) => <li key={d.id}><span>{d.title}</span>
        <i><em style={{ width: `${(ratio / most) * 100}%` }} data-guess={guess || undefined} /><u style={{ left: `${100 / most}%` }} /></i>
        <b>{times(ratio)}{guess && <small> 어림</small>}</b></li>)}
      <li aria-hidden className={s.axis}><span /><i><u style={{ left: `${100 / most}%` }}>계획</u></i><b /></li>
    </ol>}
    <section className={s.rack}><h3>지난 설계도</h3><ul>{[...list].reverse().map(d => <Card key={d.id} d={d} today={today} note={`${resultLabels[d.verdict!.result]}: ${d.verdict!.why}`} />)}</ul></section>
  </div>
}
