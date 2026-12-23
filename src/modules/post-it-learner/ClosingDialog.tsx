import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RecordChanged, type LearningRecords, type TopicRecord } from './records'
import type { Outcome } from './topic-state'
import styles from './cloud.module.css'

/**
 * Closing a topic (service card, item 7): "해냈다" or "여기까지". Letting go is not a failure (principle 3),
 * so both bind the same 책거리 board. A one-line note is optional.
 */
export default function ClosingDialog({ records, topic, noteCount, cancel, done }: {
  records: LearningRecords
  topic: TopicRecord
  noteCount: number
  cancel: () => void
  done: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [outcome, setOutcome] = useState<Outcome>('success')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const node = dialog.current
    const trigger = document.activeElement
    node?.showModal()
    return () => {
      node?.close()
      if (trigger instanceof HTMLElement && trigger !== document.body) trigger.focus()
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try {
      await records.saveRecord({ id: topic.id, version: topic.version, fields: { outcome, closing_note: note.trim() } })
      done()
    } catch (failure) {
      setError(failure instanceof RecordChanged
        ? '다른 기기에서 이 주제를 바꿨습니다. 닫기를 취소하고 새로고침한 뒤 다시 닫아 주세요.'
        : '주제를 닫지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.')
      setPending(false)
    }
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="closing-title" onCancel={event => {
    event.preventDefault()
    if (!pending) cancel()
  }}>
    <h2 id="closing-title">『{topic.name}』 닫기</h2>
    <p className={styles.closingLead}>붙인 포스트잇 {noteCount}장이 책거리 보드 한 장으로 엮입니다. 닫은 뒤에도 다시 열 수 있습니다.</p>
    <form onSubmit={event => void submit(event)}>
      <fieldset className={styles.outcomes} disabled={pending}>
        <legend>어떻게 닫을까요?</legend>
        <label data-checked={outcome === 'success' || undefined}>
          <input type="radio" name="outcome" value="success" checked={outcome === 'success'} onChange={() => setOutcome('success')} />
          <strong>해냈다</strong>
          <span>하려던 데까지 갔어요.</span>
        </label>
        <label data-checked={outcome === 'released' || undefined}>
          <input type="radio" name="outcome" value="released" checked={outcome === 'released'} onChange={() => setOutcome('released')} />
          <strong>여기까지</strong>
          <span>끝까지 가지 않고 내려놓아요. 실패로 적지 않아요.</span>
        </label>
      </fieldset>
      <label>한 줄 소감 (선택)<input maxLength={200} value={note} onChange={event => setNote(event.target.value)} disabled={pending} placeholder="열두 번째 런에서 클리어" /></label>
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <button type="button" disabled={pending} onClick={cancel}>취소</button>
        <button type="submit" className={styles.primary} disabled={pending}>{pending ? '엮는 중…' : '책거리 보드로 엮기'}</button>
      </div>
    </form>
  </dialog>
}
