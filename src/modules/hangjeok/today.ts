import type { TodayView } from '../../shared/today/today'
import { formatDayWithWeekday, type Day, type Workspace } from './model'
import { practice } from './log'
import { reviewDue, upcomingReview } from './review'

/** The main board's card. It never shows a weight: the board is a glance, not a scale. */
export function hangjeokView(ws: Workspace, today: Day): TodayView {
  if (!ws.settings.onboarded) return { headline: '아직 출항 전이에요', detail: '작은 약속 하나와 항해 회의 요일이면 시작할 수 있어요', action: { label: '출항 준비', to: '/hangjeok' } }
  const p = practice(ws, today, today)
  const log = p.applicable ? `오늘 일지 ${p.recorded} / ${p.applicable} 기록` : '오늘은 적용할 약속이 없어요'
  if (reviewDue(ws, today)) return { headline: '오늘은 주간 항해 회의 날', detail: log, action: { label: '회의 열기', to: '/hangjeok/review' } }
  return { headline: log, detail: `다음 항해 회의 · ${formatDayWithWeekday(upcomingReview(ws, today))}`, action: { label: '일지 쓰기', to: '/hangjeok/log' } }
}
