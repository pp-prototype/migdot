import { supabase } from '../../shared/lib/supabase'
import type { TodayView } from '../../shared/today/today'
import { blank, normalize, project, type StoredShape, type Workspace } from './forecast'
import { money } from './format'
import { dayTotal, recordStreak } from './journal'

export async function loadWallet(owner: string): Promise<Workspace> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const { data, error } = await supabase.from('meta_wallet_workspaces').select('workspace').eq('owner_id', owner).maybeSingle()
  if (error) throw error
  return data ? normalize((data as { workspace: StoredShape }).workspace) : blank
}

export function walletView(w: Workspace, today: string): TodayView {
  const { daily } = project(w.plan, today)
  const day = w.journal[today]
  const spent = day ? dayTotal(day) : null
  const streak = recordStreak(w.journal, today)
  const record = { label: '지출 기록', to: '/meta-wallet?go=add' }
  const detail = [spent ? `오늘 ${spent.counted}건 기록` : '오늘 기록 전', streak > 1 && `${streak}일 연속`].filter(Boolean).join(' · ')
  if (daily === null) return { headline: '생활비 계산 전', detail: '잔액과 기간을 정하면 오늘 쓸 돈이 보여요', action: { label: '잔액 입력', to: '/meta-wallet' } }
  const left = daily - (spent?.amount ?? 0)
  return { headline: left >= 0 ? `오늘 ${money(left)} 남았어요` : `오늘 ${money(-left)} 넘었어요`, detail, action: record }
}
