import { useState, type FormEvent } from 'react'
import { isHabit, type Journal, type MonthReport, type previousMonthResult } from './journal'
import styles from './wallet.module.css'

export type ReportSettings = { keywords?: string[]; budgets?: Record<string, number>; recordGoal?: number; habitCut?: number; why?: string; guide?: { skipped?: string[]; closed?: boolean } }

const won = new Intl.NumberFormat('ko-KR')
const money = (amount: number) => `${won.format(amount)}원`
const about = (approximate: boolean) => approximate ? '약 ' : ''
const monthName = (month: string) => `${Number(month.slice(5))}월`
const dayName = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`
const percent = (value: number) => `${Math.round(value * 100)}%`
const whole = (value: string, max: number) => value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= max

type Props = {
  report: MonthReport
  lastMonth: ReturnType<typeof previousMonthResult>
  settings: ReportSettings
  keywords: string[]
  journal: Journal
  today: string
  save: (next: ReportSettings, done: () => void) => void
  resisted: { amount: number; count: number }
}

export default function MonthReportCard({ report, lastMonth, settings, keywords, journal, today, save, resisted }: Props) {
  const [editing, setEditing] = useState(false)
  const [showHabits, setShowHabits] = useState(false)
  const [limit, setLimit] = useState('')
  const [goal, setGoal] = useState('')
  const [cut, setCut] = useState('')
  const [words, setWords] = useState('')
  const [saved, setSaved] = useState(false)
  const recordGoal = settings.recordGoal ?? 30
  const habitCut = settings.habitCut ?? 70
  const habits = Object.entries(journal)
    .filter(([date]) => date.startsWith(report.month) && date <= today)
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([date, day]) => day.items.filter(item => isHabit(item, keywords)).map(item => ({ date, item })))

  function open() {
    setLimit(report.budget ? String(report.budget.limit) : '')
    setGoal(String(recordGoal))
    setCut(String(habitCut))
    setWords(keywords.join(', '))
    setSaved(false)
    setEditing(true)
  }

  const valid = (limit === '' || whole(limit, 100_000_000)) && whole(goal, 31) && Number(goal) > 0 && whole(cut, 100)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) return
    const budgets = { ...settings.budgets }
    if (limit === '') delete budgets[report.month]
    else budgets[report.month] = Number(limit)
    const keywordList = [...new Set(words.split(',').map(word => word.trim()).filter(Boolean))]
    save({ ...settings, budgets, recordGoal: Number(goal), habitCut: Number(cut), keywords: keywordList }, () => {
      setEditing(false)
      setSaved(true)
    })
  }

  const reduction = report.reduction
  const budget = report.budget

  return <section className={styles.panel} aria-labelledby="report-title">
    <h2 id="report-title">{monthName(report.month)} 리포트</h2>
    <p className={styles.detail}>{monthName(report.month)} 1일부터 오늘까지 {report.daysElapsed}일</p>

    <div className={styles.reportRows}>
      <div className={styles.reportRow}>
        <h3>기록한 날</h3>
        <div className={styles.reportFigure}><strong>{report.recordDays}일</strong><span>목표 {recordGoal}일</span></div>
        <div className={styles.meter} role="img" aria-label={`기록 목표 ${recordGoal}일 중 ${report.recordDays}일`}><span style={{ width: `${Math.min(100, report.recordDays / recordGoal * 100)}%` }} /></div>
        <p>지난 {report.daysElapsed}일 중 {report.daysElapsed - report.recordDays}일은 기록이 없어요. 이번 달은 {report.daysInMonth - report.daysElapsed}일 남았어요.</p>
      </div>

      <div className={styles.reportRow}>
        <h3>습관성 소비</h3>
        <div className={styles.reportFigure}><strong>{about(report.habit.approximate)}{money(report.habit.amount)}</strong><span>{report.habit.count}건</span></div>
        {reduction === null
          ? <p>지난달 같은 기간({dayName(`${report.previous.through.slice(0, 8)}01`)}~{dayName(report.previous.through)})에 습관성 지출 기록이 없어 비교할 수 없어요.</p>
          : <>
            <div className={`${styles.meter} ${reduction < 0 ? styles.over : ''}`} role="img" aria-label={`감소 목표 ${habitCut}% 중 ${percent(Math.max(0, reduction))}`}><span style={{ width: `${habitCut === 0 ? 100 : Math.min(100, Math.max(0, reduction) / (habitCut / 100) * 100)}%` }} /></div>
            <p>지난달 같은 기간({dayName(`${report.previous.through.slice(0, 8)}01`)}~{dayName(report.previous.through)}) {money(report.previous.amount)} · {report.previous.count}건보다 <strong>{reduction >= 0 ? `${percent(reduction)} 줄었어요` : `${percent(-reduction)} 늘었어요`}</strong>. 목표는 {habitCut}% 줄이기예요.</p>
          </>}
        {habits.length > 0 && <button className={styles.ghost} aria-expanded={showHabits} onClick={() => setShowHabits(!showHabits)}>{showHabits ? '습관성 기록 접기' : `습관성 기록 ${habits.length}건 보기`}</button>}
        {showHabits && <ul className={styles.matches}>{habits.map(({ date, item }) => <li key={item.id}><strong>{dayName(date)}</strong> {item.note || '메모 없음'} · {item.amount === null ? '금액 없음' : `${about(item.approximate)}${money(item.amount)}`}</li>)}</ul>}
        <p>메모에 {keywords.length ? keywords.map(word => `‘${word}’`).join(', ') : '키워드'}가 있으면 습관성으로 셉니다. 기록할 때 직접 바꿀 수 있어요.</p>
      </div>

      <div className={styles.reportRow}>
        <h3>참은 돈</h3>
        <div className={styles.reportFigure}><strong>{money(resisted.amount)}</strong><span>{resisted.count}번</span></div>
        <p>‘사기 전에’에서 참았어요를 누른 금액이에요. 지출 합계에는 들어가지 않아요.</p>
      </div>

      <div className={styles.reportRow}>
        <h3>이번 달 생활비 한도</h3>
        {budget ? <>
          <div className={styles.reportFigure}><strong>{about(report.spent.approximate)}{money(report.spent.amount)}</strong><span>한도 {money(budget.limit)}</span></div>
          <div className={`${styles.meter} ${budget.remaining < 0 ? styles.over : ''}`} role="img" aria-label={`한도 ${money(budget.limit)} 중 ${money(report.spent.amount)} 사용`}><span style={{ width: `${budget.limit === 0 ? 100 : Math.min(100, report.spent.amount / budget.limit * 100)}%` }} /></div>
          <p>{budget.remaining >= 0 ? `${money(budget.remaining)} 남았어요` : `한도보다 ${money(-budget.remaining)} 더 썼어요`}. 지출 일기에 적은 금액만 셉니다.</p>
        </> : <p>한도를 정하면 이번 달 지출 일기 합계와 비교해요. 지금까지 {about(report.spent.approximate)}{money(report.spent.amount)}를 기록했어요.</p>}
      </div>

      {lastMonth && <div className={styles.reportResult}>
        <strong>{monthName(lastMonth.month)} 결과 · {lastMonth.within ? '한도 안에서 마쳤어요' : `한도보다 ${money(lastMonth.spent - lastMonth.limit)} 더 썼어요`}</strong>
        한도 {money(lastMonth.limit)} · 기록한 지출 {about(lastMonth.approximate)}{money(lastMonth.spent)} · 기록한 날 {lastMonth.recordDays}/{lastMonth.daysInMonth}일
      </div>}
    </div>

    {editing ? <form className={styles.form} onSubmit={submit} aria-label="리포트 설정">
      <label>{monthName(report.month)} 생활비 한도 (원)<input type="number" inputMode="numeric" min="0" max="100000000" value={limit} onChange={event => setLimit(event.target.value)} placeholder="비우면 한도 없음" /></label>
      <label>이번 달 기록 목표 (일)<input type="number" inputMode="numeric" min="1" max="31" required value={goal} onChange={event => setGoal(event.target.value)} /></label>
      <label>습관성 소비 감소 목표 (%)<input type="number" inputMode="numeric" min="0" max="100" required value={cut} onChange={event => setCut(event.target.value)} /></label>
      <label>습관성 키워드 (쉼표로 구분)<input maxLength={200} value={words} onChange={event => setWords(event.target.value)} placeholder="편의점, 배달, 커피" /></label>
      <div className={styles.entryOptions}><button className={styles.submit} disabled={!valid}>설정 저장</button><button className={styles.ghost} type="button" onClick={() => setEditing(false)}>취소</button></div>
    </form> : <div className={styles.entryOptions}><button className={styles.ghost} onClick={open}>{budget ? '한도와 목표 바꾸기' : '한도와 목표 정하기'}</button></div>}
    <p className={styles.notice} role="status">{saved ? '리포트 설정을 저장했어요.' : ''}</p>
  </section>
}
