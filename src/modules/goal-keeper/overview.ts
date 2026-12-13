import { addDays, weekStart, type Day, type Goal, type Review, type Workspace } from './model'
import { actedBetween, goalProgress, isReviewDue } from './rules'

export type CellState = 'reviewed' | 'missed' | 'due' | 'upcoming' | 'inactive'
export type WeekCell = {
  week: Day
  state: CellState
  review: Review | null
  /** Average measure progress at the end of the week (today for this week). */
  progress: number | null
  /** Projects of the goal worked on during the week, out of those running or worked on then. */
  acted: { done: number; total: number }
  /** Achievement change since the previous week's cell, when both are known. */
  change: number | null
}
export type Overview = { weeks: Day[]; rows: { goal: Goal; cells: WeekCell[] }[]; reviewed: number; expected: number }

function activeOn(goal: Goal, day: Day) {
  if (!goal.activatedAt || day < goal.activatedAt) return false
  if (goal.closed) return day <= goal.closed.at
  return goal.state === 'active'
}

/** Goal × week table for the last `weeks` weeks, Monday-based, oldest first. */
export function weeklyOverview(ws: Workspace, today: Day, weeks = 8): Overview {
  const current = weekStart(today)
  const list = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)))
  const first = list[0]
  const order = (g: Goal) => (g.state === 'active' ? g.reviewDay ?? 9 : 10)
  const goals = ws.goals
    .filter(g => g.state === 'active' || ws.reviews.some(r => r.goalId === g.id && r.at >= first && r.at <= today))
    .sort((a, b) => order(a) - order(b))

  const actedIn = (goalId: string, week: Day) => {
    const projects = ws.projects.filter(p => p.goalId === goalId)
    const done = projects.filter(p => actedBetween(p, week, addDays(week, 6))).length
    return { done, total: done + projects.filter(p => p.state === 'active' && !actedBetween(p, week, addDays(week, 6))).length }
  }
  const rows = goals.map(goal => ({
    goal,
    cells: list.map((week): Omit<WeekCell, 'change'> => {
      const end = addDays(week, 6) < today ? addDays(week, 6) : today
      const inWeek = ws.reviews.filter(r => r.goalId === goal.id && r.at >= week && r.at <= addDays(week, 6)).sort((a, b) => a.at.localeCompare(b.at))
      const review = inWeek.length ? inWeek[inWeek.length - 1] : null
      const scheduled = goal.reviewDay ? addDays(week, goal.reviewDay - 1) : null
      const state: CellState = review
        ? 'reviewed'
        : scheduled && activeOn(goal, scheduled < today ? scheduled : today)
          ? scheduled > today ? 'upcoming' : scheduled === today || (week === current && isReviewDue(ws, goal, today)) ? 'due' : 'missed'
          : 'inactive'
      return {
        week,
        state,
        review,
        progress: state === 'inactive' || week > today ? null : goalProgress(ws, goal.id, end),
        acted: actedIn(goal.id, week),
      }
    }).map((cell, i, all): WeekCell => {
      const before = i > 0 ? all[i - 1].progress : null
      return { ...cell, change: before !== null && cell.progress !== null ? cell.progress - before : null }
    }),
  }))

  const cells = rows.flatMap(r => r.cells)
  return { weeks: list, rows, reviewed: cells.filter(c => c.state === 'reviewed').length, expected: cells.filter(c => c.state === 'reviewed' || c.state === 'missed' || c.state === 'due').length }
}
