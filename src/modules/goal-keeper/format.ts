import { formatDay, type Area, type Day, type Measure, type MeasureVersion, type ProgressEntry } from './model'
import { currentVersion, latestEntry } from './rules'

export const percent = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`)

/** A Key Result as its plain value: '22 / 30명' or '완성' / '미완성'. */
export function measureValue(measure: Measure, progress: ProgressEntry[]) {
  const v = currentVersion(measure)
  const last = latestEntry(measure, progress)
  if (measure.kind === 'deliverable') return last?.done ? '완성' : '미완성'
  return `${last?.value ?? '—'} / ${v.target ?? '?'}${v.unit ?? ''}`
}

export function versionSummary(kind: Measure['kind'], v: MeasureVersion) {
  const due = v.due ? ` · ${formatDay(v.due)}까지` : ''
  if (kind === 'deliverable') return `${v.doneWhen || '완성 조건 없음'}${due}`
  return `${v.start ?? '?'} → ${v.target ?? '?'}${v.unit ?? ''}${due}`
}

export const areaName = (areas: Area[], id: string | null) => areas.find(a => a.id === id)?.name ?? ''

/* ---- measure drafts: form text <-> stored versions ---- */

export type MeasureDraft = { kind: Measure['kind']; title: string; start: string; target: string; unit: string; doneWhen: string; due: string }

export const blankMeasure = (kind: Measure['kind'] = 'number'): MeasureDraft => ({ kind, title: '', start: '', target: '', unit: '', doneWhen: '', due: '' })

export const toNumber = (text: string) => (text.trim() === '' ? undefined : Number(text))

export function draftToVersion(draft: MeasureDraft, at: Day, reason: string | null): MeasureVersion {
  const base = { at, reason, title: draft.title.trim(), due: draft.due || null }
  return draft.kind === 'number'
    ? { ...base, start: toNumber(draft.start), target: toNumber(draft.target), unit: draft.unit.trim() }
    : { ...base, doneWhen: draft.doneWhen.trim() }
}

/** The fields a revision changes; the date and reason come from the review. */
export function draftToChanges(draft: MeasureDraft) {
  const { title, due, start, target, unit, doneWhen } = draftToVersion(draft, '', null)
  return { title, due, start, target, unit, doneWhen }
}

export function versionToDraft(kind: Measure['kind'], v: MeasureVersion): MeasureDraft {
  return { kind, title: v.title, start: v.start?.toString() ?? '', target: v.target?.toString() ?? '', unit: v.unit ?? '', doneWhen: v.doneWhen ?? '', due: v.due ?? '' }
}

export function measureDraftValid(draft: MeasureDraft) {
  if (!draft.title.trim()) return false
  if (draft.kind === 'number') return ['start', 'target'].every(k => { const v = draft[k as 'start' | 'target']; return v.trim() === '' || !Number.isNaN(Number(v)) }) && draft.target.trim() !== ''
  return true
}
