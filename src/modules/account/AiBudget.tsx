import { useEffect, useState } from 'react'
import { supabase } from '../../shared/lib/supabase'
import { modules } from '../../shell/modules'

type Budget = {
  used: number; limit: number; cap: number; warnings: number
  services: { service: string; calls: number; billed: number; reserved: number }[]
}
const money = (micros: number) => `$${(micros / 1e6).toFixed(5)} (약 ${Math.round(micros * 1330 / 1e6).toLocaleString('ko-KR')}원)`

export default function AiBudget() {
  const [budget, setBudget] = useState<Budget>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    async function refresh() {
      if (!supabase || document.hidden) return
      const { data, error } = await supabase.rpc('ai_budget_summary')
      if (!active) return
      setFailed(!!error || !Array.isArray(data?.services))
      if (!error && Array.isArray(data?.services)) setBudget(data)
    }
    void refresh()
    const timer = window.setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  if (failed) return <p>AI 비용을 불러오지 못했습니다.</p>
  if (!budget) return null
  return <section className="member-card" aria-label="AI 비용">
    {budget.used >= budget.limit * 0.8 && <p role="alert">이번 달 전체 AI 예산의 80% 이상을 사용했습니다.</p>}
    {budget.warnings > 0 && <p role="alert">극기 개인 예산의 80% 이상을 사용한 계정이 {budget.warnings}개입니다.</p>}
    <details>
      <summary>이번 달 AI 비용 · 예약 포함 {money(budget.used)}</summary>
      <p>전체 한도 {money(budget.limit)} · 극기 개인 한도 {money(budget.cap)}</p>
      {budget.services.map(row => <p key={row.service}>
        <strong>{modules.find(m => m.id === row.service)?.title ?? row.service}</strong> · {row.calls}회 · 사용 {money(row.billed)} · 예약 및 미확정 {money(row.reserved)}
      </p>)}
      <small>한국 시간 기준 · 원화는 1달러당 1,330원으로 환산한 추정치입니다.</small>
    </details>
  </section>
}
