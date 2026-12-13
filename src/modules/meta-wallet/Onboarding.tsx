import { useEffect, useRef, useState, type FormEvent } from 'react'
import { amountOkay, dateLabel, money, offsetDate } from './format'
import styles from './wallet.module.css'

export type GuideStep = 'why' | 'balance' | 'payday' | 'commit' | 'living' | 'first'
export type Commitment = { category: '상환' | '저축'; title: string; amount: number; date: string }

const steps: { id: GuideStep; title: string }[] = [
  { id: 'why', title: '아끼는 이유' },
  { id: 'balance', title: '지금 잔액' },
  { id: 'payday', title: '다음 월급' },
  { id: 'commit', title: '갚을 돈·모을 돈' },
  { id: 'living', title: '생활비 한도' },
  { id: 'first', title: '첫 기록' },
]

type Props = {
  today: string
  done: Record<GuideStep, boolean>
  /** This month's repay + save + fixed already planned, and this month's income. */
  planned: { income: number; committed: number }
  commitments: { title: string; category: string; amount: number }[]
  saveWhy: (why: string, done: () => void) => void
  saveBalance: (amount: number, done: () => void) => void
  savePayday: (date: string, amount: number | null, done: () => void) => void
  addCommitment: (item: Commitment, done: () => void) => void
  saveLiving: (amount: number, done: () => void) => void
  skip: (step: GuideStep) => void
  close: () => void
  focusRecord: () => void
}

export default function Onboarding(props: Props) {
  const { today, done, planned } = props
  const current = steps.find(step => !done[step.id])
  const [text, setText] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const [category, setCategory] = useState<Commitment['category']>('상환')
  const heading = useRef<HTMLHeadingElement>(null)
  const suggestion = planned.income > 0 ? Math.max(0, planned.income - planned.committed) : null
  const [focusNext, setFocusNext] = useState(false)

  useEffect(() => {
    if (focusNext) heading.current?.focus()
  }, [current?.id, focusNext])

  if (!current) return null
  const index = steps.indexOf(current)

  function next() {
    setText('')
    setAmount('')
    setDate('')
    setFocusNext(true)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!current) return
    if (current.id === 'why' && text.trim()) props.saveWhy(text.trim(), next)
    if (current.id === 'balance' && amountOkay(amount)) props.saveBalance(Number(amount), next)
    if (current.id === 'payday' && date > today && (amount === '' || amountOkay(amount))) props.savePayday(date, amount === '' ? null : Number(amount), next)
    if (current.id === 'commit' && text.trim() && amountOkay(amount) && Number(amount) > 0) props.addCommitment({ category, title: text.trim(), amount: Number(amount), date: date || today }, () => { setText(''); setAmount(''); setDate('') })
    if (current.id === 'living' && amountOkay(amount)) props.saveLiving(Number(amount), next)
  }
  const skip = () => { props.skip(current.id); next() }

  return <section className={styles.guide} aria-labelledby="guide-title">
    <div className={styles.guideTop}>
      <p className={styles.guideCount}>시작하기 · {index + 1}/{steps.length}</p>
      <button className={styles.ghost} onClick={props.close}>안내 닫기</button>
    </div>
    <ol className={styles.guideSteps} aria-label="시작하기 단계">
      {steps.map(step => <li key={step.id} data-state={done[step.id] ? 'done' : step === current ? 'current' : 'todo'} aria-current={step === current ? 'step' : undefined}>{step.title}</li>)}
    </ol>

    {current.id === 'why' && <form className={styles.form} onSubmit={submit}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>왜 계획해서 쓰고 싶나요</h2>
      <p className={styles.detail}>한 줄이면 돼요. 사기 전에 망설일 때 다시 보여 드려요</p>
      <label><span className={styles.srOnly}>아끼는 이유</span><input maxLength={140} value={text} onChange={event => setText(event.target.value)} placeholder="예: 카드값 다 갚고 여름에 빚 없이 여행 가기" /></label>
      <div className={styles.entryOptions}><button className={styles.submit} disabled={!text.trim()}>저장하고 다음</button><button type="button" className={styles.ghost} onClick={skip}>나중에</button></div>
    </form>}

    {current.id === 'balance' && <form className={styles.form} onSubmit={submit}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>지금 바로 쓸 수 있는 돈은 얼마인가요</h2>
      <p className={styles.detail}>생활비 통장 잔액을 그대로 적어 주세요. 저축이나 갚을 돈은 빼고요</p>
      <label><span className={styles.srOnly}>지금 잔액 (원)</span><input type="number" inputMode="numeric" min="0" max="100000000" value={amount} onChange={event => setAmount(event.target.value)} placeholder="잔액 (원)" /></label>
      <div className={styles.entryOptions}><button className={styles.submit} disabled={!amountOkay(amount)}>저장하고 다음</button></div>
    </form>}

    {current.id === 'payday' && <form className={styles.form} onSubmit={submit}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>다음 월급은 언제, 얼마 들어오나요</h2>
      <p className={styles.detail}>그날까지 잔액을 나눠서 오늘 쓸 수 있는 돈을 계산해요</p>
      <div className={styles.entryFields}>
        <label>다음 월급일<input type="date" min={offsetDate(today, 1)} value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>금액 (선택)<input type="number" inputMode="numeric" min="0" max="100000000" value={amount} onChange={event => setAmount(event.target.value)} placeholder="월급 (원)" /></label>
      </div>
      <div className={styles.entryOptions}><button className={styles.submit} disabled={!(date > today) || (amount !== '' && !amountOkay(amount))}>저장하고 다음</button></div>
    </form>}

    {current.id === 'commit' && <form className={styles.form} onSubmit={submit}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>이번 달 꼭 갚을 돈과 모을 돈이 있나요</h2>
      <p className={styles.detail}>카드값, 대출 상환, 적금처럼 먼저 떼어 둘 돈이에요. 하나씩 더하고, 다 넣었으면 다음으로 가요</p>
      {props.commitments.length > 0 && <ul className={styles.spends}>{props.commitments.map((item, at) => <li key={at}>
        <span className={styles.spendNote}>{item.title}<span className={styles.habitTag}>{item.category === '상환' ? '갚을 돈' : '모을 돈'}</span></span>
        <span className={styles.spendAmount}>{money(item.amount)}</span><span />
      </li>)}</ul>}
      <div className={styles.segmented} role="group" aria-label="종류">
        {(['상환', '저축'] as const).map(kind => <button key={kind} type="button" aria-pressed={category === kind} onClick={() => setCategory(kind)}>{kind === '상환' ? '갚을 돈' : '모을 돈'}</button>)}
      </div>
      <div className={styles.entryFields}>
        <label>이름<input maxLength={60} value={text} onChange={event => setText(event.target.value)} placeholder={category === '상환' ? '예: 카드값' : '예: 여행 적금'} /></label>
        <label>금액<input type="number" inputMode="numeric" min="1" max="100000000" value={amount} onChange={event => setAmount(event.target.value)} placeholder="원" /></label>
      </div>
      <label>나가는 날 (비우면 오늘)<input type="date" min={today} value={date} onChange={event => setDate(event.target.value)} /></label>
      <div className={styles.entryOptions}>
        <button className={styles.submit} disabled={!text.trim() || !amountOkay(amount) || Number(amount) <= 0}>더하기</button>
        <button type="button" className={props.commitments.length ? styles.primaryLight : styles.ghost} onClick={skip}>{props.commitments.length ? '다 넣었어요' : '없어요'}</button>
      </div>
    </form>}

    {current.id === 'living' && <form className={styles.form} onSubmit={submit}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>이번 달 생활비는 얼마까지 쓸까요</h2>
      <p className={styles.detail}>{suggestion !== null
        ? `이번 달 입금 ${money(planned.income)}에서 갚을 돈·모을 돈·고정비 ${money(planned.committed)}을 빼면 ${money(suggestion)}이에요. 여유를 남기려면 조금 낮게 잡아 보세요`
        : '식비, 교통, 간식처럼 매일 쓰는 돈의 한 달 한도예요'}</p>
      <label><span className={styles.srOnly}>이번 달 생활비 한도 (원)</span><input type="number" inputMode="numeric" min="0" max="100000000" value={amount} onChange={event => setAmount(event.target.value)} placeholder={suggestion !== null ? `추천 ${money(suggestion)}` : '한도 (원)'} /></label>
      <div className={styles.entryOptions}>
        {suggestion !== null && amount === '' && <button type="button" className={styles.ghost} onClick={() => setAmount(String(suggestion))}>추천 금액 쓰기</button>}
        <button className={styles.submit} disabled={!amountOkay(amount)}>저장하고 다음</button>
        <button type="button" className={styles.ghost} onClick={skip}>나중에</button>
      </div>
    </form>}

    {current.id === 'first' && <div className={styles.form}>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>마지막이에요. 오늘 쓴 돈을 하나 남겨 볼까요</h2>
      <p className={styles.detail}>아래 ‘방금 쓴 돈’에 금액과 메모를 적으면 끝나요. 안 썼다면 ‘오늘은 안 썼어요’를 눌러요. {dateLabel(today)}부터 기록 목표 일수가 세어져요</p>
      <div className={styles.entryOptions}><button className={styles.submit} onClick={props.focusRecord}>기록하러 가기</button></div>
    </div>}
  </section>
}
