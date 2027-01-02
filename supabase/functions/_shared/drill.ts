/*
 * 1일 1극기: how one day is judged, shared by the app (src/modules/hangjeok/) and the push sender.
 * No imports: the Edge Function (Deno), Vite and the Playwright tests (Node) all load this file.
 * Rules: docs/meetings/2026-12-24-hangjeok-r5.md.
 */

export type Slot = 'breakfast' | 'lunch' | 'dinner'
/** 'none' says the meal was not eaten; it is a record too. */
export type Amount = 'none' | 'small' | 'normal' | 'large'
export type Food = 'protein' | 'veg' | 'carb'
/** How full: 1 still hungry, 2 just right, 3 full, 4 too full. */
export type Fullness = 1 | 2 | 3 | 4
export type Meal = {
  id: string; day: string; time: string; slot: Slot | 'snack'; amount: Amount
  photo: string | null; dishes?: string; fullness?: Fullness; foods?: Food[]
}
export type MoveKind = 'walk' | 'cardio' | 'strength'
export type Move = { id: string; day: string; kind: MoveKind; minutes: number; exercise?: string; sets?: { kg: number; reps: number }[] }
export type Habit = 'none' | 'strength' | 'cardio' | 'both'
/** Starts applying on `since`; older days keep being judged by the prescription they had. minutes 0: no exercise asked. */
export type Prescription = { since: string; minutes: number; mealStep: 1 | 2 | 3 }
export type PlannedDay = { day: string; title: string; reportedAt: string }
export type Hunger = { id: string; day: string; at: string; outcome: 'passed' | 'snack' | null; snack?: string }
export type Metric = 'fat' | 'weight' | 'waist'

export type Training = {
  version: 1
  enlistedAt: string
  signature: string
  workoutDays?: number[] // Personal schedule, Monday = 1. Independent of daily coaching rules.
  slots: Slot[]
  habit: Habit
  /** Exercise is limited: no movement is prescribed. */
  noMove: boolean
  /** A doctor's plan comes first: no portions and no arrival date from the trainer. */
  medical: boolean
  goal: { metric: Metric; target: number | null; since: string }
  prescriptions: Prescription[]
  /** The next step was offered and turned down that day. */
  declinedAt: string | null
  meals: Meal[]
  moves: Move[]
  hungers: Hunger[]
  planned: PlannedDay[]
  body: { id: string; day: string; fatKg: number | null; waistCm: number | null; muscleKg?: number; fatPct?: number }[]
  snacks: string[]
}

export const slotOrder: Slot[] = ['breakfast', 'lunch', 'dinner']
export const slotNames: Record<Slot | 'snack', string> = { breakfast: '아침', lunch: '점심', dinner: '저녁', snack: '간식' }
export const MOVE_CAP = 30
/** An adjustment adds this once, however much was eaten: it adjusts the day, it does not burn off the meal. */
export const MOVE_EXTRA = 10

const DAY_MS = 86_400_000
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)

export const prescriptionOn = (t: Training, day: string): Prescription | null =>
  t.prescriptions.filter(p => p.since <= day).at(-1) ?? null

/** Strength work counts toward the floor only for someone who already does both. */
export const movedOn = (t: Training, day: string) => t.moves
  .filter(m => m.day === day && (m.kind !== 'strength' || t.habit === 'both')).reduce((sum, m) => sum + m.minutes, 0)

export const mealsOn = (t: Training, day: string) => t.meals.filter(m => m.day === day)
  .sort((a, b) => a.time.localeCompare(b.time) || (a.id < b.id ? -1 : 1))
export const plannedOn = (t: Training, day: string) => t.planned.find(p => p.day === day) ?? null

export type Adjustment = {
  /** The meal that set it off. */
  cause: Meal
  /** Slots still to come after it when it was made. */
  rest: Slot[]
}
export type Check = {
  phase: 'measure' | 'train'
  /** Slots without a record. */
  missing: Slot[]
  moveGoal: number
  moved: number
  adjustment: Adjustment | null
  /** The adjustment was not followed and no meal is left to follow a new one. */
  broken: boolean
  /** A skipped meal after an adjustment does not count as following it. */
  skipped: Slot | null
  done: boolean
}

/** When a meal is usually over; an unrecorded one is still to come before that. */
const slotEnds: Record<Slot, string> = { breakfast: '11:00', lunch: '15:30', dinner: '28:00' }
const later = (cause: Meal, slots: Slot[], seen: Set<string>) => slotOrder.filter(slot => slots.includes(slot)
  && (cause.slot === 'snack' ? !seen.has(slot) && slotEnds[slot] > cause.time : slotOrder.indexOf(slot) > slotOrder.indexOf(cause.slot)))

/** Reads the day's meals in order: each slip makes a new adjustment while a meal is still to come. */
export function checkDay(t: Training, day: string): Check {
  const prescription = prescriptionOn(t, day)
  const meals = mealsOn(t, day)
  const recorded = new Set<string>(meals.map(m => m.slot))
  const missing = slotOrder.filter(slot => t.slots.includes(slot) && !recorded.has(slot))
  const moved = movedOn(t, day)
  if (!prescription) return { phase: 'measure', missing, moveGoal: 0, moved, adjustment: null, broken: false, skipped: null, done: !missing.length }

  let adjustment: Adjustment | null = null
  let broken = false
  let snacks = 0
  if (!plannedOn(t, day)) {
    const seen = new Set<string>()
    for (const meal of inOrder(meals)) {
      seen.add(meal.slot)
      if (meal.slot === 'snack' && meal.amount !== 'none') snacks++
      const slip = meal.amount === 'large' || (meal.slot === 'snack' && meal.amount !== 'none' && (snacks > 1 || adjustment !== null))
      if (!slip) continue
      const rest = later(meal, t.slots, seen)
      if (adjustment && !rest.length) broken = true
      adjustment = { cause: meal, rest }
    }
  }
  const skipped = adjustment?.rest.find(slot => meals.some(m => m.slot === slot && m.amount === 'none')) ?? null
  const moveGoal = prescription.minutes && adjustment && !t.medical ? Math.max(prescription.minutes, Math.min(MOVE_CAP, prescription.minutes + MOVE_EXTRA)) : prescription.minutes
  return { phase: 'train', missing, moveGoal, moved, adjustment, broken, skipped, done: !broken && !skipped && !missing.length && moved >= moveGoal }
}

/** Meals by slot, with snacks placed by their time: a lunch written down late still comes before dinner. */
function inOrder(meals: Meal[]): Meal[] {
  const mains = slotOrder.flatMap(slot => meals.filter(m => m.slot === slot))
  const list = [...mains]
  for (const snack of meals.filter(m => m.slot === 'snack')) {
    let at = 0
    list.forEach((m, i) => { if (m.time <= snack.time) at = i + 1 })
    list.splice(at, 0, snack)
  }
  return list
}

/** kept · adjusted (kept after an adjustment) · planned (reported beforehand) · open (today, not finished) · lost (today, cannot be finished) · missed · before */
export type Verdict = 'before' | 'kept' | 'adjusted' | 'planned' | 'open' | 'lost' | 'missed'

export function judge(t: Training, day: string, today: string): Verdict {
  if (day < t.enlistedAt || day > today) return 'before'
  const check = checkDay(t, day)
  // With nothing left to do after a heavy last meal, the day is kept but nothing was won back.
  if (check.done) return check.adjustment && (check.adjustment.rest.length || check.moveGoal) ? 'adjusted' : 'kept'
  if (plannedOn(t, day)) return 'planned'
  if (day === today) return check.broken ? 'lost' : 'open'
  // Enlisting in the evening cannot fail the day it started.
  return day === t.enlistedAt ? 'before' : 'missed'
}

/** Days in a row, ending yesterday, that were missed. */
export function missedRun(t: Training, today: string): number {
  let n = 0
  while (judge(t, shiftDay(today, -1 - n), today) === 'missed') n++
  return n
}

export type ReturnCall = { from: 'missed' | 'planned'; days: number; title: string }
/** Today's floor is the return: yesterday was missed or was a planned day. */
export function returnCall(t: Training, today: string): ReturnCall | null {
  const yesterday = shiftDay(today, -1)
  const verdict = judge(t, yesterday, today)
  if (verdict === 'missed') return { from: 'missed', days: missedRun(t, today), title: '' }
  if (verdict === 'planned') return { from: 'planned', days: 1, title: plannedOn(t, yesterday)!.title }
  return null
}

/** What is left of today's floor, in the trainer's words: ['저녁 기록', '걷기 10분']. */
export function leftToday(t: Training, day: string): string[] {
  const check = checkDay(t, day)
  const left = check.missing.map(slot => `${slotNames[slot]} 기록`)
  const minutes = check.moveGoal - check.moved
  if (minutes > 0) left.push(`${moveName(t.habit)} ${minutes}분`)
  return left
}
export const moveName = (habit: Habit) => (habit === 'none' ? '걷기' : habit === 'both' ? '운동' : '유산소')

export function readTraining(workspace: unknown): Training | null {
  const training = (workspace as { training?: Training } | null)?.training
  return training?.version === 1 && Array.isArray(training.meals) && Array.isArray(training.prescriptions) ? training : null
}
