import { addDays, daysBetween, newId, weekdayOf, type Day, type Decision, type Goal, type GrassColor, type Measure, type MeasureVersion, type ProgressEntry, type Project, type Review, type Weekday, type Workspace } from './model'

export const activeGoals = (ws: Workspace) => ws.goals.filter(g => g.state === 'active')
export const waitingGoals = (ws: Workspace) => ws.goals.filter(g => g.state === 'waiting')

function updateGoal(ws: Workspace, goalId: string, change: (goal: Goal) => Goal): Workspace {
  if (!ws.goals.some(g => g.id === goalId)) throw new Error('Objective를 찾을 수 없습니다.')
  return { ...ws, goals: ws.goals.map(g => (g.id === goalId ? change(g) : g)) }
}

function required(reason: string, message: string) {
  const text = reason.trim()
  if (!text) throw new Error(message)
  return text
}

/** True when one more active goal would exceed the limit. */
export const overLimit = (ws: Workspace, exceptGoalId?: string) =>
  activeGoals(ws).filter(g => g.id !== exceptGoalId).length >= ws.settings.activeLimit

/** Moves a goal into the active set. Over the limit it is allowed, but only with a reason. */
export function activate(ws: Workspace, goalId: string, { reviewDay, reason, today }: { reviewDay: Weekday; reason: string; today: Day }): Workspace {
  const over = overLimit(ws, goalId)
  const overLimitReason = over ? required(reason, '진행 중인 Objective가 이미 가득 찼어요. 올리는 이유를 적어 주세요.') : null
  return updateGoal(ws, goalId, g => ({ ...g, state: 'active', reviewDay, activatedAt: today, overLimitReason }))
}

/** The weekday with the fewest active goals; the earliest wins a tie. */
export function suggestReviewDay(ws: Workspace): Weekday {
  const days: Weekday[] = [1, 2, 3, 4, 5]
  const load = (day: Weekday) => activeGoals(ws).filter(g => g.reviewDay === day).length
  return days.reduce((best, day) => (load(day) < load(best) ? day : best), days[0])
}

/* ---- measures ---- */

export const currentVersion = (m: Measure) => m.versions[m.versions.length - 1]

/** The version that applied on a given day (the first one before it existed). */
export function versionAt(m: Measure, day: Day): MeasureVersion {
  const applied = m.versions.filter(v => v.at <= day)
  return applied.length ? applied[applied.length - 1] : m.versions[0]
}

export function latestEntry(m: Measure, progress: ProgressEntry[], day?: Day) {
  const entries = progress.filter(p => p.measureId === m.id && (day === undefined || p.at <= day) && (m.kind === 'number' ? typeof p.value === 'number' : typeof p.done === 'boolean'))
  return entries.reduce<ProgressEntry | null>((last, p) => (!last || p.at >= last.at ? p : last), null)
}

/** 0–1 progress of a measure on a day (latest when omitted), or null with no record yet. */
export function measureProgress(m: Measure, progress: ProgressEntry[], day?: Day): number | null {
  const entry = latestEntry(m, progress, day)
  if (!entry) return null
  if (m.kind === 'deliverable') return entry.done ? 1 : 0
  const v = day ? versionAt(m, day) : currentVersion(m)
  const start = v.start ?? 0
  const target = v.target ?? start
  const value = entry.value as number
  if (target === start) return value >= target ? 1 : 0
  return Math.min(1, Math.max(0, (value - start) / (target - start)))
}

/**
 * Average progress over the goal's measures that existed on the day.
 * A measure without a record yet counts as 0, so a first record never drags the average down.
 * Null only when none of them has a record.
 */
export function goalProgress(ws: Workspace, goalId: string, day?: Day): number | null {
  const values = ws.measures.filter(m => m.goalId === goalId && (day === undefined || m.versions[0].at <= day)).map(m => measureProgress(m, ws.progress, day))
  if (values.every(v => v === null)) return null
  // KRs are ordered stages, so achievement counts only reached stages and the one in progress.
  return stages(ws, goalId, day).overall
}

/** Revising never overwrites: it appends a version carrying the reason. */
export function reviseMeasure(ws: Workspace, measureId: string, changes: Partial<Omit<MeasureVersion, 'at' | 'reason'>>, reason: string, today: Day): Workspace {
  const why = required(reason, '기준을 고치는 이유를 적어 주세요.')
  if (!ws.measures.some(m => m.id === measureId)) throw new Error('Key Result를 찾을 수 없습니다.')
  return {
    ...ws,
    measures: ws.measures.map(m => (m.id === measureId ? { ...m, versions: [...m.versions, { ...currentVersion(m), ...changes, at: today, reason: why }] } : m)),
  }
}

export function redirectGoal(ws: Workspace, goalId: string, title: string, reason: string, today: Day): Workspace {
  const why = required(reason, '방향을 바꾸는 이유를 적어 주세요.')
  const next = required(title, '새 Objective를 적어 주세요.')
  if (ws.goals.find(g => g.id === goalId)?.title === next) throw new Error('새 Objective가 지금과 같아요. 바뀐 Objective를 적어 주세요.')
  return updateGoal(ws, goalId, g => ({ ...g, title: next, directions: [...g.directions, { at: today, previousTitle: g.title, reason: why }] }))
}

export function closeGoal(ws: Workspace, goalId: string, outcome: 'achieved' | 'stopped', reason: string, today: Day) {
  const why = required(reason, outcome === 'achieved' ? '무엇으로 달성했는지 적어 주세요.' : '중단하는 이유를 적어 주세요.')
  const workspace = updateGoal(ws, goalId, g => ({ ...g, state: outcome, reviewDay: null, closed: { at: today, reason: why } }))
  return { workspace, suggestPromote: waitingGoals(workspace).length > 0 }
}

export function measureHints(draft: { kind: Measure['kind']; title: string; start?: number; due: Day | null }) {
  const hints: string[] = []
  if (draft.kind === 'number' && (draft.start === undefined || Number.isNaN(draft.start))) hints.push('지금 수치를 모르면 변화도 알 수 없어요. 시작값을 적을까요?')
  if (!draft.due) hints.push('언제까지 확인할까요?')
  if (/(기|한다|하다)\.?$/.test(draft.title.trim())) hints.push('이건 할 일에 가까워요. 이 일을 하면 무엇이 달라지나요?')
  return hints
}

/* ---- Key Results as ordered stages: KR 1 must be reached before KR 2 opens ---- */

export const MAX_KEY_RESULTS = 3
export type StageState = 'done' | 'current' | 'locked'
export type Stages = { items: { measure: Measure; progress: number | null; state: StageState }[]; current: number | null; overall: number }

/** Stage view of a goal's Key Results, in the order they were set. Values left on a locked stage do not count. */
export function stages(ws: Workspace, goalId: string, day?: Day): Stages {
  const measures = ws.measures.filter(m => m.goalId === goalId && (!day || m.versions[0].at <= day))
  let current: number | null = null
  const items = measures.map((measure, i) => {
    const progress = measureProgress(measure, ws.progress, day)
    let state: StageState = 'locked'
    if (current === null) {
      if ((progress ?? 0) >= 1) state = 'done'
      else { state = 'current'; current = i }
    }
    return { measure, progress, state }
  })
  const filled = items.reduce((sum, item) => sum + (item.state === 'done' ? 1 : item.state === 'current' ? item.progress ?? 0 : 0), 0)
  return { items, current, overall: items.length ? filled / items.length : 0 }
}

const coverOrder: GrassColor[] = ['blue', 'green', 'orange', 'violet', 'gray']
/** The first cover colour no running objective uses; colours repeat only when all are taken. */
export function nextCoverColor(ws: Workspace): GrassColor {
  const used = new Set(ws.goals.filter(g => g.state === 'active' || g.state === 'waiting').map(g => g.color))
  return coverOrder.find(c => !used.has(c)) ?? coverOrder[ws.goals.length % coverOrder.length]
}
export const coverOf = (goal: Goal, index = 0): GrassColor => goal.color ?? coverOrder[index % coverOrder.length]

/* ---- today's one-line plan per project ---- */

export function setPlan(ws: Workspace, projectId: string, text: string, today: Day): Workspace {
  const line = text.trim()
  return { ...ws, projects: ws.projects.map(p => (p.id !== projectId ? p : line ? { ...p, plan: { day: today, text: line } } : withoutPlan(p))) }
}
function withoutPlan(p: Project): Project {
  const next = { ...p }
  delete next.plan
  return next
}
/** Today's line, or the most recent earlier one to carry over. */
export function planOf(p: Project, today: Day) {
  if (!p.plan) return { today: '', previous: null }
  return p.plan.day === today ? { today: p.plan.text, previous: null } : { today: '', previous: p.plan.day < today ? p.plan : null }
}

/* ---- project action checks: one entry per day the project was actually worked on ---- */

const checksOf = (p: Project) => p.checks ?? []
/** Whether the project was marked as worked on any day in [from, to]. */
export const actedBetween = (p: Project, from: Day, to: Day) => checksOf(p).some(d => d >= from && d <= to)
export const checkedOn = (p: Project, day: Day) => checksOf(p).includes(day)
/** The 7 days ending today, oldest first: the window a lunch review looks back over. */
export const recentDays = (today: Day, n = 7) => Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))

export function toggleCheck(ws: Workspace, projectId: string, day: Day): Workspace {
  return {
    ...ws,
    projects: ws.projects.map(p => (p.id !== projectId ? p : {
      ...p,
      checks: checkedOn(p, day) ? checksOf(p).filter(d => d !== day) : [...checksOf(p), day].sort(),
    })),
  }
}

/** Replace the checks inside [from, to] with `days`; checks outside the window stay. */
function setChecksIn(p: Project, days: Day[], from: Day, to: Day): Project {
  const kept = checksOf(p).filter(d => d < from || d > to)
  return { ...p, checks: [...kept, ...days.filter(d => d >= from && d <= to)].sort() }
}

export type ReviewInput = {
  goalId: string
  /** New Key Result readings: a number, or true when a deliverable is finished. */
  values: Record<string, number | true>
  /** For each project, the days of the last 7 that it was worked on. Projects left out stay as they are. */
  acted: Record<string, Day[]>
  decision: Decision
  reason: string
  facts: string[]
  /** A changed Key Result: required for Revise, optional with Pivot. */
  revision?: { measureId: string; changes: Partial<Omit<MeasureVersion, 'at' | 'reason'>> }
  newTitle?: string
}

function withReadings(ws: Workspace, values: ReviewInput['values'], today: Day): Workspace {
  const progress: ProgressEntry[] = Object.entries(values).map(([measureId, v]) => ({
    id: newId(), measureId, at: today, ...(v === true ? { done: true } : { value: v }), evidence: '', note: '점검',
  }))
  return { ...ws, progress: [...ws.progress, ...progress] }
}

/** Achievement as it would be once the review's new readings are saved. */
export const projectedProgress = (ws: Workspace, goalId: string, values: ReviewInput['values'], today: Day) =>
  goalProgress(withReadings(ws, values, today), goalId, today)

/** KR stages as they would stand once the review's new readings are saved, so a stage can open mid-review. */
export const projectedStages = (ws: Workspace, goalId: string, values: ReviewInput['values'], today: Day) =>
  stages(withReadings(ws, values, today), goalId, today)

/** Everything one review writes, applied in one workspace change. */
export function completeReview(ws: Workspace, input: ReviewInput, today: Day): Workspace {
  const { goalId, decision } = input
  const reason = input.reason.trim()
  if (decision !== 'keep' && !reason) throw new Error('유지가 아니면 이유를 적어 주세요.')
  const window = recentDays(today)
  const review: Review = { id: newId(), goalId, at: today, facts: input.facts, moved: '', stillValid: '', decision, reason }
  const read = withReadings(ws, input.values, today)
  if (decision === 'achieve' && (goalProgress(read, goalId, today) ?? 0) < 1) throw new Error('달성도가 100%일 때 달성으로 끝낼 수 있어요.')
  let next: Workspace = {
    ...read,
    projects: read.projects.map(p => (p.id in input.acted ? setChecksIn(p, input.acted[p.id], window[0], today) : p)),
    reviews: [...read.reviews, review],
  }
  if (decision === 'redirect') next = redirectGoal(next, goalId, input.newTitle ?? '', reason, today)
  if (decision === 'revise' && !input.revision) throw new Error('고칠 Key Result를 골라 주세요.')
  if ((decision === 'revise' || decision === 'redirect') && input.revision) next = reviseMeasure(next, input.revision.measureId, input.revision.changes, reason, today)
  if (decision === 'stop') next = closeGoal(next, goalId, 'stopped', reason, today).workspace
  if (decision === 'achieve') next = closeGoal(next, goalId, 'achieved', reason, today).workspace
  return next
}

/* ---- reviews ---- */

export const reviewsOf = (ws: Workspace, goalId: string) => ws.reviews.filter(r => r.goalId === goalId).sort((a, b) => a.at.localeCompare(b.at))
export const tasksOf = (ws: Workspace, reviewId: string) => ws.tasks.filter(t => t.reviewId === reviewId)

export function lastReview(ws: Workspace, goalId: string, before?: Day): Review | null {
  const list = reviewsOf(ws, goalId).filter(r => before === undefined || r.at < before)
  return list.length ? list[list.length - 1] : null
}

/** Days since the last review, or since the goal became active when it has none. */
export function daysSinceReview(ws: Workspace, goal: Goal, today: Day) {
  const from = lastReview(ws, goal.id)?.at ?? goal.activatedAt ?? goal.start
  return daysBetween(from, today)
}

export const OVERDUE_DAYS = 14

/** The most recent occurrence of the goal's review weekday, today included. */
export function lastScheduledDay(goal: Goal, today: Day): Day | null {
  if (!goal.reviewDay) return null
  return addDays(today, -((weekdayOf(today) - goal.reviewDay + 7) % 7))
}

export function isReviewDue(ws: Workspace, goal: Goal, today: Day) {
  const scheduled = goal.state === 'active' ? lastScheduledDay(goal, today) : null
  if (!scheduled || (goal.activatedAt && scheduled < goal.activatedAt)) return false
  return !ws.reviews.some(r => r.goalId === goal.id && r.at >= scheduled)
}

/** Goals to review now: long-overdue first, then skipped ones, then today's turn. */
export function todayReviews(ws: Workspace, today: Day): Goal[] {
  const rank = (g: Goal) => (daysSinceReview(ws, g, today) >= OVERDUE_DAYS ? 0 : lastScheduledDay(g, today)! < today ? 1 : 2)
  return activeGoals(ws)
    .filter(g => isReviewDue(ws, g, today))
    .sort((a, b) => rank(a) - rank(b) || lastScheduledDay(a, today)!.localeCompare(lastScheduledDay(b, today)!))
}

/** The next upcoming review once nothing is due. */
export function nextReview(ws: Workspace, today: Day): { goalId: string; day: Day } | null {
  const upcoming = activeGoals(ws)
    .filter(g => g.reviewDay)
    .map(g => ({ goalId: g.id, day: isReviewDue(ws, g, today) ? lastScheduledDay(g, today)! : addDays(lastScheduledDay(g, today)!, 7) }))
  return upcoming.reduce<{ goalId: string; day: Day } | null>((best, next) => (!best || next.day < best.day ? next : best), null)
}
