import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  answer, awaits, carryOn, checks, daysBetween, judged, nextStep, ratioOf, usualRatio, weeksGiven,
  type Day, type Design, type Result, type Step,
} from '../../../supabase/functions/_shared/plan.ts'
import { randomId } from '../../shared/lib/uuid'
import { Drawing } from './Drawing'
import { dateLabel, entries, parseNumber, resultLabels, times } from './format'
import { Ask, Question, type Patch } from './Questions'
import s from './studio.module.css'

export type Save = (make: (designs: Design[]) => Design[]) => Promise<boolean>
type Props = { d: Design; all: Design[]; today: Day; busy: boolean; save: Save }

const checkNames = { metric: '지표', time: '여유', period: '기간' } as const

/** One design: the drawing, the coach's question beside it and the title block under it. */
export function Sheet({ d, all, today, busy, save }: Props) {
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Step | null>(null)
  const [trial, setTrial] = useState<Patch | null>(null)
  const [judging, setJudging] = useState(false)
  const [removing, setRemoving] = useState(false)
  const open = nextStep(d, all, today)
  const step = picked ?? open
  const shown = trial ? answer(d, trial) : d
  const passed = checks(d, all, today)
  const put = (next: Design) => save(list => list.map(item => (item.id === next.id ? next : item)))
  const go = (to: Step) => { setTrial(null); setPicked(to) }
  const reply = async (patch: Patch) => { if (await put(answer(d, patch))) { setPicked(null); setTrial(null) } }
  const confirm = async () => { if (await put({ ...d, confirmedAt: today })) window.scrollTo({ top: 0, behavior: 'instant' }) }
  const due = awaits(d, today)
  const state = d.confirmedAt ? 'inked' : 'pencil'

  let panel
  if (!d.confirmedAt) panel = <>
    <ul className={s.checks} aria-label="세 가지 점검">{(Object.keys(checkNames) as (keyof typeof checkNames)[]).map(key => <li key={key} data-ok={passed[key] || undefined}>{checkNames[key]}<span className={s.sr}>{passed[key] ? ' 맞음' : ' 남음'}</span></li>)}</ul>
    <Question key={step} d={d} all={all} today={today} busy={busy} step={step} reply={reply} preview={setTrial} go={go} confirm={confirm} />
    {picked && picked !== open && <button type="button" className={s.plain} onClick={() => { setPicked(null); setTrial(null) }}>고치지 않고 돌아가기</button>}
  </>
  else if (d.verdict) panel = <Judged d={d} all={all} today={today} busy={busy} again={async () => {
    const id = randomId()
    if (await save(list => [...list, carryOn(d, id, today)])) navigate(`/goal-keeper/${id}`)
  }} />
  else if (due || judging) panel = <VerdictForm d={d} today={today} busy={busy} early={!due} cancel={() => setJudging(false)} submit={verdict => put({ ...d, verdict })} />
  else panel = <>
    <Ask hint="그때까지 점검은 없습니다. 먼저 끝나거나 접게 되면 알려 주십시오.">{dateLabel(d.due!, today)}이 지나면 묻겠습니다.</Ask>
    <Link className={s.main} to="/goal-keeper">설계도 걸어 두기</Link>
    <button type="button" className={s.plain} onClick={() => setJudging(true)}>기한 전에 판정하기</button>
  </>

  return <article className={s.sheet} data-state={state} data-first={d.confirmedAt && !d.verdict && !due && !judging ? 'block' : 'panel'} aria-label={d.title}>
    <div className={s.paper}><Drawing d={shown} today={today} /></div>
    <section className={s.panel} aria-label="코치의 질문">{panel}</section>
    <div className={s.block}>
      <dl>{entries(shown, today).map(({ step: at, label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd>
        {!d.confirmedAt && at !== step && <button type="button" aria-label={`${label} 고치기`} onClick={() => go(at)}>고치기</button>}</div>)}</dl>
      {!d.confirmedAt && (removing
        ? <p className={s.remove}>이 초안을 지우겠습니까? <button type="button" disabled={busy} onClick={async () => { if (await save(list => list.filter(item => item.id !== d.id))) navigate('/goal-keeper') }}>지우기</button><button type="button" onClick={() => setRemoving(false)}>두기</button></p>
        : <p className={s.remove}><button type="button" onClick={() => setRemoving(true)}>초안 지우기</button></p>)}
    </div>
  </article>
}

/** The one-minute floor: one of three words and a line of why. */
function VerdictForm({ d, today, busy, early, cancel, submit }: { d: Design; today: Day; busy: boolean; early: boolean; cancel: () => void; submit: (verdict: NonNullable<Design['verdict']>) => void }) {
  const [result, setResult] = useState<Result | null>(null)
  const [why, setWhy] = useState('')
  const [value, setValue] = useState('')
  const last = early ? today : d.due!
  const [endedAt, setEndedAt] = useState(last)
  const number = d.metric?.kind === 'number' ? d.metric : null
  const typed = parseNumber(value)
  const dateOk = result !== 'done' || (!!endedAt && endedAt >= d.confirmedAt! && endedAt <= today)
  const ready = !!result && !!why.trim() && dateOk && (!value.trim() || typed !== null)
  return <>
    <Ask still hint={early ? '접는다면 미달로 적고 이유를 남기십시오.' : undefined}>{early ? '기한 전에 판정합니다. 어떻게 됐습니까?' : `${weeksGiven(d, today)}주가 지났습니다. 계획대로 됐습니까?`}</Ask>
    <form className={s.form} onSubmit={event => {
      event.preventDefault()
      if (ready && !busy) submit({ result: result!, why: why.trim(), endedAt: result === 'done' ? endedAt : last, at: today, ...(result !== 'done' && number && typed !== null && { value: typed }) })
    }}>
      <div className={s.verdicts} role="group" aria-label="판정">{(['done', 'part', 'miss'] as const).map(key => <button key={key} type="button" aria-pressed={result === key} onClick={() => setResult(key)}>{resultLabels[key]}</button>)}</div>
      {result && <>
        <label className={s.field}><span>{result === 'done' ? '무엇이 되게 했습니까?' : '무엇이 계획과 달랐습니까?'}</span><input value={why} maxLength={120} onChange={e => setWhy(e.target.value)} placeholder="한 줄이면 됩니다" /></label>
        {result === 'done' ? <label className={s.field}><span>실제로 끝난 날</span><input type="date" value={endedAt} min={d.confirmedAt} max={today} onChange={e => setEndedAt(e.target.value)} /></label>
          : number && <label className={s.field}><span>{number.name}, 어디까지 갔습니까? (안 적어도 됩니다)</span><span className={s.unit}><input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} />{number.unit}</span></label>}
        <button className={s.main} disabled={!ready || busy}>판정하기</button>
      </>}
      {early && <button type="button" className={s.plain} onClick={cancel}>아직 판정하지 않기</button>}
    </form>
  </>
}

function Judged({ d, all, today, busy, again }: { d: Design; all: Design[]; today: Day; busy: boolean; again: () => void }) {
  const v = d.verdict!, took = ratioOf(d)
  const before = usualRatio(judged(all).filter(item => item.id !== d.id)), now = usualRatio(all)
  const late = daysBetween(d.due!, v.endedAt)
  return <>
    <Ask still hint={`${dateLabel(v.endedAt, today)}에 끝났습니다. ${v.why}`}>{resultLabels[v.result]}. {took && !took.guess && times(took.ratio) === '1배' ? '계획한 만큼 걸렸습니다.' : took ? `계획의 ${times(took.ratio)}${took.guess ? '가 걸릴 속도였습니다.' : late > 0 ? '가 걸렸습니다.' : ' 만에 끝났습니다.'}` : '걸린 배수는 잴 수 없습니다.'}</Ask>
    {now !== null && took && <p className={s.usual}>보통 걸린 배수 {before !== null && times(before) !== times(now) && <><s>{times(before)}</s> </>}<b>{times(now)}</b></p>}
    {v.result !== 'done' && <button type="button" className={s.main} disabled={busy} onClick={again}>이어서 다시 설계</button>}
    <Link className={s.plain} to="/goal-keeper/accuracy">정확도 보기</Link>
  </>
}
