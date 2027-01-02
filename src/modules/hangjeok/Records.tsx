import PhotoView from './PhotoView'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { addDays, drillTime, formatDay, josa } from './model'
import { useHangjeok } from './store'
import MealReview from './MealReview'
import { Marks } from './TodayBoard'
import { MEAL_PHOTO_DAYS, photosOf } from './photos'
import { actualPace, aimOf, dailyValues, measuredArrival, metricNames, metricUnits, milestonesOf, readableAim, seriesOf, show } from './trend'
import { amountNames, foodNames, fullnessNames, hungerBand, keptCount, readNumber, recordBody, recordWeight, slotNames, weekMarks, type Metric } from './training'
import s from './board.module.css'

export default function Records() {
  const { ws, today } = useHangjeok()
  const t = ws.training!
  const weeks = [0, 1, 2, 3].map(back => weekMarks(t, today, back)).filter(marks => marks[6].day >= t.enlistedAt)
  const band = hungerBand(t)
  const passed = t.hungers.filter(h => h.outcome === 'passed').length
  return <section className={s.board} aria-labelledby="records-title">
    <div className={s.head}><h2 id="records-title">기록</h2><span>{formatDay(t.enlistedAt)}부터</span></div>
    <Line />
    <div className={s.cols}>
      <div className={s.stack}>
        <div><h3>지난 4주</h3><div className={s.weeks}>{weeks.map(marks => <div key={marks[0].day}><span>{formatDay(marks[0].day)}부터</span><Marks marks={marks} today={today} /><b>{keptCount(marks)}일</b></div>)}</div>
          <p>✓ 지킴, ○ 조정해서 지킴, △ 신고한 날, × 놓침</p></div>
        <Meals />
      </div>
      <div className={s.stack}>
        <Measure />
        <div><h3>배고픔</h3>{t.hungers.length ? <p>{t.hungers.length}번 눌렀고 {passed}번은 그냥 지나갔다. {band ? `${band}에 가장 잦다.` : '네 번이 쌓이면 잦은 시간을 알려 준다.'}</p> : <p>배고플 때 ‘배고파’를 누르면 잦은 시간이 쌓인다.</p>}</div>
        <Photos />
      </div>
    </div>
  </section>
}

/** The metric's line with its milestones: measured line, target, and the marks already reached. */
function Line() {
  const { ws, today } = useHangjeok()
  const t = ws.training!
  const metric = t.goal.metric
  const aim = aimOf(ws, today)
  const all = seriesOf(ws, metric)
  const from = addDays(today, -83)
  const points = all.filter(p => p.day >= from)
  const visible = ws.settings.weightVisible
  if (points.length < 2) return <p className={s.empty}>{josa(metricNames[metric], '을', '를')} {metric === 'weight' ? '일주일에 사흘 이상' : '두 번 이상'} 재면 여기에 선이 그어진다.</p>
  const marks = aim ? milestonesOf(ws, aim) : []
  const next = marks.find(m => !m.reached)
  const values = [...points.map(p => p.value), ...(next ? [next.value] : [])]
  const low = Math.min(...values), high = Math.max(...values), pad = Math.max(0.3, (high - low) * 0.15)
  const W = 1000, H = 260
  const start = Date.parse(points[0].day), span = Math.max(1, Date.parse(today) - start)
  const x = (day: string) => 16 + ((Date.parse(day) - start) / span) * (W - 32)
  const y = (value: number) => 20 + ((high + pad - value) / (high - low + pad * 2)) * (H - 40)
  const reached = marks.filter(m => m.reached && m.reached >= points[0].day)
  const pace = actualPace(ws, metric, today)
  const measured = aim ? measuredArrival(ws, aim, today) : null
  const label = `${metricNames[metric]}${metric === 'weight' ? ' 7일 평균' : ''}`
  return <div className={s.line}>
    <div className={s.lineHead}><h3>{label}</h3>{visible && <strong>{show(metric, points.at(-1)!.value)}</strong>}</div>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={visible ? `${label}, ${formatDay(points[0].day)} ${show(metric, points[0].value)}에서 ${show(metric, points.at(-1)!.value)}` : `${label}의 흐름`}>
      {next && <line x1="0" x2={W} y1={y(next.value)} y2={y(next.value)} className={s.nextMark} />}
      <polyline points={points.map(p => `${x(p.day)},${y(p.value)}`).join(' ')} />
      {reached.map(m => <line key={m.step} x1={x(m.reached!)} x2={x(m.reached!)} y1={y(m.value) - 34} y2={y(m.value)} className={s.flag} />)}
    </svg>
    <div className={s.axis}><span>{formatDay(points[0].day)}</span><span>오늘</span></div>
    {aim && <ul className={s.milestones} aria-label="이정표">{marks.map(m => <li key={m.step} data-reached={m.reached ? true : undefined}><span className={s.hand}>{visible ? show(metric, m.value) : `${m.step} / 4`}</span><small>{m.reached ? `${formatDay(m.reached)} 통과` : m === next ? '다음 이정표' : ''}</small></li>)}</ul>}
    {aim && <p>도착 예정 <strong>{formatDay(aim.arrival)}</strong>. {readableAim(aim)} {visible && `계획은 일주일에 ${show(metric, aim.pace)}, `}{pace === null ? '실제 속도는 2주 넘게 재야 나온다.' : visible ? `최근 4주 실제는 ${pace > 0 ? '+' : '−'}${Math.abs(pace).toFixed(1)}${metricUnits[metric]}다.` : ''} {pace !== null && (measured ? `지금 속도면 ${formatDay(measured)}이다.` : '지금 선은 아직 내려가지 않는다.')}</p>}
  </div>
}

function Measure() {
  const { ws, today, busy, save, report } = useHangjeok()
  const [metric, setMetric] = useState<Metric>(ws.training!.goal.metric)
  const [text, setText] = useState('')
  async function write() {
    let value: number
    try { value = readNumber(metric, text) } catch (e) { report((e as Error).message); return }
    const ok = await save(w => (metric === 'weight' ? recordWeight(w, today, drillTime(Date.now()), value) : recordBody(w, today, metric === 'fat' ? { fatKg: value } : { waistCm: value })))
    if (ok) setText('')
  }
  const weights = [...dailyValues(ws.measurements)].slice(-5).reverse()
  const body = ws.training!.body.slice(-5).reverse()
  return <div><h3>재서 적기</h3>
    <div className={s.choices}>{(['fat', 'weight', 'waist'] as Metric[]).map(id => <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>{metricNames[id]}</button>)}</div>
    <form className={s.inline} onSubmit={e => { e.preventDefault(); void write() }}><label>{metricNames[metric]} ({metricUnits[metric]})<input inputMode="decimal" value={text} onChange={e => setText(e.target.value)} /></label><button className={s.second} disabled={busy || !text.trim()}>적기</button></form>
    {ws.settings.weightVisible && <ul className={s.list}>
      {metric === 'weight' ? weights.map(([day, value]) => <li key={day}><span>{formatDay(day)}</span><span>{value.toFixed(1)}kg</span></li>)
        : body.flatMap(b => { const v = metric === 'fat' ? b.fatKg : b.waistCm; return v === null ? [] : [<li key={b.id}><span>{formatDay(b.day)}</span><span>{show(metric, v)}</span></li>] })}</ul>}
  </div>
}

function Meals() {
  const { ws, today, photos } = useHangjeok()
  const [all, setAll] = useState(false)
  const shown = Array.from({ length: all ? MEAL_PHOTO_DAYS : 5 }, (_, i) => addDays(today, -i))
    .map(day => ({ day, meals: ws.training!.meals.filter(m => m.day === day).sort((a, b) => a.time.localeCompare(b.time)) })).filter(d => d.meals.length)
  return <div><h3>먹은 것</h3>
    {shown.length ? <ul className={s.meals}>{shown.map(({ day, meals }) => <li key={day}><span>{formatDay(day)}</span><div>{meals.map(m => <figure key={m.id} data-amount={m.amount}>
      {m.photo && photos.urls[m.photo] && <PhotoView src={photos.urls[m.photo]} alt={`${formatDay(day)} ${slotNames[m.slot]}`} />}
      <figcaption>{slotNames[m.slot]} {amountNames[m.amount]}{m.dishes && <span> · {m.dishes}</span>}{m.fullness ? `, ${fullnessNames[m.fullness]}` : ''}{m.foods?.length ? `, ${m.foods.map(f => foodNames[f]).join(' ')}` : ''}</figcaption></figure>)}</div></li>)}</ul> : <p>아직 적은 끼니가 없다.</p>}
    {shown.some(row => row.meals.some(m => m.photo)) && <details className={s.reviewHistory}>
      <summary>식단 사진 검토</summary>
      {shown.map(({ day, meals }) => meals.some(m => m.photo) && <div key={day}>
        <h3>{formatDay(day)}</h3>
        {meals.filter(m => m.photo).map(m => <MealReview key={m.id} meal={m} />)}
      </div>)}
    </details>}
    {!all && <button type="button" className={s.quiet} onClick={() => setAll(true)}>3주 모두 보기</button>}
  </div>
}

function Photos() {
  const { ws, busy, photos } = useHangjeok()
  const [confirm, setConfirm] = useState<string | null>(null)
  const list = photosOf(ws)
  return <div><h3>몸 사진</h3><Link className={s.bodyLink} to="/hangjeok/pt/body">눈바디 · 인바디 변화 <span>→</span></Link>
    <label className={s.file}>사진 더하기<input type="file" accept="image/*" multiple disabled={busy || !!photos.progress} onChange={e => { void photos.add([...(e.target.files ?? [])]); e.target.value = '' }} /></label>
    {list.length > 0 && <ul className={s.photos}>{list.map(p => <li key={p.id}>{photos.urls[p.path] ? <PhotoView src={photos.urls[p.path]} alt={`${formatDay(p.takenAt)}${p.note ? ` ${p.note}` : ' 사진'}`} /> : <span className={s.blank} />}
      <span>{formatDay(p.takenAt)}</span>{confirm === p.id ? <button type="button" className={s.quiet} disabled={busy} onClick={() => void photos.remove(p.id)}>정말 지우기</button> : <button type="button" className={s.quiet} onClick={() => setConfirm(p.id)}>지우기</button>}</li>)}</ul>}
  </div>
}
