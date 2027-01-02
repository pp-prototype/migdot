import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, clock, daysBetween, drillTime, formatDay, josa, weekdayOf, weekdayShort } from './model'
import { useHangjeok } from './store'
import { aimOf, dailyValues, metricNames, readableAim } from './trend'
import {
  accept, checkDay, decline, endHunger, findings, firstPrescription, HUNGER_WAIT_MS, judge, keptCount, MEASURE_MIN, markNames, mealsOn, measuring, moveAdvice, moveName, moveNames,
  nextSlot, nextStep, openHunger, ordersOf, plan, plannedOn, readNumber, recordMove, recordWeight, removeMeal, removeMove, slotNames, speech, startHunger, stepNames, weekMarks,
  type MoveKind, type Order, type Slot, type Training,
} from './training'
import MealReview from './MealReview'
import MealForm from './MealForm'
import s from './board.module.css'

type Open = Slot | 'snack' | 'move' | null

export default function TodayBoard() {
  const { ws, today } = useHangjeok()
  const t = ws.training!
  const [open, setOpen] = useState<Open>(null)
  const verdict = judge(t, today, today)
  const say = speech(t, today)
  const state = measuring(t, today)
  const won = verdict === 'adjusted'
  if (state.ready) return <VerdictBoard t={t} />
  const step = nextStep(t, today)
  return <section className={s.board} aria-labelledby="today-title">
    <div className={s.head}><span>{t.prescriptions.length ? '훈련' : '측정'} {daysBetween(t.enlistedAt, today) + 1}일째</span><span>{formatDay(today)} {weekdayShort[weekdayOf(today)]}요일</span></div>
    <div className={s.cols}>
      <div>
        <div className={won ? s.won : undefined} role="status">
          {won && <span className={s.wonLabel}>조정 완료</span>}
          <h2 id="today-title" className={s.say} data-loud={say.loud || undefined}>{say.head}</h2>
          {!won && <p className={s.tail}>{say.tail}</p>}
        </div>
        {won && <p className={s.wonTail}>{say.tail}</p>}
        {!t.prescriptions.length && <p className={s.tail}>첫 평가 · 어제까지 식사 기록 {state.recorded}일 / 최소 {MEASURE_MIN}일</p>}
        <Orders t={t} open={open} setOpen={setOpen} />
      </div>
      <div className={s.panel}>
        <div className={s.nextAction}><Action t={t} open={open} setOpen={setOpen} /></div>
        <HungerButton t={t} />
        {step && <div className={s.offer}><h3>다음 걸음</h3>
          <p>2주 가운데 12일 이상 지켰다. {step.mealStep !== t.prescriptions.at(-1)!.mealStep ? `식사 기록을 ‘${stepNames[step.mealStep]}’으로 올릴 수 있다.` : `${josa(moveName(t.habit), '을', '를')} ${step.minutes}분으로 늘릴 수 있다.`}</p>
          <Offer next={step} /></div>}
        <Side t={t} />
      </div>
    </div>
  </section>
}

function Offer({ next }: { next: NonNullable<ReturnType<typeof nextStep>> }) {
  const { today, busy, save } = useHangjeok()
  return <div className={s.pair}><button type="button" className={s.second} disabled={busy} onClick={() => void save(w => accept(w, next))}>받는다</button>
    <button type="button" className={s.quiet} disabled={busy} onClick={() => void save(w => decline(w, today))}>지금대로 간다</button></div>
}

function Orders({ t, open, setOpen }: { t: Training; open: Open; setOpen: (open: Open) => void }) {
  const { today, photos } = useHangjeok()
  const meals = mealsOn(t, today)
  const orders = ordersOf(t, today)
  const slots = orders.filter(o => o.key !== 'snack' && o.key !== 'move')
  return <>
    <div className={s.planTitle}><h3>오늘의 프로그램</h3><span>식사 기록 {slots.filter(o => o.record).length} / {slots.length}</span></div>
    <ul className={s.orders} aria-label="오늘 처방">{orders.map(order => {
      const photo = meals.find(m => m.slot === order.key && m.photo)?.photo
      const url = photo && photos.urls[photo]
      return <li key={order.key} data-done={order.done || undefined}>
        <button type="button" aria-expanded={open === order.key} onClick={() => setOpen(open === order.key ? null : order.key)}>
          {url ? <img src={url} alt="" /> : <span className={s.tile} aria-hidden="true">{order.done ? '✓' : order.key === 'move' ? '↗' : '+'}</span>}
          <span className={s.label}>{order.label}</span>
          <Line order={order} />
          <span className={s.did}>{order.record ?? (order.key === 'snack' ? '' : '적기')}</span>
        </button>
      </li>
    })}</ul>
    {meals.filter(m => m.photo).map(m => <MealReview meal={m} key={m.id} />)}
  </>
}
function Line({ order }: { order: Order }) {
  if (!order.rewrite) return <span className={s.hand}>{order.text}</span>
  return <span className={s.hand}><del>{order.text}</del> <ins key={order.rewrite}>{order.rewrite}</ins></span>
}

function Action({ t, open, setOpen }: { t: Training; open: Open; setOpen: (open: Open) => void }) {
  const { today } = useHangjeok()
  const [time] = useState(() => drillTime(Date.now()))
  if (open === 'move') return <MoveForm t={t} close={() => setOpen(null)} />
  if (open) return <MealForm key={open} slot={open} close={() => setOpen(null)} />
  const slot = nextSlot(t, today, time)
  const check = checkDay(t, today)
  if (check.skipped) return <button type="button" className={s.main} onClick={() => setOpen(check.skipped)}>{slotNames[check.skipped]} 다시 적기</button>
  if (slot) return <button type="button" className={s.main} onClick={() => setOpen(slot)}>{slotNames[slot]} 적기</button>
  if (check.moveGoal > check.moved) return <button type="button" className={s.main} onClick={() => setOpen('move')}>{moveName(t.habit)} 적기</button>
  return null
}

const moveKinds: MoveKind[] = ['walk', 'cardio', 'strength']
function MoveForm({ t, close }: { t: Training; close: () => void }) {
  const { today, busy, save } = useHangjeok()
  const [kind, setKind] = useState<MoveKind>(t.habit === 'none' ? 'walk' : t.habit === 'cardio' || (t.habit === 'strength' && t.prescriptions.length) ? 'cardio' : 'strength')
  const done = t.moves.filter(m => m.day === today)
  const add = async (minutes: number) => { if (await save(w => recordMove(w, { day: today, kind, minutes }))) close() }
  return <fieldset className={s.form}><legend>무엇을 했나?</legend>
    {t.prescriptions.length > 0 && <p>{moveAdvice(t)}</p>}
    <div className={s.choices}>{moveKinds.map(id => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{moveNames[id]}</button>)}</div>
    {kind === 'strength' && t.habit !== 'both' && t.prescriptions.length > 0 && <p>근력은 적어 두되, 오늘 바닥은 {josa(moveName(t.habit), '으로', '로')} 채운다.</p>}
    {kind === "strength" && <Link to="/hangjeok/pt">종목·세트별 기록 →</Link>}
    <div className={s.big} role="group" aria-label="몇 분">{[5, 10, 20, 30, 60].map(minutes => <button key={minutes} type="button" disabled={busy} onClick={() => void add(minutes)}>{minutes}분</button>)}</div>
    {done.length > 0 && <ul className={s.list}>{done.map(m => <li key={m.id}><span>{moveNames[m.kind]} {m.minutes}분</span><button type="button" className={s.quiet} disabled={busy} onClick={() => void save(w => removeMove(w, m.id))}>지우기</button></li>)}</ul>}
    <button type="button" className={s.quiet} onClick={close}>닫기</button>
  </fieldset>
}

function HungerButton({ t }: { t: Training }) {
  const { today, busy, save } = useHangjeok()
  const open = openHunger(t, today)
  const [now, setNow] = useState(() => Date.now())
  const [pick, setPick] = useState(false)
  useEffect(() => {
    if (!open) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open])
  if (!open) return <button type="button" className={s.hungry} disabled={busy} onClick={() => { const at = Date.now(); setNow(at); setPick(false); void save(w => startHunger(w, today, at)) }}>배고파</button>
  const left = Math.max(0, Math.min(HUNGER_WAIT_MS, Date.parse(open.at) + HUNGER_WAIT_MS - now))
  const end = (outcome: 'passed' | 'snack', snack?: string) => void save(w => endHunger(w, open.id, outcome, snack))
  return <div className={s.form}>
    {left > 0 ? <><h3>물 한 잔. 그리고 10분.</h3><p className={s.timer} role="timer">{Math.floor(left / 60000)}:{String(Math.floor(left / 1000) % 60).padStart(2, '0')}</p>
      <p>괜찮다. 배고픔은 왔다가 간다. 화면을 닫아도 시간은 간다.</p>
      <button type="button" className={s.second} disabled={busy} onClick={() => end('passed')}>지나갔다</button></>
      : pick ? <><h3>이 중에서 하나.</h3><div className={s.choices}>{t.snacks.map(snack => <button key={snack} type="button" disabled={busy} onClick={() => end('snack', snack)}>{snack}</button>)}</div>
        <p>여기서 고른 것은 어긋난 것이 아니다.</p></>
        : <><h3>아직 배고픈가?</h3><div className={s.pair}><button type="button" className={s.second} disabled={busy} onClick={() => end('passed')}>지나갔다</button><button type="button" className={s.second} onClick={() => setPick(true)}>아직 배고프다</button></div></>}
  </div>
}

function Side({ t }: { t: Training }) {
  const { ws, today, busy, save, report } = useHangjeok()
  const marks = weekMarks(t, today)
  const aim = aimOf(ws, today)
  const [weight, setWeight] = useState('')
  const [event, setEvent] = useState(false)
  const plannedDays = t.noMove ? [] : marks.filter(m => m.day >= t.enlistedAt && t.workoutDays?.includes(weekdayOf(m.day)))
  const completed = plannedDays.filter(m => t.moves.some(move => move.day === m.day))
  const todayKg = dailyValues(ws.measurements).get(today)
  const upcoming = t.planned.filter(p => p.day >= today)
  const lastBody = t.body.at(-1)?.day
  const bodyDue = t.goal.metric !== 'weight' && (!lastBody || daysBetween(lastBody, today) >= 7)
  async function addWeight() {
    let kg: number
    try { kg = readNumber('weight', weight) } catch (e) { report((e as Error).message); return }
    if (await save(w => recordWeight(w, today, drillTime(Date.now()), kg))) setWeight('')
  }
  return <div className={s.side}>
    <div><h3>이번 주</h3><Marks marks={marks} today={today} />
      {plannedDays.length > 0 && <p>운동 일정 · {plannedDays.map(m => weekdayShort[weekdayOf(m.day)]).join(' · ')} {completed.length} / {plannedDays.length}일 기록</p>}
      {t.prescriptions.length > 0 && <p>지킨 날 {keptCount(marks)}일</p>}</div>
    {aim && <div><h3>도착 예정</h3><p className={s.arrival}>{aim.arrival !== aim.planned && <del>{formatDay(aim.planned)}</del>} <strong>{formatDay(aim.arrival)}</strong></p><p>{readableAim(aim)}</p></div>}
    {!aim && t.prescriptions.length > 0 && t.goal.target !== null && !t.medical && <p>{josa(metricNames[t.goal.metric], '을', '를')} 재면 도착일을 적는다. {t.goal.metric === 'weight' ? '일주일에 사흘은 재야 한다.' : ''}</p>}
    <form className={s.inline} onSubmit={e => { e.preventDefault(); void addWeight() }}><label>오늘 체중 (선택)<input inputMode="decimal" placeholder={todayKg && ws.settings.weightVisible ? `${todayKg}kg 적음` : todayKg ? '적음' : 'kg'} value={weight} onChange={e => setWeight(e.target.value)} /></label><button className={s.second} disabled={busy || !weight.trim()}>적기</button></form>
    {bodyDue && <p>일주일에 한 번 {josa(metricNames[t.goal.metric], '을', '를')} 잰다. <Link to="/hangjeok/records">재서 적기</Link></p>}
    {upcoming.length > 0 && <p>신고한 날: {upcoming.map(p => `${formatDay(p.day)} ${p.title}`).join(', ')}</p>}
    {event ? <EventForm close={() => setEvent(false)} /> : <button type="button" className={s.quiet} onClick={() => setEvent(true)}>행사 신고</button>}
  </div>
}

export function EventForm({ close }: { close: () => void }) {
  const { ws, today, busy, save } = useHangjeok()
  const [day, setDay] = useState(plannedOn(ws.training!, addDays(today, 1)) ? '' : addDays(today, 1))
  const [title, setTitle] = useState('')
  return <form className={s.form} onSubmit={async e => { e.preventDefault(); if (await save(w => plan(w, day, title, today))) close() }}>
    <h3>미리 말하면 계획된 날이다.</h3><p>그날은 즐기고, 다음 날 바닥은 의무다.</p>
    <label className={s.field}>무슨 일<input value={title} maxLength={40} placeholder="예: 친구 결혼식" onChange={e => setTitle(e.target.value)} /></label>
    <label className={s.field}>날짜<input type="date" min={today} max={addDays(today, 90)} value={day} onChange={e => setDay(e.target.value)} /></label>
    <div className={s.pair}><button className={s.second} disabled={busy}>신고</button><button type="button" className={s.quiet} onClick={close}>닫기</button></div>
  </form>
}

export function Marks({ marks, today }: { marks: ReturnType<typeof weekMarks>; today: string }) {
  return <ol className={s.marks}>{marks.map(m => <li key={m.day} data-verdict={m.verdict} data-today={m.day === today || undefined} aria-label={`${formatDay(m.day)} ${m.verdict === 'before' && m.planned ? '신고한 날' : markNames[m.verdict]}`}>
    <span aria-hidden="true">{weekdayShort[weekdayOf(m.day)]}</span><i aria-hidden="true">{m.verdict === 'adjusted' ? '○' : m.verdict === 'kept' ? '✓' : m.verdict === 'missed' || m.verdict === 'lost' ? '×' : m.planned ? '△' : ''}</i></li>)}</ol>
}

/** 판정: what two weeks of measuring showed, and the first prescription. */
function VerdictBoard({ t }: { t: Training }) {
  const { today, busy, save } = useHangjeok()
  const { head, facts } = findings(t)
  const first = firstPrescription(t, today)
  return <section className={s.board} aria-labelledby="today-title">
    <div className={s.head}><span>판정</span><span>{formatDay(today)}</span></div>
    <div className={s.cols}><div><h2 id="today-title" className={s.say}>2주를 다 쟀다.<br />{head}</h2><ul className={s.facts}>{facts.map(f => <li key={f}>{f}</li>)}</ul></div>
      <div className={s.panel}><h3>처방</h3>
        <dl className={s.pledge}><div><dt>식사</dt><dd>끼니마다 사진과 양</dd></div><div><dt>운동</dt><dd>{first.minutes ? `매일 ${moveName(t.habit)} ${first.minutes}분` : '없음'}</dd></div></dl>
        <p>{moveAdvice(t)} {t.medical ? '먹는 양은 의료진 기준을 따른다.' : '많이 먹은 날은 남은 하루를 다시 짜 준다. 거르거나 태워서 갚지 않는다.'}</p>
        <button type="button" className={s.main} disabled={busy} onClick={() => void save(w => accept(w, first))}>처방을 받는다</button></div></div>
  </section>
}

export function TodayMeals({ t, slot }: { t: Training; slot: Slot | 'snack' }) {
  const { today, busy, save, photos } = useHangjeok()
  const list = mealsOn(t, today).filter(m => m.slot === slot)
  if (!list.length) return null
  return <ul className={s.list}>{list.map(m => <li key={m.id}><span>{clock(m.time)} 적음</span><button type="button" className={s.quiet} disabled={busy} onClick={async () => { if (await save(w => removeMeal(w, m.id)) && m.photo) await photos.discard(m.photo) }}>지우기</button></li>)}</ul>
}
