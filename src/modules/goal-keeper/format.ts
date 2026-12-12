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

/** The daily routine for projects, shown inside each folder and in the usage guide. */
export const dailyPrinciples = [
  '프로젝트마다 오늘 할 일을 한 줄로 정한다. 오늘 안에 끝낼 수 있는 크기로.',
  '크기보다 이어가기. 10분이라도 손을 댔으면 그날 칸을 채운다.',
  '지금 단계의 KR을 움직이는 일부터 한다. 잠긴 단계의 일은 미룬다.',
  '일과 중에는 판단하지 않는다. 막히거나 방향이 의심되면 적어 두고 점심 점검에서 정한다.',
  '못 한 날은 비워 둔다. 빈칸도 점검 때 쓰는 기록이다.',
]
