import { addDays, daysBetween, type Day, type Workspace } from './model'
import { actedBetween, daysSinceReview, goalProgress, lastReview, OVERDUE_DAYS, reviewsOf } from './rules'

export type Fact = { id: 'overdue' | 'idle-projects' | 'stalled' | 'behind'; text: string }

const percent = (value: number) => `${Math.round(value * 100)}%`

/**
 * Facts shown at the start of a review. They are rules over stored data:
 * the same records always give the same sentences, and nothing is a score.
 */
export function reviewFacts(ws: Workspace, goalId: string, today: Day): Fact[] {
  const goal = ws.goals.find(g => g.id === goalId)
  if (!goal) return []
  const facts: Fact[] = []

  const since = daysSinceReview(ws, goal, today)
  if (since >= OVERDUE_DAYS) {
    facts.push({ id: 'overdue', text: lastReview(ws, goalId) ? `마지막 점검 후 ${since}일이 지났어요.` : `진행을 시작하고 ${since}일 동안 점검하지 않았어요.` })
  }

  const projects = ws.projects.filter(p => p.goalId === goalId && p.state === 'active')
  // A check on the review day counts toward the interval that review closes.
  const acted = (from: Day, to: Day) => projects.some(p => actedBetween(p, addDays(from, 1), to))
  const previous = lastReview(ws, goalId, today)
  if (previous && projects.length) {
    const idle = projects.filter(p => !actedBetween(p, addDays(previous.at, 1), today)).length
    if (idle) facts.push({ id: 'idle-projects', text: `지난 점검 이후 프로젝트 ${projects.length}개 중 ${idle}개를 실행하지 않았어요.` })
  }

  const reviews = reviewsOf(ws, goalId).filter(r => r.at <= today)
  if (reviews.length >= 3) {
    const recent = reviews.slice(-3)
    const ends = [...recent.slice(1).map(r => r.at), today]
    const stalled = recent.every((r, i) => {
      const before = goalProgress(ws, goalId, r.at)
      const after = goalProgress(ws, goalId, ends[i])
      return acted(r.at, ends[i]) && before !== null && after !== null && after <= before
    })
    if (stalled) facts.push({ id: 'stalled', text: '프로젝트는 실행해 왔는데 3주째 Key Result가 그대로예요. Pivot이 필요한지 보세요.' })
  }

  if (goal.end) {
    const total = daysBetween(goal.start, goal.end)
    const progress = goalProgress(ws, goalId, today)
    if (total > 0 && progress !== null) {
      const elapsed = Math.min(1, Math.max(0, daysBetween(goal.start, today) / total))
      if (elapsed - progress >= 0.3) facts.push({ id: 'behind', text: `기간은 ${percent(elapsed)} 지났고 달성도는 ${percent(progress)}예요. Revise가 필요한지 보세요.` })
    }
  }

  return facts
}
