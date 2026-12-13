import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { days, sampleDay, shiftDay, validDay } from './data'
import styles from './tracker.module.css'

import { createJournal, type Mission } from './model'
import { stopSession } from './taskSession'
import { TaskReview, TaskSessionDetails } from './TaskSessionDetails'
import Experience from './Experience'
import Judgment from './Judgment'
import { useAuth } from '../../shared/auth/context'
import CloudTracker from './CloudTracker'
import TrackerHeader from './TrackerHeader'
import ReminderSettingsPage from './ReminderSettingsPage'

const root = '/execution-tracker'
function TaskList({ items }: { items: Mission[] }) {
  // eslint-disable-next-line react-hooks/purity -- the list shows elapsed time as of this render; TaskSessionDetails ticks the live value
  return items.length ? <ul className={styles.taskList}>{items.map((task, index) => <li key={task.id}><span className={`${styles.taskMark} ${task.done ? styles.complete : ''}`} aria-hidden="true">{task.done ? <Icon name="check" /> : String(index + 1).padStart(2, '0')}</span><div><span className={styles.itemLabel}>{task.done ? '완료' : '미완료'}</span><h3 className={task.done ? styles.doneTitle : ''}>{task.title}</h3><TaskSessionDetails task={stopSession(task, Date.now())} /><TaskReview task={task} /></div><span className={`${styles.state} ${task.done ? styles.complete : ''}`}>{task.done ? '완료' : '예정'}</span></li>)}</ul> : <p className={styles.empty}>이 날짜에는 등록한 과업이 없습니다.</p>
}
export default function TrackerPage() {
  const auth = useAuth()
  const { '*': subpath } = useParams()
  return <div className={styles.surface}>
    {auth.status === 'preview' ? <PreviewTracker /> : subpath === 'reminders' ? <ReminderSettingsPage /> : <CloudTracker />}
  </div>
}
function PreviewTracker() {
  const [journal, setJournal] = useState(createJournal)
  const { tasks } = journal
  const { '*': subpath = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const isRecords = subpath === 'records'
  const dayParam = params.get('date') ?? sampleDay
  const date = validDay(dayParam) && dayParam >= days[0] && dayParam <= sampleDay ? dayParam : sampleDay
  function selectDate(day: string) {
    if (!validDay(day) || day < days[0] || day > sampleDay) return
    setParams({ date: day })
  }
  if (subpath === 'reminders') return <ReminderSettingsPage />
  return <div className={styles.tracker}>
    <TrackerHeader day={sampleDay} preview />
    <div className={styles.notice}><Icon name="documentations" /><p>예시 데이터로 체험 중 · 변경 내용은 저장되지 않고 새로고침하거나 모듈을 벗어나면 초기화됩니다</p></div>
    {subpath !== '' && !isRecords ? <section className={styles.empty}><h2>페이지를 찾을 수 없습니다</h2><Link to={root}>오늘 화면으로 이동</Link></section> : !isRecords ? journal.judgedOn === sampleDay || journal.closed ? <Experience journal={journal} setJournal={setJournal} /> : <Judgment journal={journal} setJournal={setJournal} today={sampleDay} /> : <>
      <div className={styles.recordHeading}><div><h2>과업 기록</h2><p>날짜별 과업</p></div><span className={styles.period}>{days[0]} ~ {sampleDay}</span></div>
      <section className={styles.panel}><div className={styles.dateBrowser}><button aria-label="이전 날짜" disabled={date <= days[0]} onClick={() => selectDate(shiftDay(date, -1))}><Icon name="chevronLeft" /></button><label>조회 날짜<input type="date" aria-label="조회 날짜" min={days[0]} max={sampleDay} value={date} onChange={event => selectDate(event.target.value)} /></label><button aria-label="다음 날짜" disabled={date >= sampleDay} onClick={() => selectDate(shiftDay(date, 1))}><Icon name="chevronRight" /></button><button onClick={() => selectDate(sampleDay)}>기준일</button></div></section>
      <section className={`${styles.panel} ${styles.history}`}><div className={styles.sectionTitle}><div><h2>{date} 과업</h2><p>예시 기록과 이번 체험에서 바꾼 기준일의 과업</p></div></div><TaskList items={tasks.filter(task => task.date === date)} /></section><p className={styles.footnote}>기록 조회는 완료 상태를 변경하지 않습니다.</p>
    </>}
    <div className={styles.bottom}><Link to={`/documentations?${new URLSearchParams({ doc: '/docs/documentations/execution-tracker/overview.md' })}`}>사용 안내<Icon name="arrow" /></Link></div>
  </div>
}
