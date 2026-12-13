import { useState, type FormEvent, type ReactNode } from 'react'
import { StarInput, Stars } from './Stars'
import type { Member } from './model'
import styles from './galpi.module.css'

type Mine = { rating: number; body: string } | undefined

/** My rating and short review; saving again replaces it. */
export default function ReviewForm({ label, mine, maxLength, multiline, onSave, onDelete }: {
  label: string; mine: Mine; maxLength: number; multiline?: boolean
  onSave: (rating: number, body: string) => Promise<void>; onDelete: () => Promise<void>
}) {
  const [rating, setRating] = useState(mine?.rating ?? 0)
  const [body, setBody] = useState(mine?.body ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const changed = rating !== (mine?.rating ?? 0) || body.trim() !== (mine?.body ?? '')

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage('')
    try {
      await work()
      setMessage(done)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '후기를 저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!rating) { setMessage('별점을 골라 주세요'); return }
    void run(() => onSave(rating, body.trim()), '후기를 남겼어요')
  }
  const field = { value: body, maxLength, 'aria-label': `${label} 후기`, placeholder: '한 줄 후기', onChange: (event: { target: { value: string } }) => setBody(event.target.value) }

  return <form className={styles.reviewForm} onSubmit={submit}>
    <StarInput value={rating} onChange={setRating} label={`${label} 별점`} />
    {multiline ? <textarea rows={2} {...field} /> : <input {...field} />}
    <div className={styles.reviewActions}>
      <button type="submit" className={styles.secondary} disabled={busy || !changed}>{mine ? '후기 고치기' : '후기 남기기'}</button>
      {mine && <button type="button" className={styles.linkButton} disabled={busy}
        onClick={() => void run(async () => { await onDelete(); setRating(0); setBody('') }, '후기를 지웠어요')}>지우기</button>}
      {message && <span className={styles.status} role="status">{message}</span>}
    </div>
  </form>
}

/** Other members' reviews, newest first. */
type Listed = { authorId: string; rating: number; body: string; id?: string }
export function ReviewList({ reviews, members, extra }: { reviews: Listed[]; members: Member[]; extra?: (review: Listed) => ReactNode }) {
  if (!reviews.length) return null
  const nameOf = (id: string) => members.find(member => member.userId === id)?.displayName ?? '떠난 멤버'
  return <ul className={styles.reviewList}>
    {reviews.map(review => <li key={review.authorId}>
      <Stars value={review.rating} /> <strong>{nameOf(review.authorId)}</strong>
      {review.body && <p>{review.body}</p>}
      {extra && <div className={styles.reviewExtra}>{extra(review)}</div>}
    </li>)}
  </ul>
}
