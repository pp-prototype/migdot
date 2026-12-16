import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, formatDayWithWeekday, kg, phaseLabels, signedKg, type Port } from './model'
import { practice, percent } from './log'
import { upcomingReview } from './review'
import { destinationProgress, seaStatus, setDestination } from './status'
import { directionLabels, directionOf, trendOf } from './trend'
import { currentPort } from './voyage'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** The deck's dashboard: where the voyage is headed, whether it is cruising, the trend and the week. */
export default function Dashboard() {
  const { ws, today } = useHangjeok()
  const [editing, setEditing] = useState(false)
  const destination = ws.settings.destination
  const visible = ws.settings.weightVisible
  const status = seaStatus(ws, today)
  const trend = trendOf(ws, today)
  const week = practice(ws, addDays(today, -6), today)
  const progress = destinationProgress(ws, today)
  const port = currentPort(ws)

  return <section className={styles.dashboard} aria-label="항해 대시보드">
    <div className={`${styles.tile} ${styles.destinationTile}`} aria-label="목적지" role="group">
      <div className={styles.spread}>
        <p className={styles.tileLabel}>목적지 · {phaseLabels[ws.settings.phase]}</p>
        <button type="button" className={styles.deckButton} aria-expanded={editing} onClick={() => setEditing(!editing)}>{destination ? '목표 고치기' : '목표 설정'}</button>
      </div>
      {destination
        ? <>
          <p className={styles.tileTitle}>{destination.title}</p>
          <p className={styles.tileNote}>{[destination.targetKg !== null && visible ? `목표 ${kg(destination.targetKg)}` : '', destination.note].filter(Boolean).join(' · ') || '기항지를 하나씩 지나 도착합니다'}</p>
        </>
        : <>
          <p className={styles.tileTitle}>아직 목적지가 없어요</p>
          <p className={styles.tileNote}>체중 목표가 없어도 됩니다. 원하는 생활을 적어 보세요.</p>
        </>}
      <RouteTrack ports={ws.ports} current={port} />
      {progress !== null && visible && <div className={styles.progress} role="img" aria-label={`기준점에서 목적지까지 ${Math.round(progress * 100)}%`}>
        <span style={{ width: `${progress * 100}%` }} /><b>{Math.round(progress * 100)}%</b>
      </div>}
    </div>

    <div className={`${styles.tile} ${styles.statusTile}`} data-state={status.state} role="group" aria-label="항해 상태">
      <p className={styles.tileLabel}>항해 상태</p>
      <p className={styles.tileTitle}><span className={styles.stateDot} aria-hidden="true" />{status.title}</p>
      <p className={styles.tileNote}>{status.detail}</p>
    </div>

    <div className={styles.tile} role="group" aria-label="체중 흐름">
      <p className={styles.tileLabel}>7일 평균 흐름</p>
      <p className={styles.tileValue}>{trend.current.avg === null ? '판단 유보' : visible ? kg(trend.current.avg) : directionLabels[directionOf(trend.delta)]}</p>
      <p className={styles.tileNote}>{trend.delta === null ? `측정 ${trend.current.days}일 · 비교 유보` : visible ? `지난주보다 ${signedKg(trend.delta)}` : `측정 ${trend.current.days}일`}</p>
    </div>

    <div className={styles.tile} role="group" aria-label="이번 주">
      <p className={styles.tileLabel}>이번 주 약속</p>
      <p className={styles.tileValue}>{percent(week.rate)}</p>
      <p className={styles.tileNote}>기록 {week.recorded} / {week.applicable} · 항해 회의 {formatDayWithWeekday(upcomingReview(ws, today)).replace(/요일$/, '')}</p>
    </div>

    {editing && <DestinationForm onDone={() => setEditing(false)} />}
  </section>
}

/** Ports as stops on one line, ending in the destination flag. */
function RouteTrack({ ports, current }: { ports: Port[]; current: Port | null }) {
  if (!ports.length) return <p className={styles.tileNote}><Link to="/hangjeok/voyage">기항지 정하기</Link></p>
  const reached = ports.filter(p => p.status === 'reached').length
  return <div className={styles.track}>
    <ol aria-label={`기항지 ${ports.length}곳 중 ${reached}곳 도착`}>
      {ports.map((p, i) => <li key={p.id} data-status={p.status} data-current={p === current} title={p.title}>
        <span className={styles.srOnly}>기항지 {i + 1} {p.title} {p.status === 'reached' ? '도착' : p === current ? '지금 향하는 곳' : p.status === 'held' ? '보류' : '예정'}</span>
      </li>)}
      <li data-flag="true" aria-hidden="true" />
    </ol>
    <p className={styles.tileNote}>{current ? <>지금 <Link to="/hangjeok/voyage">{current.title}</Link>(으)로 · </> : ''}도착 {reached} / {ports.length}</p>
  </div>
}

function DestinationForm({ onDone }: { onDone: () => void }) {
  const { ws, save, busy } = useHangjeok()
  const d = ws.settings.destination
  const [title, setTitle] = useState(d?.title ?? '')
  const [target, setTarget] = useState(d?.targetKg == null ? '' : String(d.targetKg))
  const [note, setNote] = useState(d?.note ?? '')
  const [error, setError] = useState('')
  async function submit() {
    setError('')
    try {
      if (await save(setDestination(ws, { title, targetKg: target.trim() === '' ? null : Number(target), note }))) onDone()
    } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }
  return <form className={styles.deckForm} aria-label="목적지 설정" onSubmit={event => { event.preventDefault(); void submit() }}>
    <div className={styles.fields}>
      <label className={styles.field}><span>목적지</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 가벼워진 일상" /></label>
      <label className={styles.field}><span>목표 체중 kg (선택)</span><input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} placeholder="예: 90" /></label>
      <label className={styles.field}><span>메모 (선택)</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="예: 숨차지 않게 계단 오르기" /></label>
    </div>
    <p className={styles.meta}>목표 체중은 내가 정한 계획입니다. 건강상 제약이 있으면 의료진과 정한 범위를 따르세요.</p>
    {error && <p className={styles.alert} role="alert">{error}</p>}
    <div className={styles.row}>
      <button type="submit" className={styles.primary} disabled={busy}>목적지 저장</button>
      <button type="button" className={styles.button} onClick={onDone}>취소</button>
    </div>
  </form>
}
