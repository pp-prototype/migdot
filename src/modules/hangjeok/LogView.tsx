import { Link, useSearchParams } from 'react-router-dom'
import { addDays, formatDayWithWeekday, isDay, weekdayOf, weekdayShort } from './model'
import { practice, percent } from './log'
import { LogEntries, ModeSwitch } from './parts'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** 오늘 일지 and the six days before it, so a forgotten day can still be written in. */
export default function LogView() {
  const { ws, today } = useHangjeok()
  const [params] = useSearchParams()
  const asked = params.get('day') ?? ''
  const earliest = addDays(today, -6)
  const day = isDay(asked) && asked >= earliest && asked <= today ? asked : today
  const days = Array.from({ length: 7 }, (_, i) => addDays(earliest, i))
  const week = practice(ws, earliest, today)

  return <div className={styles.stack}>
    <nav className={styles.days} aria-label="일지 날짜">
      {days.map(d => <Link key={d} to={d === today ? '/hangjeok/log' : `/hangjeok/log?day=${d}`} aria-current={d === day ? 'date' : undefined} aria-label={formatDayWithWeekday(d)}>
        <span>{d === today ? '오늘' : weekdayShort[weekdayOf(d)]}</span><b>{Number(d.slice(8))}</b>
      </Link>)}
    </nav>
    <section className={styles.section} aria-labelledby="log-day">
      <div className={styles.sectionHead}>
        <h2 id="log-day">{formatDayWithWeekday(day)}</h2>
        <Link className={styles.textLink} to="/hangjeok/settings#rules">약속 고치기</Link>
      </div>
      <ModeSwitch day={day} />
      <LogEntries day={day} />
      <p className={styles.meta}>빈칸은 아직 기록하지 않은 것이지, 못 한 것이 아닙니다. 같은 버튼을 다시 누르면 기록을 지웁니다.</p>
    </section>
    <section className={styles.section} aria-labelledby="log-week">
      <div className={styles.sectionHead}><h2 id="log-week">최근 7일</h2></div>
      <dl className={styles.stats}>
        <div><dt>지킨 약속</dt><dd>{percent(week.rate)}<small>기록한 것 중</small></dd></div>
        <div><dt>일부 지킴</dt><dd>{week.partial}<small>따로 셈</small></dd></div>
        <div><dt>기록률</dt><dd>{percent(week.recordRate)}<small>{week.recorded} / {week.applicable}</small></dd></div>
      </dl>
    </section>
  </div>
}
