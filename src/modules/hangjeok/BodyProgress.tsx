import PhotoView from './PhotoView'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { bodyHistory, metricKeys, metrics, saveBodyValues, type BodyMetric, type BodyValues } from './bodyHistory'
import { daysBetween, drillTime, isDay, type BodyPhoto } from './model'
import { photosOf } from './photos'
import { useHangjeok } from './store'
import s from './board.module.css'

const poses = { front: '정면', side: '측면', back: '후면' }
type Pose = NonNullable<BodyPhoto['pose']>
const display = (value: number | undefined) => value == null ? '—' : value.toFixed(1)

function PhotoSlot({ items, day, label }: { items: BodyPhoto[]; day: string; label: string }) {
  const { photos } = useHangjeok()
  const [id, setId] = useState('')
  const photo = items.find(p => p.id === id) ?? items[0]
  const url = photo && photos.urls[photo.path]
  return <div>
    <div className={s.poseFrame}>
      {url ? <PhotoView src={url} alt={`${label} ${day} ${photo.pose ? poses[photo.pose] : '미분류'} 눈바디`} /> : photo ? '사진 준비 중' : '사진 없음'}
    </div>
    {items.length > 1 && <select aria-label={`${label} 사진`} value={photo.id} onChange={e => setId(e.target.value)}>
      {items.map((item, i) => <option key={item.id} value={item.id}>{item.pose ? poses[item.pose] : '미분류'} · {i + 1}</option>)}
    </select>}
  </div>
}

function Trend({ history }: { history: Map<string, BodyValues> }) {
  const [metric, setMetric] = useState<BodyMetric>('weightKg')
  const data = [...history.keys()].sort().flatMap(day => {
    const value = history.get(day)?.[metric]
    return value === undefined ? [] : [{ day, value }]
  }).slice(-8)
  const values = data.map(p => p.value)
  const peak = Math.max(1, ...values)
  const [name, unit] = metrics[metric]
  return <section className={s.history}>
    <label>측정 추이<select value={metric} onChange={e => setMetric(e.target.value as BodyMetric)}>
      {metricKeys.map(k => <option value={k} key={k}>{metrics[k][0]}</option>)}
    </select></label>
    {data.length > 1 ? <>
      <p>최근 {data.length}회 · {name} ({unit})</p>
      <div className={s.bars}>{data.map(({ day, value }) => <div key={day}>
        <small>{display(value)}</small><i style={{ height: 72 * value / peak }} />
        <small>{day.slice(5).replace('-', '/')}</small>
      </div>)}</div>
    </> : <p>측정일이 두 개 이상이면 추이를 볼 수 있어요.</p>}
  </section>
}

export default function BodyProgress() {
  const { ws, today, save, photos, busy } = useHangjeok()
  const [date, setDate] = useState(today)
  const [pose, setPose] = useState<Pose>('front')
  const [filter, setFilter] = useState<Pose | 'all'>('all')
  const [selected, setSelected] = useState<[string, string]>(['', ''])
  const [draft, setDraft] = useState<Partial<Record<BodyMetric, string>>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const visible = ws.settings.weightVisible
  const history = bodyHistory(ws)
  const list = photosOf(ws).filter(p => filter === 'all' || p.pose === filter)
  const photoDays = list.map(p => p.takenAt)
  const dates = [...new Set([...photoDays, ...(filter === 'all' && visible ? history.keys() : [])])].sort()
  const first = dates.includes(selected[0]) ? selected[0] : dates[0]
  const second = dates.includes(selected[1]) ? selected[1] : dates.at(-1)
  const validDate = isDay(date) && date <= today
  const locked = busy || !!photos.progress
  async function submit(time: string) {
    const entries = metricKeys.flatMap(k => draft[k]?.trim() ? [[k, Number(draft[k]!.replace(',', '.'))]] : [])
    if (!entries.length) return
    const values: BodyValues = Object.fromEntries(entries)
    try {
      const next = saveBodyValues(ws, date, today, time, values)
      if (await save(() => next)) {
        setMessage(`${date} 측정값을 저장했어요.`)
        setDraft({})
        setFilter('all')
        const other = dates.filter(d => d < date).at(-1) ?? dates.find(d => d > date) ?? date
        setSelected(other < date ? [other, date] : [date, other])
      }
    } catch (e) { setError((e as Error).message) }
  }
  return <div className={s.pt}>
    <Link className={s.bodyLink} to="/hangjeok/pt">← 셀프 PT</Link>
    <div className={s.summary}><span>BODY CHECK</span><h2>몸의 변화</h2><span>눈바디 · 인바디</span></div>
    <div className={s.cols}>
      <section className={s.panel} aria-label="변화 비교">
        <h3>두 시점 비교</h3>
        <div className={s.choices}>{(['all', 'front', 'side', 'back'] as const).map(k =>
          <button key={k} aria-pressed={filter === k} onClick={() => { setFilter(k); setSelected(['', '']) }}>{k === 'all' ? '전체' : poses[k]}</button>)}</div>
        {first && second ? <>
          <div className={s.compare}>{[first, second].map((day, i) => {
            const label = i ? '비교일' : '기준일'
            return <div key={label}><label>{label}<select value={day} onChange={e => {
              const next = e.target.value
              setSelected(i ? [first, next] : [next, second])
            }}>{dates.map(d => <option key={d} disabled={i ? d < first : d > second}>{d}</option>)}</select></label>
              <PhotoSlot day={day} label={label} items={list.filter(p => p.takenAt === day)} />
            </div>
          })}</div>
          <p>{first === second ? '다른 날짜도 기록하면 변화를 비교할 수 있어요.' : `${daysBetween(first, second)}일간의 변화`}</p>
          {visible && <table className={s.delta}>
            <thead><tr><th>항목</th><th>기준일</th><th>비교일</th><th>변화</th></tr></thead>
            <tbody>{metricKeys.map(key => {
              const a = history.get(first)?.[key], b = history.get(second)?.[key]
              const diff = a === undefined || b === undefined || first === second ? null : Number((b - a).toFixed(1))
              const [name, unit] = metrics[key]
              return <tr key={key}><th>{name} <small>{unit}</small></th><td>{display(a)}</td><td>{display(b)}</td>
                <td>{diff === null ? '—' : `${diff > 0 ? '+' : ''}${display(diff)}${key === 'fatPct' ? '%p' : ''}`}</td></tr>
            })}</tbody>
          </table>}
        </> : <p>비교할 기록이 없어요. 날짜를 고르고 사진이나 측정값을 추가하세요.</p>}
        {visible ? <><p>체중은 날짜별 대표값입니다. 측정하지 않은 항목은 —로 표시해요.</p><Trend history={history} /></> :
          <p>몸 수치 숨김 · <Link to="/hangjeok/setup">준비에서 변경</Link></p>}
      </section>
      <section className={s.panel} aria-label="신체 기록">
        <h3>기록 추가</h3>
        <label className={s.field}>기록 날짜<input type="date" value={date} max={today} disabled={locked} onChange={e => { setDate(e.target.value); setDraft({}); setMessage(''); setError('') }} /></label>
        <div className={s.choices}>{(Object.keys(poses) as Pose[]).map(k =>
          <button key={k} disabled={locked} aria-pressed={pose === k} onClick={() => setPose(k)}>{poses[k]}</button>)}</div>
        <label className={s.file}>＋ {poses[pose]} 사진 추가<input type="file" accept="image/*" disabled={locked || !validDate} onChange={async e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setFilter(pose)
          setSelected(['', ''])
          await photos.add([file], { takenAt: date, pose })
        }} /></label>
        <p>선택한 날짜로 저장해요. 눈바디 사진은 AI에 보내지 않습니다. <Link to="/hangjeok/records">사진 관리</Link></p>
        <form onSubmit={e => { e.preventDefault(); void submit(drillTime(Date.now())) }}>
          <h3>인바디 · 직접 입력</h3>
          <div className={s.measureGrid}>{metricKeys.map(k => {
            const [name, unit] = metrics[k]
            const value = visible ? history.get(date)?.[k] : undefined
            return <label key={k} className={s.field}>{name} ({unit})
              <input inputMode="decimal" maxLength={6} placeholder={value === undefined ? '선택' : display(value)} value={draft[k] ?? ''} disabled={locked}
                onChange={e => { setDraft({ ...draft, [k]: e.target.value }); setMessage(''); setError('') }} />
            </label>
          })}</div>
          <p>입력한 값만 갱신해요. 체중을 입력하면 해당 날짜의 대표 체중이 됩니다.</p>
          <button className={s.main} disabled={locked || !validDate || !Object.values(draft).some(v => v?.trim())}>측정값 저장</button>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
    </div>
  </div>
}
