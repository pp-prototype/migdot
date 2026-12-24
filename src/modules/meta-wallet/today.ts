import type { TodayView } from '../../shared/today/today'
import { dailyMoney, daysBetween, dueDay, measureState, missedWeeks, needsReason, pendingPayday, playLeft, stageNames, stageProgress, type Program } from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money } from './format'

/** The card on the hub: the terminal's own line for today. */
export function walletView(p: Program | null, today: string): TodayView {
  const to = '/meta-wallet'
  if (!p || !p.reports.length) return { headline: '한 달에 얼마를 모을 수 있는지 압니까?', detail: '4주 동안 재고 판정합니다.', action: { label: p ? '첫 보고' : '개통하기', to } }
  const detail = `${p.stage}단계 ${stageNames[p.stage]}, ${stageProgress(p, today)}`
  if (needsReason(p.reports.at(-1)!)) return { headline: '계획과 다릅니다. 이유를 보고하세요.', detail, action: { label: '이유 보고', to } }
  if (measureState(p, today).ready) return { headline: '측정이 끝났습니다. 하나를 고르세요.', detail, action: { label: '판정서 보기', to } }
  if (pendingPayday(p, today)) return { headline: '월급날입니다. 지시대로 이체하세요.', detail, action: { label: '지시서 보기', to } }
  const missed = missedWeeks(p, today), due = dueDay(p)
  if (missed) return { headline: `${missed}주 치 보고가 없습니다.`, detail: '한 번의 보고로 이어집니다.', action: { label: '보고하기', to } }
  if (today >= due) return { headline: today === due ? '보고하는 날입니다.' : `보고가 ${daysBetween(due, today)}일 늦었습니다.`, detail, action: { label: '보고하기', to } }
  if (p.play === null) return { headline: '측정하는 중입니다. 평소대로 쓰세요.', detail: `다음 보고 ${dateLabel(due)}`, action: { label: '단말기 보기', to } }
  return { headline: `이번 주 놀 돈 ${money(playLeft(p))}`, detail: `생활비 하루 ${money(dailyMoney(p, today).amount)}. ${detail}`, action: { label: '단말기 보기', to } }
}
