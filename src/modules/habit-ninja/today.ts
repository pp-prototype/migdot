import type { TodayView } from '../../shared/today/today'
import { routineProgress, type Workspace } from '../execution-tracker/workspace'

export function habitView(w: Workspace): TodayView {
  const items = routineProgress(w)
  const left = items.filter(item => !item.checked)
  const action = { label: '루틴 체크', to: '/habit-ninja' }
  if (!items.length) return { headline: '아직 루틴이 없어요', detail: '작은 루틴 하나로 시작해 보세요', action: { label: '루틴 만들기', to: '/habit-ninja' } }
  if (!left.length) return { headline: '오늘 루틴을 모두 했어요', detail: `${items.length}개 실천`, action: { label: '실천 기록', to: '/habit-ninja/records' } }
  return { headline: `남은 루틴 ${left.length} / ${items.length}`, detail: left.map(item => item.routine.title).join(', '), action }
}
