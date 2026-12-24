import { awaits, isOpen, type Day, type Design } from '../../../supabase/functions/_shared/plan.ts'
import type { TodayView } from '../../shared/today/today'
import { dateLabel } from './format'

export function studioView(designs: Design[], today: Day): TodayView {
  const ended = designs.filter(d => awaits(d, today))
  if (ended.length) return { headline: '계획대로 됐습니까?', detail: `기한이 끝난 설계도: ${ended[0].title}`, action: { label: '판정하기', to: `/goal-keeper/${ended[0].id}` } }
  const draft = designs.find(d => !d.confirmedAt)
  const open = designs.filter(isOpen).sort((a, b) => a.due!.localeCompare(b.due!))
  const next = open.length ? `다음 판정은 ${dateLabel(open[0].due!, today)}입니다.` : undefined
  if (draft) return { headline: `그리다 만 설계도: ${draft.title}`, detail: next, action: { label: '이어서 답하기', to: `/goal-keeper/${draft.id}` } }
  if (open.length) return { headline: next!, detail: open[0].title, action: { label: '설계도 보기', to: `/goal-keeper/${open[0].id}` } }
  return { headline: '무엇을 이루고 싶습니까?', action: { label: '설계 시작하기', to: '/goal-keeper/new' } }
}
