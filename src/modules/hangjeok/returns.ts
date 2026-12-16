import { newId, type Day, type ReturnLog, type ReturnTrigger, type Workspace } from './model'

export const triggerLabels: Record<ReturnTrigger, string> = {
  overate: '계획보다 많이 먹었어요',
  missed: '운동을 걸렀어요',
  weight: '체중이 늘어 불안해요',
  tired: '많이 지쳤어요',
}

/** Short, doable, and never a compensation (no fasting, no extra training, no calorie cuts). */
export const triggerGuides: Record<ReturnTrigger, string> = {
  overate: '한 끼로 항해가 끝나지 않습니다. 다음 식사는 평소처럼 먹어요. 굶거나 운동을 더 하지 않아도 됩니다.',
  missed: '쉬어 간 날로 인정해요. 다음 예정된 운동부터 다시 시작합니다.',
  weight: '하루의 숫자는 물결입니다. 다시 재지 않아도 됩니다. 정해 둔 항해 회의 날에 추세로 확인해요.',
  tired: '규칙적인 식사와 휴식이 먼저입니다. 힘들면 가까운 사람이나 전문가에게 도움을 청해도 됩니다.',
}

export const nextActions: Record<ReturnTrigger, string[]> = {
  overate: ['다음 식사를 평소처럼 먹기', '오늘 일지의 다음 약속 하나 지키기'],
  missed: ['다음 예정된 운동부터 하기', '오늘은 정박일로 바꾸고 쉬기'],
  weight: ['항해 회의 날까지 다시 재지 않기', '나침반(나의 이유) 다시 읽기'],
  tired: ['오늘은 정박일로 바꾸고 쉬기', '제때 한 끼 챙겨 먹기', '도움을 청할 사람에게 연락하기'],
}

export function openReturn(ws: Workspace, trigger: ReturnTrigger, today: Day): { ws: Workspace; id: string } {
  const id = newId()
  const entry: ReturnLog = { id, trigger, status: 'open', openedAt: today, nextAction: '', plannedAt: null, resumedAt: null }
  return { ws: { ...ws, returns: [...ws.returns, entry] }, id }
}

function update(ws: Workspace, id: string, from: ReturnLog['status'][], patch: (r: ReturnLog) => Partial<ReturnLog>): Workspace {
  const target = ws.returns.find(r => r.id === id)
  if (!target) throw new Error('복귀 기록을 찾을 수 없습니다.')
  if (!from.includes(target.status)) throw new Error('이미 마무리한 복귀입니다.')
  return { ...ws, returns: ws.returns.map(r => (r.id === id ? { ...r, ...patch(r) } : r)) }
}

/** open → planned: a plan is only a plan; it does not count as being back. */
export function planReturn(ws: Workspace, id: string, nextAction: string, today: Day): Workspace {
  const action = nextAction.trim()
  if (!action) throw new Error('다음 행동을 하나 골라 주세요.')
  return update(ws, id, ['open', 'planned'], () => ({ status: 'planned', nextAction: action, plannedAt: today }))
}

/** planned → resumed: only the user can say they are back on course. */
export const confirmReturn = (ws: Workspace, id: string, today: Day) => update(ws, id, ['planned'], () => ({ status: 'resumed', resumedAt: today }))
export const dismissReturn = (ws: Workspace, id: string) => update(ws, id, ['open', 'planned'], () => ({ status: 'dismissed' }))

export const pendingReturns = (ws: Workspace) => ws.returns.filter(r => r.status === 'open' || r.status === 'planned')

export type ReturnStats = { events: number; resumed: number; unconfirmed: number; rate: number | null }
/** Return rate counts confirmed returns only; plans and dismissed events are shown apart. */
export function returnStats(ws: Workspace, from: Day, to: Day): ReturnStats {
  const inPeriod = ws.returns.filter(r => r.openedAt >= from && r.openedAt <= to && r.status !== 'dismissed')
  const resumed = inPeriod.filter(r => r.status === 'resumed').length
  return { events: inPeriod.length, resumed, unconfirmed: inPeriod.length - resumed, rate: inPeriod.length ? resumed / inPeriod.length : null }
}
