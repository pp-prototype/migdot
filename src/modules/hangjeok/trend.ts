import type { Metric, Training } from '../../../supabase/functions/_shared/drill.ts'
import { judge } from '../../../supabase/functions/_shared/drill.ts'
import { addDays, daysBetween, type Day, type Measurement, type Workspace } from './model'

const WINDOW_DAYS = 7
const MIN_DAYS = 3

/** One weight per day: the one marked as representative, otherwise the latest that day. */
export function dailyValues(measurements: Measurement[]): Map<Day, number> {
  const byDay = new Map<Day, Measurement>()
  for (const m of measurements) {
    const current = byDay.get(m.day)
    if (!current || (!current.representative && (m.representative || m.time > current.time))) byDay.set(m.day, m)
  }
  return new Map([...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, m]) => [day, m.weightKg]))
}

/** Average of the days measured in the 7 days ending on `end`; null under three days. Missing days are not filled in. */
export function weekAverage(values: Map<Day, number>, end: Day): number | null {
  const picked = Array.from({ length: WINDOW_DAYS }, (_, i) => values.get(addDays(end, -i))).filter(v => v !== undefined)
  return picked.length >= MIN_DAYS ? picked.reduce((a, b) => a + b, 0) / picked.length : null
}

export type Point = { day: Day; value: number }
export const metricNames: Record<Metric, string> = { fat: '체지방량', weight: '체중', waist: '허리둘레' }
export const metricUnits: Record<Metric, string> = { fat: 'kg', weight: 'kg', waist: 'cm' }
export const show = (metric: Metric, value: number) => `${value.toFixed(1)}${metricUnits[metric]}`

/** The judged line of a metric: weight as its 7-day average, because one day swings by a kilo or two. */
export function seriesOf(ws: Workspace, metric: Metric): Point[] {
  if (metric === 'weight') {
    const values = dailyValues(ws.measurements)
    return [...values.keys()].flatMap(day => {
      const value = weekAverage(values, day)
      return value === null ? [] : [{ day, value }]
    })
  }
  const key = metric === 'fat' ? 'fatKg' : 'waistCm'
  return (ws.training?.body ?? []).flatMap(b => (b[key] === null ? [] : [{ day: b.day, value: b[key] }])).sort((a, b) => a.day.localeCompare(b.day))
}

/** Planned pace per week. For weight it stays at the slow end of the usual 0.5–1kg, and under 0.7% of the body. */
const paceOf = (metric: Metric, from: number) => (metric === 'weight' ? Math.min(0.5, from * 0.007) : metric === 'fat' ? 0.4 : 0.5)

export type Aim = {
  metric: Metric
  from: number
  target: number
  since: Day
  /** Arrival at the planned pace, before any slip. */
  planned: Day
  /** Missed days since: each one moves the arrival by a day. */
  missed: number
  /** Planned days (events) since: expected, small delays. */
  events: number
  arrival: Day
  pace: number
}

/** 도착 예정일. Moves with days not returned to, never with one day's weight. Null without a target, a baseline or a prescription. */
export function aimOf(ws: Workspace, today: Day): Aim | null {
  const t = ws.training
  const first = t?.prescriptions[0]
  if (!t || !first || t.medical || t.goal.target === null) return null
  const { metric, target } = t.goal
  const since = t.goal.since > first.since ? t.goal.since : first.since
  const series = seriesOf(ws, metric)
  const base = series.filter(p => p.day <= since).at(-1) ?? series[0]
  if (!base || base.value <= target) return null
  const pace = paceOf(metric, base.value)
  const planned = addDays(since, Math.ceil(((base.value - target) / pace) * 7))
  const { missed, events } = slipsBetween(t, since, today)
  return { metric, from: base.value, target, since, planned, missed, events, arrival: addDays(planned, missed + events), pace }
}

export function slipsBetween(t: Training, since: Day, today: Day) {
  let missed = 0, events = 0
  for (let day = since; day < today; day = addDays(day, 1)) {
    const verdict = judge(t, day, today)
    if (verdict === 'missed') missed++
    if (verdict === 'planned') events++
  }
  return { missed, events }
}

/** What the last four weeks really did, per week; null until two points are at least two weeks apart. */
export function actualPace(ws: Workspace, metric: Metric, today: Day): number | null {
  const recent = seriesOf(ws, metric).filter(p => p.day >= addDays(today, -35) && p.day <= today)
  if (recent.length < 2) return null
  const span = daysBetween(recent[0].day, recent.at(-1)!.day)
  return span >= 14 ? ((recent.at(-1)!.value - recent[0].value) / span) * 7 : null
}
/** Arrival if the measured pace went on; null when the line is not going down. */
export function measuredArrival(ws: Workspace, aim: Aim, today: Day): Day | null {
  const pace = actualPace(ws, aim.metric, today)
  const now = seriesOf(ws, aim.metric).at(-1)?.value
  if (pace === null || pace > -0.05 || now === undefined) return null
  return addDays(today, Math.max(0, Math.ceil(((now - aim.target) / -pace) * 7)))
}

export type Milestone = { step: number; value: number; reached: Day | null }
/** Four marks on the way to the target. A mark once reached stays, even if the line goes back up. */
export function milestonesOf(ws: Workspace, aim: Aim): Milestone[] {
  const series = seriesOf(ws, aim.metric).filter(p => p.day >= aim.since)
  return [1, 2, 3, 4].map(step => {
    const value = aim.from - ((aim.from - aim.target) * step) / 4
    return { step, value, reached: series.find(p => p.value <= value + 1e-9)?.day ?? null }
  })
}

/** Why the arrival is where it is. */
export function readableAim(aim: Aim): string {
  const parts = [aim.missed && `복귀하지 않은 ${aim.missed}일`, aim.events && `신고한 행사 ${aim.events}일`].filter(Boolean)
  return parts.length ? `${parts.join(', ')}만큼 밀렸다.` : '밀린 날 없이 계획대로다.'
}
