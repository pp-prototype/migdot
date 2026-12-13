import { randomId } from '../../shared/lib/uuid'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { dayTotal, habitWeek, isHabit, matchesKeyword, quickPicks, recordStreak, resistedIn, type Journal, type MonthReport, type Resist, type Spend } from './journal'
import { amountOkay, dateLabel, money, offsetDate, spendText, won } from './format'
import styles from './wallet.module.css'

type Pick = { note: string; amount: number | null }
type Feedback = { kind: 'spend'; date: string; id: string; note: string; amount: number | null } | { kind: 'resist'; id: string; note: string; amount: number }

type Props = {
  today: string
  journal: Journal
  keywords: string[]
  daily: number | null
  balance: number | null
  confirmed: string
  since: { amount: number; count: number }
  hasPeriod: boolean
  resisted: Resist[]
  report: MonthReport
  recordGoal: number
  habitCut: number
  go: string | null
  why: string
  setupPanel: ReactNode
  guide: ((focusRecord: () => void) => ReactNode) | null
  addSpend: (date: string, item: Spend, done: () => void) => void
  removeSpend: (date: string, id: string, done: () => void) => void
  addResist: (item: Resist, done: () => void) => void
  removeResist: (id: string, done: () => void) => void
  openBalance: () => void
  openHorizon: () => void
  openHistory: (date: string, editId?: string) => void
}

const percent = (value: number) => `${Math.round(Math.abs(value) * 100)}%`

export default function TodayView(props: Props) {
  const { today, journal, keywords, daily, balance, confirmed, since, hasPeriod, resisted, report, recordGoal, habitCut, go } = props
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [habitChoice, setHabitChoice] = useState<boolean | null>(null)
  const [before, setBefore] = useState(go === 'before')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const beforeRef = useRef<HTMLHeadingElement>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => { if (go === 'add') amountRef.current?.focus() }, [go])
  useEffect(() => { if (before) beforeRef.current?.focus() }, [before])

  const yesterday = offsetDate(today, -1)
  const todayDay = journal[today]
  const spent = todayDay ? dayTotal(todayDay) : null
  const left = daily === null ? null : daily - (spent?.amount ?? 0)
  const streak = recordStreak(journal, today)
  const month = resistedIn(resisted, today.slice(0, 7))
  const staleDays = confirmed ? Math.round((Date.parse(today) - Date.parse(confirmed)) / 86_400_000) : 0
  const picks: Pick[] = quickPicks(journal, today)
  for (const keyword of keywords) {
    if (picks.length >= 4) break
    if (!picks.some(pick => pick.note.includes(keyword))) picks.push({ note: keyword, amount: null })
  }
  const habitChecked = habitChoice ?? matchesKeyword(note, keywords)
  const week = habitWeek(journal, today, note, keywords)
  const value = amount !== '' && amountOkay(amount) ? Number(amount) : null

  function reset() {
    setAmount('')
    setNote('')
    setHabitChoice(null)
  }

  function show(next: Feedback) {
    setFeedback(next)
    requestAnimationFrame(() => feedbackRef.current?.focus())
  }

  function record(pick: { note: string; amount: number | null; habit?: boolean | null }) {
    const item: Spend = { id: randomId(), amount: pick.amount, approximate: false, note: pick.note.trim(), at: new Date().toISOString() }
    if (pick.habit != null) item.habit = pick.habit
    props.addSpend(today, item, () => {
      reset()
      setBefore(false)
      show({ kind: 'spend', date: today, id: item.id, note: item.note, amount: item.amount })
    })
  }

  function choose(pick: Pick) {
    if (pick.amount !== null && !before) {
      record({ note: pick.note, amount: pick.amount })
      return
    }
    setNote(pick.note)
    setHabitChoice(null)
    setAmount(pick.amount === null ? '' : String(pick.amount))
    amountRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if ((amount === '' && !note.trim()) || (amount !== '' && !amountOkay(amount))) return
    record({ note, amount: value, habit: habitChoice })
  }

  function resist() {
    if (!value) return
    const item: Resist = { id: randomId(), date: today, note: note.trim() || '참은 지출', amount: value, at: new Date().toISOString() }
    props.addResist(item, () => {
      reset()
      setBefore(false)
      show({ kind: 'resist', id: item.id, note: item.note, amount: item.amount })
    })
  }

  function undo() {
    if (!feedback) return
    const done = () => setFeedback(null)
    if (feedback.kind === 'spend') props.removeSpend(feedback.date, feedback.id, done)
    else props.removeResist(feedback.id, done)
  }

  const [focusRequest, setFocusRequest] = useState(0)
  useEffect(() => {
    if (!focusRequest) return
    amountRef.current?.focus()
    amountRef.current?.scrollIntoView({ block: 'center' })
  }, [focusRequest])
  const guideNode = props.guide?.(() => { setBefore(false); setFocusRequest(value => value + 1) })

  const feedbackWeek = feedback?.kind === 'spend' ? habitWeek(journal, today, feedback.note, keywords) : null
  const reduction = report.reduction

  const pickButtons = <div className={styles.picks} role="group" aria-label="자주 쓰는 항목">
    {picks.map(pick => <button key={pick.note} type="button" className={styles.pick} aria-pressed={before ? note === pick.note : undefined} onClick={() => choose(pick)}
      aria-label={pick.amount === null ? `${pick.note} 금액 입력` : before ? `${pick.note} ${money(pick.amount)} 고르기` : `${pick.note} ${money(pick.amount)} 바로 기록`}>
      <span>{pick.note}</span>{pick.amount !== null && <small>{won.format(pick.amount)}</small>}
    </button>)}
  </div>

  return <div className={styles.todayLayout}>
    <div className={styles.stack}>
    <section className={styles.hero} aria-labelledby="left-title">
      <div className={styles.heroTop}><h2 id="left-title">{left === null ? '오늘 쓸 수 있는 돈' : left >= 0 ? '오늘 남은 생활비' : '오늘 생활비보다 더 쓴 돈'}</h2>{daily !== null && <span>입력한 일정 기준</span>}</div>
      {left === null ? <>
        <p className={styles.unset}>계산 전</p>
        <p className={styles.heroNote}>{props.guide ? '아래 시작하기를 마치면 오늘 쓸 수 있는 돈이 여기에 나와요' : '지금 잔액과 다음 입금일을 알려 주면 오늘 쓸 수 있는 돈을 계산해요'}</p>
        {!props.guide && <div className={styles.actions}>{balance === null
          ? <button className={styles.primary} onClick={props.openBalance}>잔액 입력</button>
          : !hasPeriod && <button className={styles.primary} onClick={props.openHorizon}>다음 입금일 정하기</button>}</div>}
      </> : <>
        <p className={`${styles.amount} ${left < 0 ? styles.amountOver : ''}`}>{won.format(Math.abs(left))}<span>원</span></p>
        <p className={styles.heroNote}>오늘 생활비 {money(daily!)} 중 {spent?.counted ? `${spent.approximate ? '약 ' : ''}${money(spent.amount)}` : '0원'} 썼어요</p>
        <div className={styles.heroBalance}>
          <button className={styles.heroLink} aria-label={`잔액 ${money(balance!)} 다시 확인`} onClick={props.openBalance}>잔액 {money(balance!)}</button>
          <span>{staleDays === 0 ? '오늘 확인' : `${staleDays}일 전 확인`}{since.count > 0 && ` · 그 뒤 기록 ${money(since.amount)}`}</span>
          {staleDays >= 7 && <button className={`${styles.heroLink} ${styles.heroNudge}`} onClick={props.openBalance}>잔액 다시 확인</button>}
        </div>
      </>}
    </section>
    {guideNode}
    {props.setupPanel}

    <section className={styles.panel} aria-labelledby="quick-title">
      <div className={styles.panelHeading}>
        <h2 id="quick-title" ref={beforeRef} tabIndex={-1}>{before ? '사기 전에' : '방금 쓴 돈'}</h2>
        <button className={styles.ghost} type="button" aria-pressed={before} onClick={() => { setBefore(!before); setFeedback(null) }}>{before ? '닫기' : '사기 전에 확인'}</button>
      </div>
      <p className={styles.detail}>{before ? '사려는 것을 고르면 이번 주 같은 지출과 남는 돈을 보여 줘요' : '누르면 바로 기록돼요'}</p>
      {pickButtons}
      <form className={styles.quickForm} onSubmit={submit} aria-label={before ? '사려는 것' : '직접 기록'}>
        <label><span className={styles.srOnly}>금액 (원)</span><input ref={amountRef} autoComplete="off" type="number" inputMode="numeric" min="0" max="100000000" value={amount} onChange={event => setAmount(event.target.value)} placeholder="금액" aria-label="금액 (원)" /></label>
        <label><span className={styles.srOnly}>메모</span><input autoComplete="off" maxLength={240} value={note} onChange={event => { setNote(event.target.value); setHabitChoice(null) }} placeholder="무엇에" aria-label="메모" /></label>
        {!before && <button className={styles.submit} disabled={amount === '' && !note.trim()}>기록하기</button>}
      </form>
      {note.trim() && <label className={styles.inlineCheck}><input type="checkbox" checked={habitChecked} onChange={event => setHabitChoice(event.target.checked)} />습관성으로 세기</label>}

      {before && <div className={styles.beforeBox} aria-live="polite">
        {props.why && <p className={styles.beforeWhy}>{props.why}</p>}
        {week ? <p>이번 주 ‘{week.label}’ <strong>{week.count}번 · {week.approximate ? '약 ' : ''}{money(week.amount)}</strong></p> : <p>무엇을 사려는지 고르거나 적어 주세요</p>}
        {value !== null && left !== null && <p>사면 오늘 생활비{left - value >= 0 ? '가' : '보다'} <strong>{left - value >= 0 ? `${money(left - value)} 남아요` : `${money(value - left)} 넘어요`}</strong></p>}
        {month.count > 0 && <p className={styles.beforeMuted}>이번 달 참은 돈 {money(month.amount)} · {month.count}번</p>}
        <div className={styles.entryOptions}>
          <button className={styles.primaryLight} disabled={!value} onClick={resist}>참았어요</button>
          <button className={styles.submit} disabled={amount === '' && !note.trim()} onClick={() => record({ note, amount: value, habit: habitChoice })}>그래도 살게요</button>
        </div>
      </div>}

      {!before && !todayDay && <button className={styles.ghost} type="button" onClick={() => record({ note: '안 씀', amount: 0 })}>오늘은 안 썼어요</button>}

      <div ref={feedbackRef} tabIndex={-1} role="status" className={feedback ? styles.feedback : undefined}>
        {feedback && <>
          <p><strong>{feedback.note || '기록'} {feedback.amount === null ? '' : money(feedback.amount)} {feedback.kind === 'spend' ? '기록했어요' : '참았어요'}</strong></p>
          <ul>
            {feedback.kind === 'spend' && left !== null && <li>{left >= 0 ? `오늘 남은 생활비 ${money(left)}` : `오늘 생활비보다 ${money(-left)} 더 썼어요`}</li>}
            {feedback.kind === 'spend' && feedbackWeek && feedbackWeek.count > 1 && <li>이번 주 ‘{feedbackWeek.label}’ {feedbackWeek.count}번째 · {money(feedbackWeek.amount)}</li>}
            {feedback.kind === 'spend' && streak > 1 && <li>{streak}일째 기록 중</li>}
            {feedback.kind === 'resist' && <li>이번 달 참은 돈 {money(month.amount)} · {month.count}번</li>}
          </ul>
          <button className={styles.ghost} type="button" onClick={undo}>되돌리기</button>
        </>}
      </div>
    </section>
    </div>

    <div className={styles.stack}>
    {Object.keys(journal).length > 0 && !journal[yesterday] && <section className={styles.panelQuiet} aria-label="어제 기록">
      <p>{dateLabel(yesterday)} 기록이 없어요</p>
      <div className={styles.entryOptions}>
        <button className={styles.ghost} onClick={() => props.addSpend(yesterday, { id: randomId(), amount: 0, approximate: false, note: '안 씀', at: new Date().toISOString() }, () => undefined)}>0원이었어요</button>
        <button className={styles.ghost} onClick={() => props.openHistory(yesterday)}>기록하기</button>
      </div>
    </section>}

    {todayDay && <section className={styles.panel} aria-labelledby="receipt-title">
      <h2 id="receipt-title">오늘 영수증</h2>
      <ul className={styles.spends}>{todayDay.items.map(item => <li key={item.id}>
        <span className={styles.spendNote}>{item.note || '메모 없음'}{isHabit(item, keywords) && <span className={styles.habitTag}>습관성</span>}</span>
        <span className={styles.spendAmount}>{spendText(item)}</span>
        <button className={styles.ghost} aria-label={`${item.note || spendText(item)} 기록 수정`} onClick={() => props.openHistory(today, item.id)}>수정</button>
      </li>)}</ul>
      <p className={styles.receiptTotal}><span>합계 · {todayDay.items.length}건</span><strong>{spent?.counted ? `${spent.approximate ? '약 ' : ''}${money(spent.amount)}` : '메모만'}</strong><span className={styles.ghost} aria-hidden="true">수정</span></p>
    </section>}

    <section className={styles.panel} aria-labelledby="goal-title">
      <div className={styles.panelHeading}>
        <h2 id="goal-title">{Number(today.slice(5, 7))}월 목표</h2>
        <button className={styles.ghost} onClick={() => props.openHistory(today)}>리포트 보기</button>
      </div>
      <dl className={styles.goals}>
        <div><dt>기록한 날</dt><dd>{report.recordDays}<small>/{recordGoal}일</small></dd><p>{streak > 0 ? `${streak}일 연속` : '오늘부터 다시'}</p></div>
        <div><dt>습관성 소비</dt><dd>{reduction === null ? money(report.habit.amount) : `${reduction > 0 ? '−' : reduction < 0 ? '+' : ''}${percent(reduction)}`}</dd><p>{reduction === null ? `${report.habit.count}건 · 지난달 비교 없음` : `지난달 같은 기간 대비 · 목표 −${habitCut}%`}</p></div>
        <div><dt>참은 돈</dt><dd>{won.format(month.amount)}<small>원</small></dd><p>{month.count}번</p></div>
      </dl>
    </section>
    </div>
  </div>
}
