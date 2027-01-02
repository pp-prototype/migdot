import { useState } from 'react'
import { addDays, formatDay, weekdayShort } from './model'
import { useHangjeok } from './store'
import { metricNames, metricUnits, seriesOf, show } from './trend'
import { enlist, habitNames, MEASURE_DAYS, MEASURE_MIN, readNumber, slotNames, slotOrder, type Habit, type Metric, type Slot } from './training'
import WorkoutDays from './WorkoutDays'
import s from './board.module.css'

const metrics: Metric[] = ['fat', 'weight', 'waist']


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
  const [days, setDays] = useState<number[]>(old?.workoutDays ?? [])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const now = seriesOf(ws, metric).at(-1)?.value ?? null

  const go = (next: number) => { setError(''); setStep(next) }
  const goalText = () => (target.trim() ? `${metricNames[metric]} ${now === null ? '' : `${show(metric, now)} → `}${show(metric, readNumber(metric, target))}` : `${metricNames[metric]} 유지 · 측정만`)
  function checkGoal() {
    try {
      if (target.trim()) {
        const value = readNumber(metric, target)
        if (now !== null && value >= now) throw new Error(`지금(${show(metric, now)})보다 낮게 입력하세요. 유지하려면 비워 두세요.`)
        if (metric === 'weight' && now !== null && value < now * 0.75) throw new Error('지금 체중의 4분의 1이 넘는 감량은 의료진과 먼저 정하세요.')
      }
      go(4)
    } catch (e) { setError((e as Error).message) }
  }
  async function sign() {
    const goal = target.trim() ? readNumber(metric, target) : null
    if (!name.trim()) { report('이름을 입력하세요.'); return }
    if (await save(w => enlist(w, { signature: name, workoutDays: days, slots, habit: habit ?? 'none', noMove, medical, metric, target: goal }, today))) window.scrollTo(0, 0)
  }

  const selected = slotOrder.filter(slot => slots.includes(slot))
  return <section className={s.start} data-review={step === 4 || undefined} aria-labelledby="enlist-title">
    <div className={s.summary}>
      <span>SELF PT / 0{step + 1} — 05</span>
      <h2 id="enlist-title">{step === 4 ? '내 첫 프로그램' : '나만의 프로그램 만들기'}</h2>
      <progress aria-label="설정 진행률" value={step + 1} max={5} />
    </div>
    <div className={s.cols}>
      <div className={s.panel} aria-live="polite">
        {step === 0 && <fieldset><legend>평소 어떤 끼니를 드세요?</legend>
          <div className={s.choices}>{slotOrder.map(slot => <button key={slot} type="button" aria-pressed={slots.includes(slot)} onClick={() => setSlots(slots.includes(slot) ? slots.filter(x => x !== slot) : [...slots, slot])}>{slotNames[slot]}</button>)}</div>
          <button type="button" className={s.main} disabled={!slots.length} onClick={() => go(1)}>{slots.length ? '다음' : '한 끼 이상 선택하세요'}</button></fieldset>}
        {step === 1 && <fieldset><legend>평소 어떤 운동을 하세요?</legend>
          <div className={s.choices}>{(Object.keys(habitNames) as Habit[]).map(id => <button key={id} type="button" aria-pressed={!noMove && habit === id} onClick={() => { setHabit(id); setNoMove(false); go(2) }}>{habitNames[id]}</button>)}
            <button type="button" aria-pressed={noMove} onClick={() => { setNoMove(true); go(2) }}>운동 제한이 있어요</button></div></fieldset>}
        {step === 2 && <fieldset><legend>의료진과 정한 기준이 있나요?</legend>
          <p>기준이 있으면 식사량과 목표 도착일을 제안하지 않아요.</p>
          <div className={s.choices}><button type="button" aria-pressed={!medical} onClick={() => { setMedical(false); go(3) }}>없어요</button><button type="button" aria-pressed={medical} onClick={() => { setMedical(true); go(3) }}>있어요</button></div></fieldset>}
        {step === 3 && <form onSubmit={e => { e.preventDefault(); checkGoal() }}><fieldset><legend>어떤 변화를 확인할까요?</legend>
          <p>감량 목표가 있다면 입력하세요. 유지가 목표라면 비워 두세요.</p>
          <div className={s.choices}>{metrics.map(id => <button key={id} type="button" aria-pressed={metric === id} onClick={() => { if (id === metric) return; setMetric(id); setTarget(id === 'weight' && carried ? String(carried) : ''); setError('') }}>{metricNames[id]}</button>)}</div>
          <label className={s.field}>목표 {metricUnits[metric]} (선택)<input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} aria-invalid={!!error} /></label>
          {error && <p className={s.wrong} role="alert">{error}</p>}
          <button className={s.main}>다음</button></fieldset></form>}
        {step === 4 && <form onSubmit={e => { e.preventDefault(); void sign() }}><fieldset><legend>프로그램 확인</legend>
          {!noMove && <WorkoutDays days={days} onChange={setDays} />}
          <label className={s.field}>이름<input value={name} maxLength={20} autoComplete="name" onChange={e => setName(e.target.value)} /></label>
          <button className={s.main} disabled={busy || !name.trim()}>프로그램 시작</button></fieldset></form>}
        {step > 0 && !busy && <button type="button" className={s.quiet} onClick={() => go(step - 1)}>이전 단계</button>}
      </div>
      <div className={s.preview}>
        <h3>첫 2주 · 생활 패턴 확인</h3>
        <dl className={s.pledge}>
          <div><dt>식사</dt><dd>{selected.map(x => slotNames[x]).join(' · ') || '끼니 선택'}{selected.length > 0 && ' 기록'}</dd></div>
          {step > 1 && <div><dt>운동</dt><dd>{noMove ? '운동 제외' : days.length ? `주 ${days.length}일 · ${days.map(d => weekdayShort[d]).join(' · ')}` : '운동한 날 종류와 시간 기록'}</dd></div>}
          {step > 2 && medical && <div><dt>기준</dt><dd>의료진과 정한 기준 우선</dd></div>}
          {step === 4 && <div><dt>목표</dt><dd>{goalText()}</dd></div>}
        </dl>
        <p>{formatDay(addDays(today, MEASURE_DAYS))}부터 첫 평가가 가능해요. 선택한 끼니를 모두 기록한 날이 {MEASURE_MIN}일 이상 필요해요.</p>
      </div>
    </div>
  </section>
}
