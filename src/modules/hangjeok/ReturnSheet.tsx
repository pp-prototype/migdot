import { useEffect, useId, useRef, useState } from 'react'
import type { ReturnTrigger } from './model'
import { nextActions, openReturn, planReturn, triggerGuides, triggerLabels } from './returns'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

/** 항로 복귀: pick what happened, read one calm instruction, choose one next step. No amounts are asked. */
export default function ReturnSheet({ onClose }: { onClose: () => void }) {
  const { ws, today, save, busy } = useHangjeok()
  const [trigger, setTrigger] = useState<ReturnTrigger | null>(null)
  const [action, setAction] = useState('')
  const [error, setError] = useState('')
  const title = useId()
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('input, button')?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); previous?.focus() }
  }, [onClose])

  async function submit() {
    if (!trigger) return
    try {
      const opened = openReturn(ws, trigger, today)
      if (await save(planReturn(opened.ws, opened.id, action, today))) onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.')
    }
  }

  return <div className={styles.backdrop} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div ref={box} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={title}>
      <div className={styles.spread}>
        <h2 id={title}>항로 복귀</h2>
        <button type="button" className={styles.quiet} onClick={onClose}>닫기</button>
      </div>
      {!trigger ? <fieldset className={styles.choices} style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className={styles.muted} style={{ marginBottom: 8 }}>흔들려도 괜찮습니다. 어떤 일이 있었나요?</legend>
        {(Object.keys(triggerLabels) as ReturnTrigger[]).map(t => <label key={t} className={styles.choice}>
          <input type="radio" name="trigger" onChange={() => { setTrigger(t); setAction(nextActions[t][0]) }} />
          <strong>{triggerLabels[t]}</strong>
        </label>)}
      </fieldset> : <>
        <p className={styles.eyebrow}>{triggerLabels[trigger]}</p>
        <p className={styles.guide}>{triggerGuides[trigger]}</p>
        {ws.purpose.visible && ws.purpose.content && <div>
          <p className={styles.meta}>나침반 · 내가 이 항해를 하는 이유</p>
          <p className={styles.compass}>{ws.purpose.content}</p>
        </div>}
        <fieldset className={styles.choices} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.muted} style={{ marginBottom: 8 }}>다음 행동 하나</legend>
          {nextActions[trigger].map(a => <label key={a} className={styles.choice}>
            <input type="radio" name="action" checked={action === a} onChange={() => setAction(a)} />
            <strong>{a}</strong>
          </label>)}
        </fieldset>
        {error && <p className={styles.alert} role="alert">{error}</p>}
        <div className={styles.row}>
          <button type="button" className={styles.primary} disabled={busy || !action} onClick={() => void submit()}>이 행동으로 돌아가기</button>
          <button type="button" className={styles.button} onClick={() => setTrigger(null)}>다른 상황 고르기</button>
        </div>
        <p className={styles.meta}>계획을 세운 것만으로는 복귀로 세지 않습니다. 실제로 돌아오면 선교에서 "돌아왔어요"를 눌러 주세요.</p>
      </>}
    </div>
  </div>
}
