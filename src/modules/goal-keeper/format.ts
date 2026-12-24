import { distance, readsLikeChore, shortfall, weekHours, weeksGiven, type Day, type Design, type Metric, type Result, type Step } from '../../../supabase/functions/_shared/plan.ts'

const seoulDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
export const seoulToday = (): Day => seoulDate.format(Date.now())
const number = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 })
export const num = (n: number) => number.format(n)
export const times = (ratio: number) => `${number.format(Math.round(ratio * 10) / 10)}배`
/** 7.5 → 7시간 30분 */
export function hoursLabel(hours: number) {
  const minutes = Math.round(hours * 60), h = Math.floor(minutes / 60), m = minutes % 60
  return [h > 0 && `${num(h)}시간`, m > 0 && `${m}분`].filter(Boolean).join(' ') || '0시간'
}
/** The year shows only when it is not this one. */
export const dateLabel = (day: Day, today: Day) => `${day.slice(0, 4) === today.slice(0, 4) ? '' : `${day.slice(0, 4)}년 `}${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`
export const weekdays = ['월', '화', '수', '목', '금', '토', '일']
export const parts = ['아침', '낮', '저녁']
export const resultLabels: Record<Result, string> = { done: '달성', part: '일부', miss: '미달' }

export const metricLabel = (m: Metric) => (m.kind === 'thing' ? m.name : `${m.name} ${num(m.from)}${m.unit}에서 ${num(m.to)}${m.unit}까지`)
/** An amount in the units of the staircase: the number's unit, or hours of work. */
export const amountLabel = (d: Design, n: number) => (d.metric?.kind === 'number' ? `${num(n)}${d.metric.unit}` : hoursLabel(n))
export const missingLabel = (d: Design, today: Day) => amountLabel(d, shortfall(d, today))
export function actLabel(d: Design) {
  if (!d.act) return ''
  return d.metric?.kind === 'number' ? `${d.act.what}, ${hoursLabel(d.act.hours)}에 ${amountLabel(d, d.act.amount ?? 0)}` : `${d.act.what}, 모두 ${hoursLabel(distance(d) ?? 0)}`
}
/** 화 저녁 2시간, 토 아침 2시간 */
export const slotsLabel = (d: Design) => (d.slots ?? []).map(slot => `${weekdays[slot.day - 1]} ${parts[slot.part]} ${hoursLabel(slot.hours)}`).join(', ')
export const weekLabel = (d: Design) => `한 주 ${hoursLabel(weekHours(d))}`

/** A typed number, or null. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '')
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null
}

export type Entry = { step: Step; label: string; value: string }
/** The drawing's title block: every answer so far, in the order it was asked. */
export function entries(d: Design, today: Day): Entry[] {
  return [
    { step: 'title' as const, label: '목표', value: d.title },
    d.metric && { step: 'metric' as const, label: '지표', value: metricLabel(d.metric) + (readsLikeChore(d.metric) && !d.resultOk ? ' (확인 필요)' : '') },
    !!d.drift && { step: 'drift' as const, label: '지킬 것', value: d.drift },
    d.act && { step: 'act' as const, label: '할 일', value: actLabel(d) },
    !!d.slots?.length && { step: 'slots' as const, label: '여유', value: `한 주 ${hoursLabel(weekHours(d))}: ${slotsLabel(d)}` },
    !!d.giveUp && { step: 'giveUp' as const, label: '빠지는 것', value: d.giveUp },
    !!d.due && { step: 'due' as const, label: '기한', value: `${dateLabel(d.due, today)}, ${weeksGiven(d, today)}주` },
    !!d.verdict && d.verdict.value !== undefined && { step: 'title' as const, label: '실제', value: amountLabel(d, d.verdict.value) },
  ].filter(entry => !!entry)
}
