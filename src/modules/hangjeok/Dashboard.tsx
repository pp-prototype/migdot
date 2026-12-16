import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, formatDay, formatDayWithWeekday, kg, phaseLabels, signedKg, type Port } from './model'
import { practice, percent } from './log'
import { latestCheck, readCheck } from './plan'
import PlanWizard, { type PlanStep } from './PlanWizard'
import { upcomingReview } from './review'
import { destinationProgress, seaStatus } from './status'
import { directionLabels, directionOf, trendOf } from './trend'
import { currentPort } from './voyage'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** The deck's dashboard: the goal across the top, then whether it is cruising, the trend and the week. */
export default function Dashboard() {
  const { ws, today } = useHangjeok()
  const [planning, setPlanning] = useState<PlanStep | null>(null)
  const destination = ws.settings.destination
  const visible = ws.settings.weightVisible
  const status = seaStatus(ws, today)
  const trend = trendOf(ws, today)
  const week = practice(ws, addDays(today, -6), today)
  const progress = destinationProgress(ws, today)
  const port = currentPort(ws)
  const check = latestCheck(ws)
  const reading = readCheck(check)

  return <section className={styles.dashboard} aria-label="항해 대시보드">
    <div className={styles.goalTile} role="group" aria-label="목표">
      <div className={styles.goalMain}>
        <p className={styles.tileLabel}>목표 · {phaseLabels[ws.settings.phase]}</p>
        {destination
          ? <>
            <p className={styles.goalTitle}>{destination.title}</p>
            <p className={styles.tileNote}>{[destination.targetKg !== null && visible ? `목표 ${kg(destination.targetKg)}` : '', destination.note].filter(Boolean).join(' · ') || '기항지를 하나씩 지나 도착합니다'}</p>
          </>
          : <>
            <p className={styles.goalTitle}>아직 목표가 없어요</p>
            <p className={styles.tileNote}>목적지 하나, 거쳐 갈 기항지 몇 곳, 가벼운 점검까지 네 단계면 됩니다.</p>
          </>}
        <div className={styles.row}>
          <button type="button" className={destination ? styles.deckButton : styles.deckPrimary} aria-expanded={planning !== null} onClick={() => setPlanning(planning === null ? 0 : null)}>{destination ? '항로 설계 고치기' : '목표 만들기'}</button>
        </div>
      </div>

      <div className={styles.goalRoute}>
        <p className={styles.tileLabel}>기항지</p>
        <RouteTrack ports={ws.ports} current={port} />
        {progress !== null && visible && <div className={styles.progress} role="img" aria-label={`기준점에서 목적지까지 ${Math.round(progress * 100)}%`}>
          <span style={{ width: `${progress * 100}%` }} /><b>목적지까지 {Math.round(progress * 100)}%</b>
        </div>}
      </div>

      <div className={styles.goalCheck} data-state={reading.state}>
        <p className={styles.tileLabel}>지속 가능성{check ? ` · ${formatDay(check.day)} 점검` : ''}</p>
        <p className={styles.tileTitle}>{reading.title}</p>
        <p className={styles.tileNote}>{reading.tips[0] ?? (reading.state === 'steady' ? '지금 항로를 이어 가도 괜찮아 보여요' : '여섯 문항, 1분이면 끝나요')}</p>
        {reading.tips.length > 1 && <p className={styles.tileNote}>외 {reading.tips.length - 1}곳</p>}
        <div className={styles.row}>
          <button type="button" className={styles.deckButton} onClick={() => setPlanning(2)}>{check ? '다시 점검' : '점검하기'}</button>
        </div>
      </div>
    </div>

    {planning !== null && <PlanWizard key={planning} start={planning} onDone={() => setPlanning(null)} />}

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
  </section>
}

/** Ports as named stops on one line, ending in the destination flag. */
function RouteTrack({ ports, current }: { ports: Port[]; current: Port | null }) {
  if (!ports.length) return <p className={styles.tileNote}>아직 기항지가 없어요 · 목표를 만들 때 고를 수 있어요</p>
  const reached = ports.filter(p => p.status === 'reached').length
  return <div className={styles.track}>
    <ol aria-label={`기항지 ${ports.length}곳 중 ${reached}곳 도착`}>
      {ports.map((p, i) => <li key={p.id} data-status={p.status} data-current={p === current}>
        <span className={styles.trackDot} aria-hidden="true" />
        <span className={styles.trackName}>{p.title}</span>
        <span className={styles.srOnly}>기항지 {i + 1} {p.status === 'reached' ? '도착' : p === current ? '지금 향하는 곳' : p.status === 'held' ? '보류' : '예정'}</span>
      </li>)}
      <li data-flag="true" aria-hidden="true"><span className={styles.trackDot} /><span className={styles.trackName}>목적지</span></li>
    </ol>
    <p className={styles.tileNote}>{current ? <>지금 <Link to="/hangjeok/voyage">{current.title}</Link>(으)로 · </> : ''}도착 {reached} / {ports.length}</p>
  </div>
}

/** Before setup: what to do, and the empty berths the dashboard will fill after setting out. */
export function Departure() {
  return <section className={styles.dashboard} aria-label="출항 준비 안내">
    <div className={styles.departure}>
      <p className={styles.tileLabel}>출항 준비 · 1분이면 돼요</p>
      <p className={styles.goalTitle}>약속을 고르고 출항하면 항해 대시보드가 열려요</p>
      <ol className={styles.departureSteps}>
        <li><a href="#prep-rules"><b>1</b><span>작은 약속 고르기<small>필수 · 예시를 그대로 써도 돼요</small></span></a></li>
        <li><a href="#prep-review"><b>2</b><span>항해 회의 요일 정하기<small>필수 · 기본은 일요일</small></span></a></li>
        <li><a href="#prep-more"><b>3</b><span>나침반과 첫 기항지<small>선택 · 나중에 해도 돼요</small></span></a></li>
      </ol>
      <div className={styles.row}><a className={styles.deckPrimary} href="#prep-rules">출항 준비 시작</a></div>
    </div>
    <div className={styles.berths} aria-label="출항 후 열리는 칸" role="group">
      {['목표 · 기항지 · 지속 가능성', '항해 상태', '7일 평균 흐름', '이번 주 약속'].map((name, i) => <div key={name} className={styles.berth} data-wide={i === 0}>
        <span>{name}</span><small>출항 후 열림</small>
      </div>)}
    </div>
  </section>
}
