// Judgment rules for the preview prototype. The executioner only states facts
// derived from stored data and always pairs a line with choices.
// See docs/meetings/2026-12-03-executioner-product-structure.md.
import type { Mission } from './model'

export const DEFAULT_LIMIT = 3
export const OLD_RETRIAL_COUNT = 3
export const OLD_RETRIAL_DAYS = 7
export const STALE_ROSTER_DAYS = 14

export type Place = 'roster' | 'scheduled' | 'retrial' | 'sentenced' | 'done' | 'closed'
export type Verdict = 'sentence' | 'schedule' | 'roster' | 'split' | 'pardon'
export type DayRecord = { day: string; sentenced: number; done: number }

export const verdictLabels: Record<Verdict, { label: string; description: string }> = {
  sentence: { label: '오늘 선고', description: '오늘 집행 목록에 올립니다' },
  schedule: { label: '날짜 지정', description: '정한 날까지 재심하지 않습니다' },
  roster: { label: '명부로', description: '날짜 없이 명부에 남깁니다' },
  split: { label: '쪼개기', description: '작은 과업으로 나누어 명부에 올립니다' },
  pardon: { label: '사면', description: '이 과업을 끝내지 않고 종료합니다' },
}

export function placeOf(task: Mission, today: string): Place {
  if (task.closedAs) return 'closed'
  if (task.done) return 'done'
  if (!task.date) return 'roster'
  if (task.date > today) return 'scheduled'
  return task.date < today ? 'retrial' : 'sentenced'
}

export function daysBetween(from: string, to: string) {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86400000))
}

/** Picks the Korean particle by whether the last syllable has a final consonant. */
export function josa(word: string, withFinal: string, withoutFinal: string) {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? withFinal : withoutFinal
}

function ordinal(n: number) {
  return ['첫', '두', '세', '네', '다섯'][n - 1] ?? `${n}`
}

/** The ordinal of the retrial the task is facing now. */
export function trialNumber(task: Mission) {
  return (task.reviews ?? 0) + 1
}

export function retrialLine(task: Mission, today: string) {
  const trial = trialNumber(task)
  const age = daysBetween(task.originalDate || task.date, today)
  if (trial >= OLD_RETRIAL_COUNT || age >= OLD_RETRIAL_DAYS) {
    return { rule: 'old-retrial' as const, text: `‘${task.title}’${josa(task.title, '은', '는')} ${ordinal(trial)} 번째 재심이다. 최초 계획 후 ${age}일. 쪼갤 것인가, 사면할 것인가` }
  }
  return { rule: null, text: `${task.date}에 선고된 ‘${task.title}’${josa(task.title, '이', '가')} 끝나지 않았다. 판결하라` }
}

export function needsFirstAction(task: Mission) {
  return trialNumber(task) >= 2 && !task.nextAction.trim()
}

export function rosterAge(task: Mission, today: string) {
  return task.createdOn ? daysBetween(task.createdOn, today) : 0
}

export function isStaleRoster(task: Mission, today: string) {
  return placeOf(task, today) === 'roster' && rosterAge(task, today) >= STALE_ROSTER_DAYS
}

/** Average completions over days with a sentence in the last seven days; null when fewer than three such days. */
export function recentAverage(history: DayRecord[], today: string) {
  const days = history.filter(record => record.day < today && daysBetween(record.day, today) <= 7 && record.sentenced > 0)
  if (days.length < 3) return null
  return Math.round(days.reduce((sum, record) => sum + record.done, 0) / days.length * 10) / 10
}

export function loadVerdict(count: number, limit: number, average: number | null) {
  const basis = average === null ? '' : ` 최근 7일 하루 평균 ${average}건을 끝냈다.`
  if (count > limit) return { level: 'over' as const, text: `상한은 ${limit}건이다.${basis} ${count}건을 선고하려면 이유를 남겨라` }
  if (average !== null && count >= average * 1.5 && count > 1) return { level: 'heavy' as const, text: `최근 7일 하루 평균 ${average}건을 끝냈다. 오늘 ${count}건을 선고하겠나` }
  if (count === 0) return { level: 'empty' as const, text: '아직 선고한 과업이 없다. 하나는 골라라' }
  return { level: 'ok' as const, text: `${count}건을 선고한다. 상한까지 ${limit - count}건 남았다` }
}
