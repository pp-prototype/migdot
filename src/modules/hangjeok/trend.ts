import { addDays, type Day, type Measurement, type Workspace } from './model'

/** Analysis defaults from the proposal. They are product settings, not clinical thresholds. */
export const WINDOW_DAYS = 7
export const MIN_DAYS = 3

/**
 * One value per day: the measurement the user marked as representative, otherwise the latest one that day.
 * The originals stay in the workspace untouched.
 */
export function representatives(measurements: Measurement[]): Map<Day, Measurement> {
  const byDay = new Map<Day, Measurement>()
  for (const m of measurements) {
    const current = byDay.get(m.day)
    if (!current) { byDay.set(m.day, m); continue }
    if (current.representative) continue
    if (m.representative || m.time > current.time) byDay.set(m.day, m)
  }
  return new Map([...byDay].sort(([a], [b]) => a.localeCompare(b)))
}

export const dailyValues = (measurements: Measurement[]): Map<Day, number> =>
  new Map([...representatives(measurements)].map(([day, m]) => [day, m.weightKg]))

export type WindowAverage = { avg: number | null; days: number }

/** Average of the days measured in the window ending on `end`. Missing days are not filled in. */
export function windowAverage(values: Map<Day, number>, end: Day, size = WINDOW_DAYS, minDays = MIN_DAYS): WindowAverage {
  const picked: number[] = []
  for (let i = 0; i < size; i++) {
    const value = values.get(addDays(end, -i))
    if (value !== undefined) picked.push(value)
  }
  return { avg: picked.length >= minDays ? picked.reduce((a, b) => a + b, 0) / picked.length : null, days: picked.length }
}

export type Trend = {
  current: WindowAverage
  previous: WindowAverage
  /** Current minus previous 7-day average; null unless both have enough days. */
  delta: number | null
  baseline: number | null
  /** Current average minus the baseline. */
  sinceBaseline: number | null
  total: number
  lastDay: Day | null
}

export function trendOf(ws: Workspace, today: Day): Trend {
  const values = dailyValues(ws.measurements)
  const current = windowAverage(values, today)
  const previous = windowAverage(values, addDays(today, -WINDOW_DAYS))
  const delta = current.avg !== null && previous.avg !== null ? current.avg - previous.avg : null
  const days = [...values.keys()]
  const baseline = ws.settings.baselineKg ?? (days.length ? values.get(days[0])! : null)
  return {
    current,
    previous,
    delta,
    baseline,
    sinceBaseline: current.avg !== null && baseline !== null ? current.avg - baseline : null,
    total: ws.measurements.length,
    lastDay: days.at(-1) ?? null,
  }
}

/** The rolling average for every day from `from` to `to`; null where there is not enough data. */
export function averageLine(values: Map<Day, number>, from: Day, to: Day): { day: Day; avg: number | null }[] {
  const line: { day: Day; avg: number | null }[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) line.push({ day, avg: windowAverage(values, day).avg })
  return line
}

export type Direction = 'down' | 'up' | 'flat' | 'unknown'
/** Under 0.2kg either way reads as flat: smaller moves are within day-to-day noise. */
export function directionOf(delta: number | null): Direction {
  if (delta === null) return 'unknown'
  if (delta <= -0.2) return 'down'
  if (delta >= 0.2) return 'up'
  return 'flat'
}
export const directionLabels: Record<Direction, string> = { down: '줄어드는 흐름', up: '늘어난 흐름', flat: '비슷한 흐름', unknown: '판단 유보' }

/** What to say about the trend. Nothing here tells the user to eat less or train more. */
export function trendNote(trend: Trend): string {
  if (trend.current.avg === null) return `최근 7일 측정이 ${trend.current.days}일이라 판단을 미룹니다. 더 재는 것은 선택입니다.`
  if (trend.delta === null) return '지난주 측정이 부족해 이번 주와 비교하지 않습니다.'
  const direction = directionOf(trend.delta)
  if (direction === 'up') return '한 주의 변화로 결론 내리지 않습니다. 여러 주 이어지면 항해 회의에서 식사 만족도·활동·수면을 함께 봅니다.'
  if (direction === 'down') return '줄어드는 흐름입니다. 생활 부담이 크지 않은지 함께 살펴봅니다.'
  return '비슷한 흐름입니다. 유지도 항해입니다.'
}
