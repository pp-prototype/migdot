import { measureHints } from './rules'
import { toNumber, type MeasureDraft } from './format'
import styles from './goal-keeper.module.css'

/** Inputs for one measure, with the non-blocking questions under them. */
export function MeasureFields({ draft, onChange, label, fixedKind }: { draft: MeasureDraft; onChange: (next: MeasureDraft) => void; label: string; fixedKind?: boolean }) {
  const set = (patch: Partial<MeasureDraft>) => onChange({ ...draft, ...patch })
  const hints = draft.title.trim() ? measureHints({ kind: draft.kind, title: draft.title, start: toNumber(draft.start), due: draft.due || null }) : []
  return <fieldset className={styles.measure}>
    <legend>{label}</legend>
    {!fixedKind && <div className={styles.segmented} role="radiogroup" aria-label={`${label} 종류`}>
      <label><input type="radio" checked={draft.kind === 'number'} onChange={() => set({ kind: 'number' })} /> 숫자</label>
      <label><input type="radio" checked={draft.kind === 'deliverable'} onChange={() => set({ kind: 'deliverable' })} /> 결과물</label>
    </div>}
    <label className={styles.field}><span>Key Result</span><input value={draft.title} onChange={e => set({ title: e.target.value })} placeholder={draft.kind === 'number' ? '예: 베타 사용자' : '예: 정식 버전 배포'} /></label>
    {draft.kind === 'number'
      ? <div className={styles.row}>
          <label className={styles.field}><span>시작</span><input inputMode="decimal" value={draft.start} onChange={e => set({ start: e.target.value })} /></label>
          <label className={styles.field}><span>목표값</span><input inputMode="decimal" value={draft.target} onChange={e => set({ target: e.target.value })} /></label>
          <label className={styles.field}><span>단위</span><input value={draft.unit} onChange={e => set({ unit: e.target.value })} placeholder="명, 건, 원" /></label>
        </div>
      : <label className={styles.field}><span>완성 조건</span><input value={draft.doneWhen} onChange={e => set({ doneWhen: e.target.value })} placeholder="무엇이 되면 완성인가요?" /></label>}
    <label className={styles.field}><span>기한</span><input type="date" value={draft.due} onChange={e => set({ due: e.target.value })} /></label>
    {hints.length > 0 && <ul className={styles.hints} aria-label="Key Result 점검 질문">{hints.map(h => <li key={h}>{h}</li>)}</ul>}
  </fieldset>
}
