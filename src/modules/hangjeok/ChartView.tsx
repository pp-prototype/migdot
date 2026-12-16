import { useState } from 'react'
import { addDays, formatDay, kg, signedKg, type Day } from './model'
import { averageLine, dailyValues, directionLabels, directionOf, trendNote, trendOf } from './trend'
import { currentPort } from './voyage'
import { useHangjeok } from './store'
import WakeChart from './WakeChart'
import styles from './hangjeok.module.css'

const ranges = [{ id: '4w', label: '4주', days: 28 }, { id: '12w', label: '12주', days: 84 }, { id: 'all', label: '전체', days: 0 }] as const

/** 항적도: the long trend first. Daily dots can be switched off in settings. */
export default function ChartView() {
  const { ws, today } = useHangjeok()
  const [range, setRange] = useState<(typeof ranges)[number]['id']>('all')
  const [table, setTable] = useState(false)
  const values = dailyValues(ws.measurements)
  const first = [...values.keys()][0] ?? today
  const days = ranges.find(r => r.id === range)!.days
  const from: Day = days ? addDays(today, -(days - 1)) : first < today ? first : addDays(today, -27)
  const trend = trendOf(ws, today)
  const visible = ws.settings.weightVisible
  const rows = averageLine(values, from, today).filter(p => values.has(p.day)).reverse()

  return <div className={styles.stack}>
    <section className={styles.section} aria-labelledby="chart-title">
      <div className={styles.sectionHead}>
        <h2 id="chart-title">항적도</h2>
        <div className={styles.segments} role="radiogroup" aria-label="기간">
          {ranges.map(r => <label key={r.id}><input type="radio" name="range" checked={range === r.id} onChange={() => setRange(r.id)} />{r.label}</label>)}
        </div>
      </div>
      <WakeChart ws={ws} from={from} to={today} showValues={visible} showPoints={ws.settings.showDailyPoints} band={currentPort(ws)?.criteria} label={`${formatDay(from)}부터 ${formatDay(today)}까지 항적도`} />
      <p className={styles.meta}>{trendNote(trend)}</p>
    </section>

    <dl className={styles.stats}>
      <div><dt>7일 평균</dt><dd>{trend.current.avg === null ? '판단 유보' : visible ? kg(trend.current.avg) : directionLabels[directionOf(trend.delta)]}<small>측정 {trend.current.days}일</small></dd></div>
      <div><dt>지난주 대비</dt><dd>{trend.delta === null ? '비교 유보' : visible ? signedKg(trend.delta) : directionLabels[directionOf(trend.delta)]}</dd></div>
      <div><dt>기준점 대비</dt><dd>{trend.sinceBaseline === null ? '판단 유보' : visible ? signedKg(trend.sinceBaseline) : directionLabels[directionOf(trend.sinceBaseline)]}</dd></div>
      <div><dt>측정 수</dt><dd>{trend.total}<small>{trend.lastDay ? `마지막 ${formatDay(trend.lastDay)}` : '기록 없음'}</small></dd></div>
    </dl>

    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2>표로 보기</h2>
        <button type="button" className={styles.button} aria-expanded={table} onClick={() => setTable(!table)}>{table ? '표 접기' : '표 펼치기'}</button>
      </div>
      {table && (visible
        ? <table className={styles.table}>
          <thead><tr><th>날짜</th><th className={styles.num}>실측 (대표값)</th><th className={styles.num}>7일 평균</th></tr></thead>
          <tbody>{rows.map(p => <tr key={p.day}><td>{formatDay(p.day)}</td><td className={styles.num}>{kg(values.get(p.day)!)}</td><td className={styles.num}>{p.avg === null ? '판단 유보' : kg(p.avg)}</td></tr>)}</tbody>
        </table>
        : <p className={styles.muted}>체중 수치를 숨겨 두었습니다. 설정에서 다시 켤 수 있습니다.</p>)}
      <p className={styles.meta}>실측은 하루 대표값이고, 선은 측정일이 3일 이상인 7일 평균입니다. 빈 날은 채워 넣지 않습니다. 기항지 범위는 내가 정한 계획이며 예측이나 의료적 정상 범위가 아닙니다. 체성분계 추정값은 수분과 측정 조건에 따라 달라질 수 있습니다.</p>
    </section>
  </div>
}
