import { addDays, daysBetween } from './model'
import type { Move, Training } from './training'

export function summarize(t: Training, today: string, days: 1 | 7 | 30) {
  const from = addDays(today, 1 - days)
  const within = (item: { day: string }) => item.day >= from && item.day <= today
  const moves = t.moves.filter(within)
  const meals = t.meals.filter(m => within(m) && m.slot !== 'snack')
  const reviewed = meals.filter(m => m.foods?.length)
  return {
    days, meals: meals.length, planned: Math.min(days, Math.max(0, daysBetween(t.enlistedAt, today) + 1)) * t.slots.length,
    reviewed: reviewed.length,
    protein: reviewed.filter(m => m.foods?.includes('protein')).length,
    veg: reviewed.filter(m => m.foods?.includes('veg')).length,
    carb: reviewed.filter(m => m.foods?.includes('carb')).length,
    activeDays: new Set(moves.map(m => m.day)).size,
    minutes: moves.reduce((n, m) => n + m.minutes, 0),
    sets: moves.reduce((n, m) => n + (m.sets?.length ?? 0), 0),
  }
}

export function volume(sets: NonNullable<Move['sets']>) {
  return Math.round(sets.reduce((sum, set) => sum + set.kg * set.reps, 0) * 100) / 100
}

export function exerciseHistory(moves: Move[], exercise: string) {
  const totals = new Map<string, NonNullable<Move['sets']>>()
  for (const move of moves) {
    if (move.exercise !== exercise || !move.sets?.length) continue
    totals.set(move.day, [...(totals.get(move.day) ?? []), ...move.sets])
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([day, sets]) => ({
    day, sets, kg: volume(sets), reps: sets.reduce((sum, set) => sum + set.reps, 0),
  }))
}
