import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, daysBetween, formatDay, formatDayWithWeekday, kg, phaseLabels, signedKg } from './model'
import { practice, percent } from './log'
import { confirmReturn, dismissReturn, pendingReturns, triggerLabels } from './returns'
import { reviewDue, upcomingReview } from './review'
import { directionLabels, directionOf, trendNote, trendOf } from './trend'
import { checkStateLabels, currentPort, evaluatePort } from './voyage'
import { LogEntries, ModeSwitch } from './parts'
import { useHangjeok } from './store'
import WakeChart from './WakeChart'
import styles from './hangjeok.module.css'

/** 선교: where the voyage stands, today's small promises, the way back, and the long trend last. */
export default function BridgeView() {
  const { ws, today, save, busy, openReturn } = useHangjeok()
  const [showCompass, setShowCompass] = useState(false)
  const port = currentPort(ws)
  const portNo = port ? ws.ports.indexOf(port) + 1 : 0
  const evaluation = port ? evaluatePort(ws, port, today) : null
  const trend = trendOf(ws, today)
  const week = practice(ws, addDays(today, -6), today)
  const pending = pendingReturns(ws)
  const visible = ws.settings.weightVisible

  return <div className={styles.stack}>
    {reviewDue(ws, today) && <p className={styles.notice}>오늘은 주간 항해 회의 날입니다. <Link className={styles.textLink} to="/hangjeok/review">회의 열기</Link></p>}

    <div className={styles.bridgeGrid}>
      <div className={styles.stack} style={{ gap: 20 }}>
        <section className={styles.portCard} aria-label="지금 항로">
          {port ? <>
            <p className={styles.eyebrow}>기항지 {String(portNo).padStart(2, '0')} · {phaseLabels[ws.settings.phase]}</p>
            <h2>{port.title}</h2>
            {port.note && <p className={styles.muted}>{port.note}</p>}
            <p className={styles.meta}>출항 {Math.max(0, daysBetween(port.since, today)) + 1}일째 · 다음 항해 회의 {formatDayWithWeekday(upcomingReview(ws, today))}</p>
            {evaluation && evaluation.checks.length > 0 && <ul className={styles.checks}>
              {evaluation.checks.map(c => <li key={c.label}><b>{checkStateLabels[c.state]}</b>{visible ? c.label : c.blindLabel}{visible || !c.detail.includes('kg') ? ` · ${c.detail}` : ''}</li>)}
            </ul>}
            {evaluation?.state === 'ready' && <Link to="/hangjeok/voyage">도착 조건을 채웠어요 · 항로에서 확인하기</Link>}
          </> : <>
            <p className={styles.eyebrow}>{phaseLabels[ws.settings.phase]}</p>
            <h2>정해 둔 기항지가 없습니다</h2>
            <p className={styles.meta}>다음 항해 회의 {formatDayWithWeekday(upcomingReview(ws, today))}</p>
            <Link to="/hangjeok/voyage">기항지 정하기</Link>
          </>}
        </section>

        <section className={styles.section} aria-labelledby="bridge-today">
          <div className={styles.sectionHead}>
            <h2 id="bridge-today">오늘 일지 · {formatDay(today)}</h2>
            <Link className={styles.textLink} to="/hangjeok/log">지난 날 고치기</Link>
          </div>
          <ModeSwitch day={today} />
          <LogEntries day={today} />
        </section>
      </div>

      <div className={styles.stack} style={{ gap: 20 }}>
        <div className={styles.quick}>
          <button type="button" onClick={openReturn}><strong>항로 복귀</strong><span>과식·운동 누락·불안·피로</span></button>
          <button type="button" aria-expanded={showCompass} onClick={() => setShowCompass(!showCompass)}><strong>나침반</strong><span>내가 이 항해를 하는 이유</span></button>
        </div>
        {showCompass && (ws.purpose.content
          ? <p className={styles.compass}>{ws.purpose.content}</p>
          : <p className={styles.muted}>아직 적은 이유가 없습니다. <Link className={styles.textLink} to="/hangjeok/settings">설정에서 적기</Link></p>)}

        {pending.length > 0 && <section className={styles.section} aria-labelledby="bridge-returns">
          <div className={styles.sectionHead}><h2 id="bridge-returns">돌아가는 중</h2></div>
          <ul className={styles.arrivals}>
            {pending.map(r => <li key={r.id} style={{ display: 'grid', gap: 8 }}>
              <div><p>{r.nextAction || triggerLabels[r.trigger]}</p><p className={styles.meta}>{formatDay(r.openedAt)} · {triggerLabels[r.trigger]}</p></div>
              <div className={styles.row}>
                <button type="button" className={styles.primary} disabled={busy || r.status !== 'planned'} onClick={() => void save(confirmReturn(ws, r.id, today))}>돌아왔어요</button>
                <button type="button" className={styles.quiet} disabled={busy} onClick={() => void save(dismissReturn(ws, r.id))}>접기</button>
              </div>
            </li>)}
          </ul>
        </section>}

        <section className={styles.section} aria-labelledby="bridge-wake">
          <div className={styles.sectionHead}>
            <h2 id="bridge-wake">최근 항적</h2>
            <Link className={styles.textLink} to="/hangjeok/chart">항적도 크게 보기</Link>
          </div>
          <dl className={styles.stats}>
            <div><dt>7일 평균</dt><dd>{trend.current.avg === null ? '판단 유보' : visible ? kg(trend.current.avg) : directionLabels[directionOf(trend.delta)]}<small>측정 {trend.current.days}일</small></dd></div>
            <div><dt>지난주 대비</dt><dd>{trend.delta === null ? '비교 유보' : visible ? signedKg(trend.delta) : directionLabels[directionOf(trend.delta)]}</dd></div>
            <div><dt>이번 주 약속</dt><dd>{percent(week.rate)}<small>기록 {week.recorded} / {week.applicable}</small></dd></div>
          </dl>
          <WakeChart ws={ws} from={addDays(today, -27)} to={today} height={200} showValues={visible} showPoints={ws.settings.showDailyPoints} band={port?.criteria} label="최근 4주 항적도" />
          <p className={styles.meta}>{trendNote(trend)}</p>
        </section>
      </div>
    </div>
  </div>
}
