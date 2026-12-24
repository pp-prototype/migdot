import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDay, type Workspace } from './model'
import { useHangjeok } from './store'
import { EventForm } from './TodayBoard'
import { metricNames, metricUnits, seriesOf, show } from './trend'
import { habitNames, moveName, readNumber, slotNames, slotOrder, stepNames, unplan, type Habit, type Metric, type Training } from './training'
import s from './board.module.css'

/** 준비: what was signed at 입소 and what can be changed since. */
export default function Setup() {
  const { ws, today, busy, save } = useHangjeok()
  const t = ws.training!
  const now = t.prescriptions.at(-1)
  const [event, setEvent] = useState(false)
  const edit = (patch: Partial<Training>) => void save(w => ({ ...w, training: { ...w.training!, ...patch } }))
  const setNoMove = (noMove: boolean) => void save(w => withMinutes({ ...w, training: { ...w.training!, noMove } }, today, noMove ? 0 : 10))
  const planned = t.planned.filter(p => p.day >= today)
  return <section className={s.board} aria-labelledby="setup-title">
    <div className={s.head}><h2 id="setup-title">준비</h2><span>{formatDay(t.enlistedAt)} 입소</span></div>
    <div className={s.cols}>
      <div className={s.stack}>
        <div><p>어긋날 수는 있다. 그날 안에, 늦어도 다음 날 돌아온다.</p><p className={s.signature}>{t.signature}</p></div>
        <div><h3>지금 처방</h3>{now ? <p>식사는 {stepNames[now.mealStep]}. 운동은 {now.minutes ? `매일 ${moveName(t.habit)} ${now.minutes}분` : '없음'}.</p> : <p>아직 재는 중이다. 처방은 판정하는 날 나온다.</p>}
          {now && now.minutes > 10 && <button type="button" className={s.quiet} disabled={busy} onClick={() => void save(w => withMinutes(w, today, now.minutes - 5))}>5분 줄이기</button>}
          {now && now.mealStep > 1 && <button type="button" className={s.quiet} disabled={busy} onClick={() => void save(w => ({ ...w, training: { ...w.training!, prescriptions: [...w.training!.prescriptions.filter(p => p.since !== today), { ...now, since: today, mealStep: (now.mealStep - 1) as 1 | 2 }] } }))}>식사 기록 한 단계 줄이기</button>}</div>
        <Goal />
        <div><h3>하루 끼니</h3><div className={s.choices}>{slotOrder.map(slot => <button key={slot} type="button" disabled={busy || (t.slots.length === 1 && t.slots.includes(slot))} aria-pressed={t.slots.includes(slot)}
          onClick={() => edit({ slots: slotOrder.filter(x => (x === slot ? !t.slots.includes(x) : t.slots.includes(x))) })}>{slotNames[slot]}</button>)}</div></div>
        <div><h3>하는 운동</h3><div className={s.choices}>{(Object.keys(habitNames) as Habit[]).map(id => <button key={id} type="button" disabled={busy} aria-pressed={t.habit === id} onClick={() => edit({ habit: id })}>{habitNames[id]}</button>)}</div></div>
      </div>
      <div className={s.stack}>
        <div><h3>행사 신고</h3>{planned.length > 0 && <ul className={s.list}>{planned.map(p => <li key={p.day}><span>{formatDay(p.day)} {p.title}</span>{p.day > today && <button type="button" className={s.quiet} disabled={busy} onClick={() => void save(w => unplan(w, p.day, today))}>취소</button>}</li>)}</ul>}
          {event ? <EventForm close={() => setEvent(false)} /> : <button type="button" className={s.second} onClick={() => setEvent(true)}>신고하기</button>}</div>
        <Snacks t={t} />
        <div><h3>제한</h3>
          <label className={s.check}><input type="checkbox" checked={t.medical} disabled={busy} onChange={e => edit({ medical: e.target.checked })} />의료진 기준이 먼저다 (양과 도착일을 정하지 않는다)</label>
          <label className={s.check}><input type="checkbox" checked={t.noMove} disabled={busy} onChange={e => setNoMove(e.target.checked)} />운동하면 안 된다</label>
          {ws.settings.constraints && <p>적어 둔 기준: {ws.settings.constraints}</p>}</div>
        <div><h3>화면과 알림</h3>
          <label className={s.check}><input type="checkbox" checked={!ws.settings.weightVisible} disabled={busy} onChange={e => void save(w => ({ ...w, settings: { ...w.settings, weightVisible: !e.target.checked } }))} />몸 수치 숨기기</label>
          <p>바닥이 남은 저녁과 복귀하는 아침에만 부른다. <Link to="/notifications">시각 바꾸기</Link></p></div>
      </div>
    </div>
  </section>
}

function withMinutes(ws: Workspace, today: string, minutes: number): Workspace {
  const t = ws.training!
  const now = t.prescriptions.at(-1)
  return now ? { ...ws, training: { ...t, prescriptions: [...t.prescriptions.filter(p => p.since !== today), { ...now, since: today, minutes }] } } : ws
}

function Goal() {
  const { ws, today, busy, save, report } = useHangjeok()
  const { goal } = ws.training!
  const [metric, setMetric] = useState<Metric>(goal.metric)
  const [target, setTarget] = useState(goal.target === null ? '' : String(goal.target))
  function write() {
    try {
      const value = target.trim() ? readNumber(metric, target) : null
      const now = seriesOf(ws, metric).at(-1)?.value
      if (value !== null && now !== undefined && value >= now) throw new Error(`지금(${show(metric, now)})보다 낮은 값을 적어라. 유지라면 비워 둬라.`)
      if (value !== null && now !== undefined && metric === 'weight' && value < now * 0.75) throw new Error('지금 체중의 4분의 1이 넘는 감량은 의료진과 먼저 정하라.')
      void save(w => ({ ...w, training: { ...w.training!, goal: { metric, target: value, since: today } } }))
    } catch (e) { report((e as Error).message) }
  }
  const same = metric === goal.metric && target.trim() === (goal.target === null ? '' : String(goal.target))
  return <div><h3>목표</h3><div className={s.choices}>{(['fat', 'weight', 'waist'] as Metric[]).map(id => <button key={id} type="button" aria-pressed={metric === id} onClick={() => { setMetric(id); setTarget(id === goal.metric && goal.target !== null ? String(goal.target) : '') }}>{metricNames[id]}</button>)}</div>
    <form className={s.inline} onSubmit={e => { e.preventDefault(); write() }}><label>목표 {metricUnits[metric]} (비워도 된다)<input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} /></label><button className={s.second} disabled={busy || same}>바꾸기</button></form>
    {!same && <p>바꾸면 도착일을 오늘부터 다시 센다.</p>}</div>
}

function Snacks({ t }: { t: Training }) {
  const { busy, save } = useHangjeok()
  const [name, setName] = useState('')
  const set = (snacks: string[]) => save(w => ({ ...w, training: { ...w.training!, snacks } }))
  return <div><h3>배고플 때 먹을 것</h3><p>당과 열량이 낮은 것으로 미리 정한다.</p>
    <ul className={s.list}>{t.snacks.map(x => <li key={x}><span>{x}</span>{t.snacks.length > 1 && <button type="button" className={s.quiet} disabled={busy} onClick={() => void set(t.snacks.filter(y => y !== x))}>빼기</button>}</li>)}</ul>
    {t.snacks.length < 8 && <form className={s.inline} onSubmit={async e => { e.preventDefault(); const next = name.trim(); if (next && !t.snacks.includes(next) && await set([...t.snacks, next])) setName('') }}><label>더하기<input value={name} maxLength={20} onChange={e => setName(e.target.value)} /></label><button className={s.second} disabled={busy || !name.trim()}>더하기</button></form>}
  </div>
}
