import { addDays, emptyWorkspace, type Day, type Workspace } from './model'
import { defaultSnacks, type Amount, type Meal, type Move, type Training } from './training'

export type SampleStage = 'before' | 'measure' | 'verdict' | 'train'
export const sampleStages: { id: SampleStage; label: string }[] = [
  { id: 'before', label: '입소 전' }, { id: 'measure', label: '측정 중' }, { id: 'verdict', label: '판정하는 날' }, { id: 'train', label: '훈련 중' },
]

/** Amounts by meal over a week: S small, N normal, L large, x not eaten. */
const week = { breakfast: 'xSNxNSx', lunch: 'NNLNNNL', dinner: 'LNLLNNL' }
const codes: Record<string, Amount> = { x: 'none', S: 'small', N: 'normal', L: 'large' }

/** Fixed numbers so the preview and its tests always look the same. */
export function sampleWorkspace(today: Day, stage: SampleStage = 'train'): Workspace {
  const base = emptyWorkspace()
  const age = { before: 0, measure: 5, verdict: 14, train: 37 }[stage]
  const start = addDays(today, -age)
  const measurements: Workspace['measurements'] = []
  for (let i = 0; i < Math.max(age, 10); i++) {
    if (i % 3 === 2) continue
    const wobble = [0.3, -0.2, 0.1, 0.4, -0.3][i % 5]
    measurements.push({ id: `w${i}`, day: addDays(today, i - Math.max(age, 10)), time: '07:20', weightKg: Math.round((84.6 - Math.max(0, i - 10) * 0.1 + wobble) * 10) / 10, source: 'scale', conditions: '', representative: false })
  }
  const ws: Workspace = { ...base, settings: { ...base.settings, onboarded: true }, measurements }
  if (stage === 'before') return ws

  const judged = addDays(start, 14)
  const meals: Meal[] = []
  const moves: Move[] = []
  // Training days follow the prescription; two were missed and one was a reported wedding.
  const missed = [addDays(today, -12), addDays(today, -16)]
  const wedding = addDays(today, -5)
  const adjusted = [addDays(today, -3), addDays(today, -9)]
  for (let i = 0; i < age; i++) {
    const day = addDays(start, i)
    const trained = stage === 'train' && day >= judged
    const amounts = trained
      ? { breakfast: 'x', lunch: adjusted.includes(day) || day === wedding ? 'L' : 'N', dinner: day === wedding ? 'L' : adjusted.includes(day) ? 'S' : 'N' }
      : { breakfast: week.breakfast[i % 7], lunch: week.lunch[i % 7], dinner: week.dinner[i % 7] }
    const add = (slot: 'breakfast' | 'lunch' | 'dinner', time: string) => meals.push({ id: `${slot}${i}`, day, time, slot, amount: codes[amounts[slot]], photo: null })
    add('breakfast', '08:10'); add('lunch', '12:30')
    if (!missed.includes(day)) add('dinner', '19:10')
    if (!trained && i % 3 === 0) meals.push({ id: `snack${i}`, day, time: '22:10', slot: 'snack', amount: 'normal', photo: null })
    if (trained ? !missed.includes(day) && day !== wedding : i % 4 === 1) moves.push({ id: `move${i}`, day, kind: trained ? 'walk' : 'strength', minutes: trained ? 20 : 50 })
  }
  if (stage === 'train') {
    meals.push({ id: 'now-b', day: today, time: '08:10', slot: 'breakfast', amount: 'none', photo: null }, { id: 'now-l', day: today, time: '12:40', slot: 'lunch', amount: 'large', photo: null })
  } else meals.push({ id: 'now-b', day: today, time: '08:10', slot: 'breakfast', amount: 'small', photo: null })
  const training: Training = {
    version: 1, enlistedAt: start, signature: '홍길동', slots: ['breakfast', 'lunch', 'dinner'], habit: 'none', noMove: false, medical: false,
    goal: { metric: 'weight', target: 78, since: start },
    prescriptions: stage === 'train' ? [{ since: judged, minutes: 10, mealStep: 1 }] : [], declinedAt: null, meals, moves,
    hungers: [2, 4, 6, 8, 11].filter(back => back < age).map((back, i) => ({ id: `h${i}`, day: addDays(today, -back), at: `${addDays(today, -back)}T${i === 2 ? '06' : '13'}:20:00Z`, outcome: i % 2 ? 'snack' as const : 'passed' as const, ...(i % 2 ? { snack: '삶은 달걀' } : {}) })),
    planned: stage === 'train' ? [{ day: wedding, title: '친구 결혼식', reportedAt: addDays(wedding, -3) }] : [],
    body: [], snacks: defaultSnacks,
  }
  return { ...ws, training }
}
