import { Link } from 'react-router-dom'
import { useState } from 'react'
import { AiError, askAi } from '../../shared/ai'
import { useAuth } from '../../shared/auth/context'
import { addDays, formatDay } from './model'
import { exerciseHistory, summarize, volume } from './performance'
import { useHangjeok } from './store'
import { recordMove, removeMove } from './training'
import { metricNames, metricUnits, seriesOf, show } from './trend'
import s from './board.module.css'

function Coaching({ stats }: { stats: ReturnType<typeof summarize> }) {
  const { status } = useAuth()
  const [answer, setAnswer] = useState<{ review: string; next: string }>()
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  async function review() {
    setWaiting(true)
    setError('')
    try {
      setAnswer(await askAi('hangjeok-report', stats))
    } catch (e) {
      setError(e instanceof AiError && ['daily-limit', 'monthly-limit'].includes(e.reason)
        ? 'AI 한도에 도달했어요. 기록과 통계는 계속 이용할 수 있어요.'
        : '평가를 불러오지 못했어요. 잠시 후 다시 시도하세요.')
    } finally { setWaiting(false) }
  }
  if (answer) return <div role="status"><h3>AI 코치 평가</h3><p>{answer.review}</p><p>{answer.next}</p></div>
  if (status === 'preview' || (!stats.meals && !stats.minutes)) return null
  return <>
    <p>선택한 기간의 식사·운동 집계 숫자만 Anthropic에 보냅니다.</p>
    <button className={s.second} disabled={waiting} onClick={review}>{waiting ? '분석 중…' : 'AI 코치 평가 받기'}</button>
    {error && <p role="alert">{error}</p>}
  </>
}

function Report() {
  const { ws, today } = useHangjeok()
  const [days, setDays] = useState<1 | 7 | 30>(7)
  const stats = summarize(ws.training!, today, days)
  const metric = ws.training!.goal.metric
  const points = ws.settings.weightVisible ? seriesOf(ws, metric).filter(p => p.day >= addDays(today, 1 - days) && p.day <= today) : []
  const latest = points.at(-1)
  const delta = latest && points.length > 1 ? Number((latest.value - points[0].value).toFixed(1)) : null
  return <section className={s.panel} aria-label="기간별 평가">
    <h3>나의 리포트</h3>
    <div className={s.choices}>{([1, 7, 30] as const).map(n =>
      <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n === 1 ? '오늘' : `최근 ${n}일`}</button>)}</div>
    <div className={s.stats}>
      <div>식사 기록<strong>{stats.meals} / {stats.planned}</strong></div>
      <div>운동한 날<strong>{stats.activeDays}일</strong></div>
      <div>운동 시간<strong>{stats.minutes}분</strong></div>
    </div>
    <p>현재 설정한 끼니 기준 · 안 먹음 포함, 간식 제외</p>
    <p>식품군을 표시한 {stats.reviewed}끼 중 단백질 {stats.protein}회 · 채소 {stats.veg}회 · 탄수화물 {stats.carb}회</p>
    <p>{stats.meals < stats.planned ? '다음 식사 때 사진 한 장과 식사량을 남겨 보세요.' : stats.meals > stats.reviewed ? '식사 기록에 함께 먹은 식품군도 표시해 보세요.' : '다음 운동 후 종목과 세트 기록을 비교해 보세요.'}</p>
    {latest && <div className={s.trend}>
      <h3>{metricNames[metric]}{metric === 'weight' && ' 7일 평균'} · {show(metric, latest.value)}</h3>
      <p>{formatDay(latest.day)} 기준{delta !== null && ` · ${formatDay(points[0].day)} 대비 ${delta > 0 ? '+' : ''}${delta}${metricUnits[metric]}`}</p>
    </div>}
    <Coaching key={JSON.stringify(stats)} stats={stats} />
  </section>
}

function Strength() {
  const { ws, today, save, busy } = useHangjeok()
  const t = ws.training!
  const exercises = [...new Set(t.moves.flatMap(m => m.exercise ? [m.exercise] : []))].reverse()
  const [name, setName] = useState(exercises[0] ?? '벤치프레스')
  const [duration, setDuration] = useState('')
  const [rows, setRows] = useState([{ kg: '', reps: '' }])
  const [saved, setSaved] = useState('')
  const exercise = name.trim()
  const history = exerciseHistory(t.moves, exercise).slice(-8)
  const last = history.at(-1)
  const prior = history.at(-2)
  const useReps = history.every(h => h.kg === 0)
  const max = Math.max(1, ...history.map(h => useReps ? h.reps : h.kg))
  const sets = rows.map(row => ({ kg: Number(row.kg), reps: Number(row.reps) }))
  const valid = exercise && rows.every((r, i) => r.kg.trim() && Number.isFinite(sets[i].kg) && sets[i].kg >= 0 && sets[i].kg <= 2000 &&
    Number.isInteger(sets[i].reps) && sets[i].reps >= 1 && sets[i].reps <= 1000)
  const minutes = Number(duration)
  async function submit() {
    if (!valid || !Number.isInteger(minutes) || minutes < 1 || minutes > 600) return
    if (await save(w => recordMove(w, { exercise, day: today, kind: 'strength', minutes, sets }))) {
      setSaved(`${exercise} · ${sets.length}세트 저장 완료. 올라잇!`)
      setDuration('')
      setRows([{ kg: '', reps: '' }])
    }
  }
  return <section className={s.panel} aria-label="근력 운동">
    <h3>근력 운동 기록</h3>
    <label className={s.field}>운동 종목<input list="pt-exercises" maxLength={40} value={name} onChange={e => { setName(e.target.value); setSaved('') }} /></label>
    <datalist id="pt-exercises">{[...new Set([...exercises, '벤치프레스', '스쿼트', '데드리프트', '랫풀다운'])].map(x => <option key={x}>{x}</option>)}</datalist>
    {last && <div className={s.trend}>
      <h3>{exercise} · {useReps ? '총 반복 횟수' : '총 볼륨'}</h3>
      <p>{formatDay(last.day)} · {last.sets.length}세트 · {last.reps}회 · {last.kg.toLocaleString()} kg</p>
      {prior && <p>직전 운동일 대비 {useReps ? `${last.reps - prior.reps}회` : `${Number((last.kg - prior.kg).toFixed(2))} kg`}</p>}
      <div className={s.bars}>{history.map(h => <div key={h.day}>
        <small>{useReps ? h.reps : h.kg}</small>
        <i style={{ height: 56 * (useReps ? h.reps : h.kg) / max }} />
        <small>{h.day.slice(5).replace('-', '/')}</small>
      </div>)}</div>
      <button type="button" className={s.quiet} onClick={() => setRows(last.sets.map(x => ({ kg: String(x.kg), reps: String(x.reps) })))}>최근 운동일 세트 불러오기</button>
    </div>}
    {!t.noMove && <form onSubmit={e => { e.preventDefault(); void submit() }}>
      <p>맨몸 운동은 중량을 0으로 입력하세요.</p>
      {rows.map((row, i) => <div className={s.setRow} key={i}>
        <span>{i + 1}세트</span>
        {(['kg', 'reps'] as const).map(k => <label key={k}>{k === 'kg' ? '중량 kg' : '횟수'}
          <input aria-label={`${i + 1}세트 ${k === 'kg' ? '중량' : '횟수'}`} type="number" inputMode={k === 'kg' ? 'decimal' : 'numeric'}
            required min={k === 'kg' ? 0 : 1} max={k === 'kg' ? 2000 : 1000} step={k === 'kg' ? '0.01' : '1'}
            value={row[k]} onChange={e => setRows(rows.map((r, index) => index === i ? { ...r, [k]: e.target.value } : r))} />
        </label>)}
        <button type="button" className={s.quiet} disabled={rows.length === 1} aria-label={`${i + 1}세트 삭제`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>−</button>
      </div>)}
      <button type="button" className={s.second} disabled={rows.length >= 50} onClick={() => setRows([...rows, { ...rows[rows.length - 1] }])}>＋ 세트 추가</button>
      <label className={s.field}>이 종목에 쓴 시간 (분)<input type="number" required min="1" max="600" inputMode="numeric" value={duration} onChange={e => setDuration(e.target.value)} /></label>
      <p>오늘 운동 시간에 합산됩니다. 같은 시간을 따로 기록할 필요가 없어요.</p>
      <button disabled={!valid || busy || !duration} className={s.main}>운동 저장{valid && ` · ${volume(sets).toLocaleString()} kg`}</button>
    </form>}
    {saved && <p role="status">{saved}</p>}
    {t.moves.filter(m => m.day === today && m.exercise).map(m => <div key={m.id}>{m.exercise} · {m.minutes}분 · {m.sets?.map(x => `${x.kg}kg × ${x.reps}`).join(' / ')}
      <button type="button" className={s.quiet} disabled={busy} onClick={async () => { if (await save(w => removeMove(w, m.id))) setSaved('') }}>지우기</button>
    </div>)}
  </section>
}

export default function SelfPT() {
  const { today } = useHangjeok()
  return <div className={s.pt}>
    <div className={s.summary}><span>SELF PT</span><h2>기록과 성장</h2><span>{formatDay(today)}</span></div>
    <Link className={s.bodyLink} to="/hangjeok/pt/body">눈바디 · 인바디 변화 <span>→</span></Link>
    <div className={s.cols}><Strength key={today} /><Report /></div>
  </div>
}
