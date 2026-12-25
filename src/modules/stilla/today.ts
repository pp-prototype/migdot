import type { Day } from '../../../supabase/functions/_shared/penpal.ts'
import type { TodayView } from '../../shared/today/today'
import type { Workspace } from './workspace'

export function stillaView({ penpal, words }: Workspace, today: Day): TodayView {
  if (!penpal?.friend) return { headline: '펜팔 친구를 만나 보세요', detail: words.length ? `담은 단어 ${words.length}개로 엽서가 와요` : undefined, action: { label: '첫인사 받기', to: '/stilla' } }
  const last = penpal.mail.at(-1), { nameKo } = penpal.friend
  if (last?.readAt && last.day >= today) return last.reply
    ? { headline: `오늘 ${nameKo}에게 답장했어요`, action: { label: '편지 보기', to: '/stilla' } }
    : { headline: '오늘 엽서를 읽었어요', detail: '답장은 쓰고 싶은 날만', action: { label: '엽서 보기', to: '/stilla' } }
  return { headline: `${nameKo}의 엽서가 와 있어요`, detail: '읽는 데 1분', action: { label: '엽서 읽기', to: '/stilla' } }
}
