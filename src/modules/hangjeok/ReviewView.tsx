import { useState } from 'react'
import { Link } from 'react-router-dom'
import { decisionHints, decisionLabels, formatDay, formatDayWithWeekday, kg, signedKg, type ReviewDecision, type ReviewSnapshot } from './model'
import { percent } from './log'
import { reviewDue, reviewedOn, reviewRange, saveReview, snapshotNotes, upcomingReview, weekSnapshot } from './review'
import { directionLabels, directionOf } from './trend'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** 주간 항해 회의: not a report card, a decision about next week. */
export default function ReviewView() {
  const { ws, today, save, busy } = useHangjeok()
  const [decision, setDecision] = useState<ReviewDecision>('keep')
  const [note, setNote] = useState('')
  const [early, setEarly] = useState(false)
  const [error, setError] = useState('')
  const due = reviewDue(ws, today)
  const done = reviewedOn(ws, today)
  const open = !done && (due || early)
  const snapshot = weekSnapshot(ws, today)
  const { start } = reviewRange(today)

  async function submit() {
    setError('')
    try { if (await save(saveReview(ws, today, decision, note, today))) { setNote(''); setEarly(false) } } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }

  return <div className={styles.columns}>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="review-week">
        <div className={styles.sectionHead}>
          <h2 id="review-week">이번 주 항해 · {formatDay(start)} ~ {formatDay(today)}</h2>
          {!due && !done && <span className={styles.meta}>다음 항해 회의 {formatDayWithWeekday(upcomingReview(ws, today))}</span>}
        </div>
        <Summary s={snapshot} visible={ws.settings.weightVisible} />
      </section>

      {done && <p className={styles.notice}>오늘 항해 회의를 마쳤습니다 · {decisionLabels[done.decision]}</p>}
      {!open && !done && <div className={styles.row}>
        <button type="button" className={styles.button} onClick={() => setEarly(true)}>오늘 미리 회의하기</button>
        <span className={styles.meta}>정해 둔 요일이 아니어도 지금 결정할 수 있습니다.</span>
      </div>}
      {open && <section className={styles.section} aria-labelledby="review-decision">
        <div className={styles.sectionHead}><h2 id="review-decision">다음 주 항로</h2></div>
        <fieldset className={styles.choices} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.srOnly}>결정</legend>
          {(Object.keys(decisionLabels) as ReviewDecision[]).map(d => <label key={d} className={styles.choice}>
            <input type="radio" name="decision" checked={decision === d} onChange={() => setDecision(d)} />
            <span><strong>{decisionLabels[d]}</strong><span className={styles.meta}>{decisionHints[d]}</span></span>
          </label>)}
        </fieldset>
        {decision === 'revise' && <p className={styles.meta}>저장한 뒤 <Link className={styles.textLink} to="/hangjeok/voyage">항로</Link>나 <Link className={styles.textLink} to="/hangjeok/settings#rules">약속</Link>에서 고쳐 주세요. 자동으로 바꾸지 않습니다.</p>}
        <label className={styles.field}><span>메모 (선택)</span><textarea value={note} onChange={e => setNote(e.target.value)} placeholder="예: 외식이 많았던 주. 식사 만족도는 괜찮았다." /></label>
        {error && <p className={styles.alert} role="alert">{error}</p>}
        <div><button type="button" className={styles.primary} disabled={busy} onClick={() => void submit()}>회의 기록 저장</button></div>
      </section>}
    </div>
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="review-past">
        <div className={styles.sectionHead}><h2 id="review-past">지난 항해 회의</h2></div>
        {ws.reviews.length
          ? <ul className={styles.arrivals}>{[...ws.reviews].reverse().map(r => <li key={r.id} style={{ display: 'grid', gap: 4 }}>
            <p><span className={styles.value}>{formatDay(r.start)} ~ {formatDay(r.end)}</span> · <strong>{decisionLabels[r.decision]}</strong></p>
            <p className={styles.meta}>약속 {percent(r.snapshot.recorded ? r.snapshot.completed / r.snapshot.recorded : null)} · 7일 평균 {r.snapshot.avg === null ? '판단 유보' : ws.settings.weightVisible ? kg(r.snapshot.avg) : directionLabels[directionOf(r.snapshot.delta)]}</p>
            {r.note && <p className={styles.muted}>{r.note}</p>}
          </li>)}</ul>
          : <p className={styles.muted}>아직 기록한 항해 회의가 없습니다.</p>}
      </section>
    </div>
  </div>
}

function Summary({ s, visible }: { s: ReviewSnapshot; visible: boolean }) {
  const weight = (v: number | null) => (v === null ? '판단 유보' : visible ? kg(v) : '숨김')
  return <>
    <dl className={styles.stats}>
      <div><dt>이번 주 7일 평균</dt><dd>{weight(s.avg)}<small>측정 {s.measuredDays}일</small></dd></div>
      <div><dt>지난주 7일 평균</dt><dd>{weight(s.previousAvg)}</dd></div>
      <div><dt>흐름</dt><dd>{s.delta === null ? '비교 유보' : visible ? signedKg(s.delta) : directionLabels[directionOf(s.delta)]}</dd></div>
      <div><dt>지킨 약속</dt><dd>{percent(s.recorded ? s.completed / s.recorded : null)}<small>일부 {s.partial} · 미기록 {s.unlogged}</small></dd></div>
      <div><dt>항로 복귀</dt><dd>{s.returns}<small>번 꺼냄</small></dd></div>
    </dl>
    {snapshotNotes(s).map(n => <p key={n} className={styles.meta}>{n}</p>)}
  </>
}
