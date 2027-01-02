import { isDay, newId, type Workspace } from './model'
import { dailyValues } from './trend'
import { recordBody } from './training'

export const metrics = {
  weightKg: ['체중', 'kg', 25, 300],
  muscleKg: ['골격근량', 'kg', 0.1, 300],
  fatKg: ['체지방량', 'kg', 1, 150],
  fatPct: ['체지방률', '%', 0.1, 100],
  waistCm: ['허리둘레', 'cm', 40, 200],
} as const
export type BodyMetric = keyof typeof metrics
export const metricKeys = Object.keys(metrics) as BodyMetric[]
export type BodyValues = Partial<Record<BodyMetric, number>>

export function bodyHistory(ws: Workspace) {
  const days = new Map<string, BodyValues>()
  for (const [day, weightKg] of dailyValues(ws.measurements)) days.set(day, { weightKg })
  for (const { day, fatKg, waistCm, muscleKg, fatPct } of ws.training!.body) {
    days.set(day, { ...days.get(day), fatKg: fatKg ?? undefined, waistCm: waistCm ?? undefined, muscleKg, fatPct })
  }
  return days
}

export function saveBodyValues(ws: Workspace, day: string, today: string, time: string, values: BodyValues) {
  if (!isDay(day) || day > today) throw new Error('오늘까지의 측정일을 선택하세요.')
  for (const key of metricKeys) {
    const v = values[key]
    const [name, unit, min, max] = metrics[key]
    if (v !== undefined && (!Number.isFinite(v) || v < min || v > max)) throw new Error(`${name} 입력 범위는 ${min}~${max}${unit}입니다.`)
  }
  const { weightKg, ...other } = values
  const combined = { ...bodyHistory(ws).get(day), ...values }
  if (combined.weightKg != null && (combined.muscleKg ?? 0) + (combined.fatKg ?? 0) > combined.weightKg) {
    throw new Error('골격근량과 체지방량의 합이 체중보다 큽니다. 입력값을 확인하세요.')
  }
  const next = Object.keys(other).length ? recordBody(ws, day, other) : ws
  if (weightKg === undefined) return next
  // Keep scale/manual readings, but make this explicit entry the day's representative.
  const previous = ws.measurements.find(m => m.day === day && m.source === 'inbody')
  const measurements = ws.measurements.filter(m => m !== previous).map(m => m.day === day && m.representative ? { ...m, representative: false } : m)
  return { ...next, measurements: [...measurements, { id: previous?.id ?? newId(), day, time, weightKg, source: 'inbody' as const, conditions: previous?.conditions ?? '', representative: true }] }
}
