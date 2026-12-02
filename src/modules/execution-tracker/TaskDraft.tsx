import { useState, type FormEvent } from 'react'
import ActionButton from './ActionButton'
import { MAX_TASKS_PER_DRAFT, MAX_TASK_TITLE, splitTasks } from './taskSession'
import styles from './executionFlow.module.css'

export default function TaskDraft({ initialOpen, disabled, save }: {
  initialOpen: boolean
  disabled: boolean
  save: (titles: string[]) => Promise<boolean>
}) {
  const [open, setOpen] = useState(initialOpen)
  const [draft, setDraft] = useState('')
  const [candidates, setCandidates] = useState<string[] | null>(null)
  const [message, setMessage] = useState('')
  const valid = !!candidates?.length && candidates.every(title => title.trim().length > 0 && title.trim().length <= MAX_TASK_TITLE)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (disabled) return
    if (!candidates) {
      const titles = splitTasks(draft)
      if (!titles.length || titles.length > MAX_TASKS_PER_DRAFT) {
        setMessage(titles.length ? '한 번에 과업 20개까지 추가할 수 있어요. 목록을 나눠 입력해 주세요.' : '오늘 할 일을 한 가지 이상 적어 주세요.')
        return
      }
      setMessage('')
      setCandidates(titles)
      return
    }
    if (valid && await save(candidates.map(title => title.trim()))) {
      setDraft('')
      setCandidates(null)
      setOpen(false)
    }
  }

  return <section className={styles.draft} aria-labelledby="today-draft">
    <div className={styles.draftHeading}>
      <h2 id="today-draft">오늘 할 일</h2>
      {!open && <ActionButton icon="plus" label="할 일 더 적기" visibleLabel="할 일 더 적기" disabled={disabled} onClick={() => setOpen(true)} />}
    </div>
    {open && <form className={styles.draftForm} onSubmit={submit}>
      {candidates ? <>
        <p>과업 이름을 다듬거나 빼세요. 확정한 일만 오늘 목록에 추가돼요.</p>
        <ol className={styles.candidates}>{candidates.map((title, index) => <li key={index}>
          <input aria-label={`과업 후보 ${index + 1}`} value={title} onChange={event => setCandidates(candidates.map((value, i) => i === index ? event.target.value : value))} />
          <ActionButton icon="close" label={`과업 후보 ${index + 1} 빼기`} onClick={() => setCandidates(candidates.filter((_, i) => i !== index))} />
          {index > 0 && <button type="button" className={styles.textButton} onClick={() => setCandidates(candidates.flatMap((value, i) =>
            i === index - 1 ? [`${value} · ${title}`] : i === index ? [] : [value]))}>위 과업과 합치기</button>}
        </li>)}</ol>
        {candidates.some(title => title.trim().length > MAX_TASK_TITLE) && <p role="alert">과업 이름을 100자 이내로 줄여 주세요.</p>}
        <div className={styles.controls}>
          <button type="button" className={styles.textButton} onClick={() => setCandidates(null)}>원문 수정</button>
          <ActionButton icon="check" label="오늘 과업에 추가" visibleLabel="오늘 과업에 추가" tone="primary" type="submit" disabled={disabled || !valid} />
        </div>
      </> : <>
        <label htmlFor="task-draft-input">나는 오늘…</label>
        <textarea id="task-draft-input" rows={3} maxLength={2500} value={draft} onChange={event => setDraft(event.target.value)} placeholder={'기획안 초안 쓰기\n지수에게 검토 부탁하기'} />
        {message && <p role="alert">{message}</p>}
        <div className={styles.controls}>
          <ActionButton icon="check" label="과업으로 나누기" visibleLabel="과업으로 나누기" tone="primary" type="submit" disabled={disabled || !draft.trim()} />
        </div>
      </>}
    </form>}
  </section>
}
