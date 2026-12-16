import { isDay, newId, type Day, type Measurement, type Mode, type Workspace } from './model'
import { addRule } from './log'
import { addPort, noCriteria } from './voyage'

/** Plausible human weight in kg; anything outside is a typo, not a measurement. */
export const WEIGHT_RANGE = [20, 400] as const

export type MeasurementInput = { day: Day; time: string; weightKg: number; source: Measurement['source']; conditions: string }

function clean(input: MeasurementInput): MeasurementInput {
  if (!isDay(input.day)) throw new Error('날짜를 확인해 주세요.')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) throw new Error('시각을 확인해 주세요.')
  if (!Number.isFinite(input.weightKg) || input.weightKg < WEIGHT_RANGE[0] || input.weightKg > WEIGHT_RANGE[1]) throw new Error(`체중은 ${WEIGHT_RANGE[0]}~${WEIGHT_RANGE[1]}kg 사이로 적어 주세요.`)
  return { ...input, weightKg: Math.round(input.weightKg * 10) / 10, conditions: input.conditions.trim() }
}

export function addMeasurement(ws: Workspace, input: MeasurementInput): Workspace {
  return { ...ws, measurements: [...ws.measurements, { id: newId(), representative: false, ...clean(input) }] }
}

export function editMeasurement(ws: Workspace, id: string, input: MeasurementInput): Workspace {
  const value = clean(input)
  return { ...ws, measurements: ws.measurements.map(m => (m.id === id ? { ...m, ...value, representative: m.day === value.day && m.representative } : m)) }
}

export const removeMeasurement = (ws: Workspace, id: string): Workspace => ({ ...ws, measurements: ws.measurements.filter(m => m.id !== id) })

/** One representative per day; choosing it again clears the choice (the latest then counts). */
export function toggleRepresentative(ws: Workspace, id: string): Workspace {
  const target = ws.measurements.find(m => m.id === id)
  if (!target) return ws
  return {
    ...ws,
    measurements: ws.measurements.map(m => (m.day !== target.day ? m : { ...m, representative: m.id === id ? !m.representative : false })),
  }
}

export type SetupInput = {
  purpose: string
  rules: { title: string; modes: Mode[] }[]
  reviewDay: number
  firstPort: string
  constraints: string
  weightVisible: boolean
}

/** Onboarding needs one rule and a review day; everything about health is optional. */
export function completeSetup(ws: Workspace, input: SetupInput, today: Day): Workspace {
  const rules = input.rules.filter(r => r.title.trim())
  if (!rules.length) throw new Error('작은 약속을 하나 이상 적어 주세요.')
  if (!Number.isInteger(input.reviewDay) || input.reviewDay < 1 || input.reviewDay > 7) throw new Error('항해 회의 요일을 골라 주세요.')
  let next: Workspace = {
    ...ws,
    settings: { ...ws.settings, onboarded: true, reviewDay: input.reviewDay, constraints: input.constraints.trim(), weightVisible: input.weightVisible },
    purpose: { content: input.purpose.trim(), visible: true },
  }
  for (const rule of rules) next = addRule(next, rule.title, rule.modes, today)
  const port = input.firstPort.trim()
  if (port) next = addPort(next, { title: port, note: '', criteria: { ...noCriteria(), minDays: 14 } }, today)
  return next
}
