import { useState } from 'react'
import { LIMITS, type CompanionPick, type Visit } from './model'
import { useGalpi } from './store'
import { companionKey, pickKey } from './visits'
import styles from './galpi.module.css'

/** Members and "함께 간 사람" tags as toggle chips, plus a field that adds a new name as a person tag. */
function PeopleChips({ label, selected, busy, onToggle, onName }: {
  label: string; selected: Set<string>; busy: boolean
  onToggle: (pick: CompanionPick) => void; onName: (pick: CompanionPick) => void
}) {
  const { backend, current, data, reload } = useGalpi()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const people: { pick: CompanionPick; label: string }[] = [
    ...data.members.map(member => ({ pick: { userId: member.userId }, label: member.userId === backend.userId && member.displayName !== '나' ? `${member.displayName}(나)` : member.displayName })),
    ...data.tags.filter(tag => tag.facet === 'person').map(tag => ({ pick: { tagId: tag.id }, label: tag.label })),
  ]
  async function addName() {
    const label = name.trim()
    if (!label) return
    setError('')
    try {
      const known = data.tags.find(tag => tag.facet === 'person' && tag.label === label)
      const tag = known ?? await backend.addTag(current.id, 'person', label, null)
      if (!known) await reload()
      setName('')
      onName({ tagId: tag.id })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '이름을 더하지 못했어요')
    }
  }
  return <div className={styles.people} role="group" aria-label={label}>
    {people.map(person => {
      const on = selected.has(pickKey(person.pick))
      return <button key={pickKey(person.pick)} type="button" aria-pressed={on} disabled={busy}
        className={on ? styles.chipOn : styles.chip} onClick={() => onToggle(person.pick)}>{person.label}</button>
    })}
    {/* Not a form: this sits inside the visit form, and Enter here must not record the visit. */}
    <span className={styles.tagForm}>
      <input value={name} onChange={event => setName(event.target.value)} maxLength={LIMITS.tagLabel} placeholder="다른 사람"
        aria-label={`${label} 이름 더하기`} disabled={busy}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void addName() } }} />
    </span>
    {error && <p className={styles.alert} role="alert">{error}</p>}
  </div>
}

/** Chooses who went before a visit is recorded. */
export function CompanionPicker({ value, onChange, busy }: { value: CompanionPick[]; onChange: (next: CompanionPick[]) => void; busy: boolean }) {
  const selected = new Set(value.map(pickKey))
  const toggle = (pick: CompanionPick) => onChange(selected.has(pickKey(pick)) ? value.filter(item => pickKey(item) !== pickKey(pick)) : [...value, pick])
  return <PeopleChips label="함께 간 사람" selected={selected} busy={busy} onToggle={toggle}
    onName={pick => { if (!selected.has(pickKey(pick))) onChange([...value, pick]) }} />
}

/** Who went on a recorded visit; every change is saved at once. */
export function VisitCompanions({ visit, label }: { visit: Visit; label: string }) {
  const { backend, current, data, reload } = useGalpi()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mine = data.companions.filter(item => item.visitId === visit.id)
  const selected = new Set(mine.map(companionKey))
  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
      await reload()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  const add = (pick: CompanionPick) => run(() => backend.addCompanion(current.id, visit.id, pick))
  const toggle = (pick: CompanionPick) => {
    const existing = mine.find(item => companionKey(item) === pickKey(pick))
    void (existing ? run(() => backend.removeCompanion(existing.id)) : add(pick))
  }
  return <div className={styles.visitPeople}>
    <span className={styles.muted}>함께 간 사람</span>
    <PeopleChips label={`${label} 함께 간 사람`} selected={selected} busy={busy} onToggle={toggle}
      onName={pick => { if (!selected.has(pickKey(pick))) void add(pick) }} />
    {error && <p className={styles.alert} role="alert">{error}</p>}
  </div>
}
