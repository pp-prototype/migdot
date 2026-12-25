import { useState } from 'react'
import { addDays, formatDay } from './model'
import { useHangjeok } from './store'
import { metricNames, metricUnits, seriesOf, show } from './trend'
import { enlist, habitNames, MEASURE_DAYS, readNumber, slotNames, slotOrder, type Habit, type Metric, type Slot } from './training'
import s from './board.module.css'

const metrics: Metric[] = ['fat', 'weight', 'waist']

/** 입소: the trainer asks one thing at a time and writes each answer on the board, then the user signs it. */
export default function Enlist() {
  const { ws, today, busy, save, report } = useHangjeok()
  const old = ws.training
  const [step, setStep] = useState(0)
  const [slots, setSlots] = useState<Slot[]>(old?.slots ?? ['breakfast', 'lunch', 'dinner'])
  const [habit, setHabit] = useState<Habit | null>(old?.habit ?? null)
  const [noMove, setNoMove] = useState(old?.noMove ?? false)
  const [medical, setMedical] = useState(old?.medical ?? !!ws.settings.constraints)
  const carried = ws.settings.destination?.targetKg ?? null
  const [metric, setMetric] = useState<Metric>(old?.goal.metric ?? 'weight')
  const [target, setTarget] = useState(String(old?.goal.target ?? carried ?? ''))
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [signed, setSigned] = useState(false)
  const now = seriesOf(ws, metric).at(-1)?.value ?? null

  const go = (next: number) => { setError(''); setStep(next) }
  const goalText = () => (target.trim() ? `${metricNames[metric]} ${now === null ? '' : `${show(metric, now)} → `}${show(metric, readNumber(metric, target))}` : `${metricNames[metric]}만 잰다. 목표는 나중에`)
  function checkGoal() {
    try {
      if (target.trim()) {
        const value = readNumber(metric, target)
        if (now !== null && value >= now) throw new Error(`지금(${show(metric, now)})보다 낮은 값을 적어라. 유지라면 비워 둬라.`)
        if (metric === 'weight' && now !== null && value < now * 0.75) throw new Error('지금 체중의 4분의 1이 넘는 감량은 의료진과 먼저 정하라.')
      }
      go(4)
    } catch (e) { setError((e as Error).message) }
  }
  async function sign() {
    const goal = target.trim() ? readNumber(metric, target) : null
    if (!name.trim()) { report('이름을 적어야 입소한다.'); return }
    // The signature is written on the board before the board turns into the first day.
    setSigned(true)
    await new Promise(resolve => window.setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 1700))
    if (await save(w => enlist(w, { signature: name, slots, habit: habit ?? 'none', noMove, medical, metric, target: goal }, today))) window.scrollTo(0, 0)
    else setSigned(false)
  }

  const lines: [string, string][] = [
    ['기간', `먼저 2주. ${formatDay(addDays(today, MEASURE_DAYS))}에 처방`],
    ...(step > 0 ? [['식사', `${slots.map(x => slotNames[x]).join(', ')}. 사진과 양`] as [string, string]] : []),
    ...(step > 1 ? [['운동', noMove ? '제한 있음' : habit ? `지금 ${habitNames[habit]}` : ''] as [string, string]] : []),
    ...(step > 2 ? [['제한', medical ? '의료진 기준이 먼저' : '없음'] as [string, string]] : []),
    ...(step > 3 ? [['목표', goalText()] as [string, string]] : []),
  ]
  return <section className={s.board} aria-labelledby="enlist-title">
    <div className={s.head}><span>입소</span><span>{formatDay(today)}</span></div>
    <div className={s.cols}>
      <div>
        <h2 id="enlist-title" className={s.say}>2주 동안 잰다.<br />그다음 처방한다.</h2>
        <dl className={s.pledge}>{lines.map(([label, text]) => <div key={label} className={s.fresh}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
        {signed && <p className={s.signature} data-signing role="status">{name}</p>}
      </div>
      <div className={s.panel} aria-live="polite">
        {step === 0 && <fieldset><legend>하루에 먹는 끼니는?</legend>
          <div className={s.choices}>{slotOrder.map(slot => <button key={slot} type="button" aria-pressed={slots.includes(slot)} onClick={() => setSlots(slots.includes(slot) ? slots.filter(x => x !== slot) : [...slots, slot])}>{slotNames[slot]}</button>)}</div>
          <button type="button" className={s.main} disabled={!slots.length} onClick={() => go(1)}>{slots.length ? '이대로 적는다' : '하나는 골라라'}</button></fieldset>}
        {step === 1 && <fieldset><legend>지금 하는 운동은?</legend>
          <div className={s.choices}>{(Object.keys(habitNames) as Habit[]).map(id => <button key={id} type="button" aria-pressed={!noMove && habit === id} onClick={() => { setHabit(id); setNoMove(false); go(2) }}>{habitNames[id]}</button>)}
            <button type="button" aria-pressed={noMove} onClick={() => { setNoMove(true); go(2) }}>운동하면 안 된다</button></div></fieldset>}
        {step === 2 && <fieldset><legend>의료진과 정한 기준이 있나?</legend>
          <p>질환, 약, 임신과 수유, 섭식 문제가 있으면 의료진 기준이 먼저다. 그때는 양과 도착일을 정하지 않고 기록만 돕는다.</p>
          <div className={s.choices}><button type="button" aria-pressed={!medical} onClick={() => { setMedical(false); go(3) }}>없다</button><button type="button" aria-pressed={medical} onClick={() => { setMedical(true); go(3) }}>있다</button></div></fieldset>}
        {step === 3 && <form onSubmit={e => { e.preventDefault(); checkGoal() }}><fieldset><legend>무엇으로 재나?</legend>
          <p>체지방량을 잴 수 있으면 그것으로 하라. 근육이 늘면 체중은 그대로일 수 있다.</p>
          <div className={s.choices}>{metrics.map(id => <button key={id} type="button" aria-pressed={metric === id} onClick={() => { setMetric(id); setTarget(id === 'weight' && carried ? String(carried) : ''); setError('') }}>{metricNames[id]}</button>)}</div>
          <label className={s.field}>목표 {metricUnits[metric]} (비워도 된다)<input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} aria-invalid={!!error} /></label>
          {error && <p className={s.wrong} role="alert">{error}</p>}
          <button className={s.main}>이대로 적는다</button></fieldset></form>}
        {step === 4 && <form onSubmit={e => { e.preventDefault(); void sign() }}><fieldset><legend>읽고 서명하라.</legend>
          <p>어긋날 수는 있다. 그날 안에, 늦어도 다음 날 돌아온다.</p>
          <label className={s.field}>이름<input value={name} maxLength={20} autoComplete="name" onChange={e => setName(e.target.value)} /></label>
          <button className={s.main} disabled={busy || signed}>서명하고 입소</button></fieldset></form>}
        {step > 0 && !signed && <button type="button" className={s.quiet} onClick={() => go(step - 1)}>앞으로 돌아가기</button>}
      </div>
    </div>
  </section>
}
