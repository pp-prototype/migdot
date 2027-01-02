import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDay } from './model'
import { useHangjeok } from './store'
import { metricNames, metricUnits, seriesOf, show } from './trend'
import { readNumber, type Metric } from './training'
import s from './board.module.css'

export function Goal({ onSaved }: { onSaved?: () => void }) {
  const { ws, today, busy, save, report } = useHangjeok()
  const { goal } = ws.training!
  const [metric, setMetric] = useState<Metric>(goal.metric)
  const [target, setTarget] = useState(goal.target === null ? '' : String(goal.target))
  async function write() {
    try {
      const value = target.trim() ? readNumber(metric, target) : null
      const now = seriesOf(ws, metric).at(-1)?.value
      if (value !== null && now !== undefined && value >= now) throw new Error(`현재 수치(${show(metric, now)})보다 낮게 입력하세요. 유지하려면 비워 두세요.`)
      if (value !== null && now !== undefined && metric === 'weight' && value < now * 0.75) throw new Error('지금 체중의 4분의 1이 넘는 감량은 의료진과 먼저 정하세요.')
      if (await save(w => ({ ...w, training: { ...w.training!, goal: { metric, target: value, since: today } } }))) onSaved?.()
    } catch (e) { report((e as Error).message) }
  }
  const same = metric === goal.metric && target.trim() === (goal.target === null ? '' : String(goal.target))
  return <div><h3>목표</h3><div className={s.choices}>{(['fat', 'weight', 'waist'] as Metric[]).map(id => <button key={id} type="button" aria-pressed={metric === id} onClick={() => { setMetric(id); setTarget(id === goal.metric && goal.target !== null ? String(goal.target) : '') }}>{metricNames[id]}</button>)}</div>
    <form className={s.inline} onSubmit={e => { e.preventDefault(); write() }}><label>목표 {metricUnits[metric]} (유지하려면 비워 두세요)<input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} /></label><button className={s.second} disabled={busy || same}>목표 저장</button></form>
    {!same && <p>목표를 바꾸면 오늘부터 예상 도착일을 다시 계산해요.</p>}</div>
}

export function GoalCard() {
  const { ws, today, busy } = useHangjeok()
  const [editing, setEditing] = useState(false)
  const { metric, target, since } = ws.training!.goal
  const visible = ws.settings.weightVisible
  const points = seriesOf(ws, metric).filter(p => p.day <= today)
  const latest = points.at(-1)
  const start = points.filter(p => p.day <= since).at(-1) ?? points[0]
  const progress = latest && start && target !== null && start.value > target
    ? Math.max(0, Math.min(100, Math.floor(100 * (start.value - latest.value) / (start.value - target))))
    : null
  return <section className={s.goalCard} aria-label="셀프 PT 목표">
    <div className={s.summary}>
      <div className={s.goalRow}>
        <span>셀프 PT · {metricNames[metric]}{metric === 'weight' && ' 7일 평균'}</span>
        <button type="button" aria-expanded={editing} disabled={busy} onClick={() => setEditing(!editing)}>
          {editing ? '취소' : target === null ? '목표 설정' : '목표 수정'}
        </button>
      </div>
      <div className={s.goalRow}>
        <strong>{!visible ? '몸 수치 숨김' : latest ? show(metric, latest.value) : '측정 대기'}</strong>
        <span>{!visible ? null : target === null ? '유지' : `목표 ${show(metric, target)}`}</span>
      </div>
      {progress !== null && <progress aria-label="목표 진행률" value={progress} max={100} />}
      <div className={s.goalRow}>
        <span>{latest ? `${formatDay(latest.day)} 기준` : metric === 'weight' ? '7일 중 3일 이상 체중을 기록하세요.' : '첫 측정값을 기록하세요.'}
          {latest && target !== null && latest.value <= target ? ' · 목표 도달' : progress !== null && ` · ${progress}%`}</span>
        <Link to="/hangjeok/records">기록 보기</Link>
      </div>
    </div>
    {editing && <div className={s.goalEdit}><Goal onSaved={() => setEditing(false)} /></div>}
  </section>
}
