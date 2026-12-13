import { randomId } from '../../shared/lib/uuid'
import { useState, type FormEvent } from 'react'
import { dayTotal, isHabit, matchesKeyword, type Day, type Spend } from './journal'
import { amountOkay, dateLabel, money, spendText } from './format'
import styles from './wallet.module.css'

type Props = {
  date: string
  today: string
  day: Day | undefined
  keywords: string[]
  /** Saves the day's full list; an empty list removes the day. */
  saveDay: (items: Spend[], done: () => void) => void
  /** Opens with this spend loaded for editing. */
  editId?: string | null
}

/** One day's receipt with full editing: amount, memo, approximate, habit, delete. */
export default function SpendEditor({ date, today, day, keywords, saveDay, editId = null }: Props) {
  const initial = day?.items.find(item => item.id === editId)
  const [editingId, setEditingId] = useState<string | null>(initial?.id ?? null)
  const [amount, setAmount] = useState(initial?.amount != null ? String(initial.amount) : '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [approximate, setApproximate] = useState(initial?.approximate ?? false)
  const [habitChoice, setHabitChoice] = useState<boolean | null>(initial?.habit ?? null)
  const [status, setStatus] = useState('')
  const habitChecked = habitChoice ?? matchesKeyword(note, keywords)
  const items = day?.items ?? []

  function load(item?: Spend) {
    setEditingId(item?.id ?? null)
    setAmount(item?.amount != null ? String(item.amount) : '')
    setNote(item?.note ?? '')
    setApproximate(item?.approximate ?? false)
    setHabitChoice(item?.habit ?? null)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if ((amount === '' && !note.trim()) || (amount !== '' && !amountOkay(amount))) return
    const value = amount === '' ? null : Number(amount)
    const previous = items.find(item => item.id === editingId)
    const item: Spend = { id: previous?.id ?? randomId(), amount: value, approximate: approximate && Boolean(value), note: note.trim(), at: previous?.at ?? new Date().toISOString() }
    if (habitChoice !== null) item.habit = habitChoice
    saveDay(previous ? items.map(saved => saved.id === previous.id ? item : saved) : [...items, item], () => {
      load()
      setStatus(previous ? '기록을 고쳤어요' : '기록을 더했어요')
    })
  }

  function remove() {
    saveDay(items.filter(item => item.id !== editingId), () => {
      load()
      setStatus('기록을 지웠어요')
    })
  }

  const total = day ? dayTotal(day) : null
  return <section className={styles.panel} aria-labelledby="editor-title">
    <h2 id="editor-title">{date === today ? '오늘 영수증' : `${dateLabel(date)} 영수증`}</h2>
    {items.length > 0 ? <>
      <ul className={styles.spends}>{items.map(item => <li key={item.id} className={item.id === editingId ? styles.currentDay : undefined}>
        <span className={styles.spendNote}>{item.note || '메모 없음'}{isHabit(item, keywords) && <span className={styles.habitTag}>습관성</span>}</span>
        <span className={styles.spendAmount}>{spendText(item)}</span>
        <button className={styles.ghost} aria-label={`${item.note || spendText(item)} 기록 수정`} onClick={() => { load(item); setStatus('') }}>수정</button>
      </li>)}</ul>
      {total && <p className={styles.receiptTotal}><span>합계 · {items.length}건</span><strong>{total.counted ? `${total.approximate ? '약 ' : ''}${money(total.amount)}` : '메모만'}</strong><span className={styles.ghost} aria-hidden="true">수정</span></p>}
    </> : <p className={styles.detail}>이 날은 기록이 없어요</p>}
    <form className={styles.form} onSubmit={submit} aria-label={editingId ? '기록 수정' : '기록 추가'}>
      <div className={styles.entryFields}>
        <label>쓴 돈 (원)<input autoComplete="off" type="number" inputMode="numeric" min="0" max="100000000" step="1" value={amount} onChange={event => setAmount(event.target.value)} placeholder="금액" /></label>
        <label>메모<input autoComplete="off" maxLength={240} value={note} onChange={event => setNote(event.target.value)} placeholder="예: 편의점 간식" /></label>
      </div>
      <div className={styles.entryOptions}>
        <label className={styles.checkbox}><input type="checkbox" checked={approximate} onChange={event => setApproximate(event.target.checked)} />대략적인 금액</label>
        <label className={styles.checkbox}><input type="checkbox" checked={habitChecked} onChange={event => setHabitChoice(event.target.checked)} />습관성 소비</label>
      </div>
      <div className={styles.entryOptions}>
        <button className={styles.submit} disabled={amount === '' && !note.trim()}>{editingId ? '고친 내용 저장' : '기록 추가'}</button>
        {editingId && <button className={styles.ghost} type="button" onClick={() => load()}>취소</button>}
        {editingId && <button className={styles.ghost} type="button" onClick={remove}>이 기록 지우기</button>}
      </div>
    </form>
    <p className={styles.notice} role="status">{status}</p>
  </section>
}
