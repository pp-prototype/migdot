import type { TodayView } from '../../shared/today/today'
import { formatDay, weekdayNames, type Day, type Workspace } from './model'
import { activeGoals, nextReview, planOf, todayReviews } from './rules'

export function keeperView(ws: Workspace, today: Day): TodayView {
  const projects = ws.projects.filter(p => p.state === 'active')
  const planned = projects.filter(p => planOf(p, today).today).length
  const detail = projects.length ? `오늘 할 일 적은 프로젝트 ${planned} / ${projects.length}` : '진행 중인 프로젝트가 없어요'
  const due = todayReviews(ws, today)
  if (due.length) return { headline: `오늘 점검 · ${due[0].title}`, detail, action: { label: '점검하기', to: `/goal-keeper/review/${due[0].id}` } }
  if (!activeGoals(ws).length) return { headline: '진행 중인 Objective가 없어요', detail: 'Objective를 정하면 점검 요일을 함께 잡아 드려요', action: { label: 'Objective 정하기', to: '/goal-keeper/goals/new' } }
  const next = nextReview(ws, today)
  const goal = next && ws.goals.find(g => g.id === next.goalId)
  return {
    headline: next && goal ? `다음 점검 · ${formatDay(next.day)} ${weekdayNames[goal.reviewDay!]}` : '오늘은 점검이 없어요',
    detail,
    action: { label: '오늘 열기', to: '/goal-keeper' },
  }
}
