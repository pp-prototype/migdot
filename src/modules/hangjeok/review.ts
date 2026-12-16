import { addDays, newId, weekdayOf, type Day, type ReviewDecision, type ReviewSnapshot, type Workspace } from './model'
import { practice } from './log'
import { returnStats } from './returns'
import { trendOf } from './trend'

/** The week a review looks at: the seven days ending on the review day. */
export const reviewRange = (day: Day) => ({ start: addDays(day, -6), end: day })

/** The review day on or after `today`. */
export function nextReviewDay(ws: Workspace, today: Day): Day {
  const gap = (ws.settings.reviewDay - weekdayOf(today) + 7) % 7
  return addDays(today, gap)
}

export const reviewedOn = (ws: Workspace, day: Day) => ws.reviews.find(r => r.end === day) ?? null

/** Due on the review day itself, until the review is saved. A missed week simply waits for the next one. */
export const reviewDue = (ws: Workspace, today: Day) => ws.settings.onboarded && weekdayOf(today) === ws.settings.reviewDay && !reviewedOn(ws, today)

/** The next review the user has not done yet: today if due, else the coming review day. */
export function upcomingReview(ws: Workspace, today: Day): Day {
  const next = nextReviewDay(ws, today)
  return reviewedOn(ws, next) ? addDays(next, 7) : next
}

export function weekSnapshot(ws: Workspace, end: Day): ReviewSnapshot {
  const { start } = reviewRange(end)
  const trend = trendOf(ws, end)
  const p = practice(ws, start, end)
  return {
    avg: trend.current.avg,
    previousAvg: trend.previous.avg,
    delta: trend.delta,
    measuredDays: trend.current.days,
    completed: p.completed,
    partial: p.partial,
    recorded: p.recorded,
    unlogged: p.unlogged,
    returns: returnStats(ws, start, end).events,
  }
}

/** Plain statements; a thin week is described, never judged. */
export function snapshotNotes(s: ReviewSnapshot): string[] {
  const notes: string[] = []
  if (s.recorded === 0) notes.push('이번 주 일지 기록이 없습니다. 기록이 없는 주도 항해의 일부입니다.')
  else if (s.unlogged > 0) notes.push(`기록하지 않은 약속 ${s.unlogged}개는 계산에서 빼고 보았습니다.`)
  if (s.avg === null) notes.push(`측정이 ${s.measuredDays}일이라 체중 추세는 판단을 미룹니다.`)
  if (s.returns > 0) notes.push(`항로 복귀를 ${s.returns}번 꺼냈습니다. 흔들렸다가 돌아온 기록입니다.`)
  return notes
}

/** Saves the decision with the week's numbers as they were. "유지 항해로 전환" also switches the phase. */
export function saveReview(ws: Workspace, end: Day, decision: ReviewDecision, note: string, today: Day): Workspace {
  if (reviewedOn(ws, end)) throw new Error('이 주의 항해 회의는 이미 기록했습니다.')
  const { start } = reviewRange(end)
  const review = { id: newId(), start, end, snapshot: weekSnapshot(ws, end), decision, note: note.trim(), at: today }
  const settings = decision === 'switch_keep' ? { ...ws.settings, phase: 'keep' as const } : ws.settings
  return { ...ws, settings, reviews: [...ws.reviews, review] }
}
