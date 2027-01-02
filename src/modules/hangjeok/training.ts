import {
  checkDay, judge, leftToday, mealsOn, moveName, plannedOn, prescriptionOn, returnCall, slotNames, slotOrder, MOVE_CAP,
  type Amount, type Habit, type Hunger, type Meal, type Metric, type Move, type MoveKind, type Prescription, type Slot, type Training, type Verdict,
} from '../../../supabase/functions/_shared/drill.ts'
import type { TodayView } from '../../shared/today/today'
import { addDays, clock, daysBetween, isDay, josa, newId, weekdayOf, type Day, type Workspace } from './model'
import { metricNames } from './trend'

export * from '../../../supabase/functions/_shared/drill.ts'

export const MEASURE_DAYS = 14
/** The trainer judges only with enough complete days; otherwise measuring goes on. */
export const MEASURE_MIN = 7
export const HUNGER_WAIT_MS = 10 * 60_000
/** Trips and holidays, not a way around the return. */
export const PLANNED_RUN = 3

export const amountNames: Record<Amount, string> = { none: '안 먹음', small: '적음', normal: '보통', large: '많음' }
export const fullnessNames = { 1: '아직 배고픔', 2: '딱 좋음', 3: '배부름', 4: '너무 배부름' } as const
export const foodNames = { protein: '단백질', veg: '채소', carb: '탄수화물' } as const
export const moveNames: Record<MoveKind, string> = { walk: '걷기', cardio: '유산소', strength: '근력' }
export const habitNames: Record<Habit, string> = { none: '안 한다', strength: '근력만', cardio: '유산소만', both: '둘 다' }
export const stepNames: Record<1 | 2 | 3, string> = { 1: '사진과 양', 2: '사진, 양, 배부름', 3: '사진, 양, 배부름, 영양' }
export const defaultSnacks = ['삶은 달걀', '플레인 요거트', '방울토마토', '두부']

const ranges: Record<Metric, [number, number]> = { fat: [1, 150], weight: [25, 300], waist: [40, 200] }
export function readNumber(metric: Metric, text: string): number {
  const value = Number(text.trim().replace(',', '.'))
  const [min, max] = ranges[metric]
  if (!text.trim() || !Number.isFinite(value) || value < min || value > max) throw new Error(`${josa(metricNames[metric], '은', '는')} ${min}에서 ${max} 사이 숫자로 적어라.`)
  return Math.round(value * 10) / 10
}

/* ---- enlisting ---- */

export type Enlistment = { workoutDays?: number[]; signature: string; slots: Slot[]; habit: Habit; noMove: boolean; medical: boolean; metric: Metric; target: number | null }

export function enlist(ws: Workspace, form: Enlistment, today: Day): Workspace {
  const signature = form.signature.trim()
  if (!signature) throw new Error('이름을 적어야 입소한다.')
  if (!form.slots.length) throw new Error('하루에 먹는 끼니를 하나는 골라라.')
  const training: Training = {
    version: 1, enlistedAt: today, signature: signature.slice(0, 20), slots: slotOrder.filter(s => form.slots.includes(s)), habit: form.habit,
    workoutDays: form.noMove ? [] : form.workoutDays ?? [],
    noMove: form.noMove, medical: form.medical, goal: { metric: form.metric, target: form.target, since: today },
    prescriptions: [], declinedAt: null, meals: [], moves: [], hungers: [], planned: [], body: ws.training?.body ?? [], snacks: ws.training?.snacks ?? defaultSnacks,
  }
  return { ...ws, training }
}

/* ---- records. Only today's can be written: any time before 4 a.m. is still today. ---- */

const change = (ws: Workspace, make: (t: Training) => Partial<Training>): Workspace => {
  if (!ws.training) throw new Error('입소가 먼저다.')
  return { ...ws, training: { ...ws.training, ...make(ws.training) } }
}

/** One record per slot a day (writing again replaces it); snacks add up. */
export function recordMeal(ws: Workspace, meal: Omit<Meal, 'id'>): Workspace {
  return change(ws, t => ({
    meals: [...t.meals.filter(m => meal.slot === 'snack' || m.day !== meal.day || m.slot !== meal.slot), { ...meal, id: newId() }],
  }))
}
export const removeMeal = (ws: Workspace, id: string) => change(ws, t => ({ meals: t.meals.filter(m => m.id !== id) }))
export const recordMove = (ws: Workspace, move: Omit<Move, 'id'>) => change(ws, t => ({ moves: [...t.moves, { ...move, id: newId() }] }))
export const removeMove = (ws: Workspace, id: string) => change(ws, t => ({ moves: t.moves.filter(m => m.id !== id) }))

export function recordWeight(ws: Workspace, day: Day, time: string, weightKg: number): Workspace {
  return { ...ws, measurements: [...ws.measurements, { id: newId(), day, time, weightKg, source: 'manual', conditions: '', representative: false }] }
}
export function recordBody(ws: Workspace, day: Day, patch: Partial<Omit<Training['body'][number], 'id' | 'day'>>): Workspace {
  return change(ws, t => {
    const same = t.body.find(b => b.day === day) ?? { id: newId(), day, fatKg: null, waistCm: null }
    return { body: [...t.body.filter(b => b.day !== day), { ...same, ...patch }].sort((a, b) => a.day.localeCompare(b.day)) }
  })
}

/* ---- 배고파 ---- */

export const openHunger = (t: Training, day: Day): Hunger | null => t.hungers.filter(h => h.day === day && h.outcome === null).at(-1) ?? null
export const startHunger = (ws: Workspace, day: Day, now: number) => change(ws, t => (openHunger(t, day) ? {} : { hungers: [...t.hungers, { id: newId(), day, at: new Date(now).toISOString(), outcome: null }] }))
export const endHunger = (ws: Workspace, id: string, outcome: 'passed' | 'snack', snack?: string) =>
  change(ws, t => ({ hungers: t.hungers.map(h => (h.id === id ? { ...h, outcome, ...(snack ? { snack } : {}) } : h)) }))

/* ---- 행사 신고 ---- */

export function plan(ws: Workspace, day: Day, title: string, today: Day): Workspace {
  return change(ws, t => {
    if (!title.trim()) throw new Error('무슨 일인지 적어라.')
    if (!isDay(day) || day < today) throw new Error('지난 날은 신고할 수 없다.')
    if (day > addDays(today, 90)) throw new Error('석 달 안의 날만 신고한다.')
    if (plannedOn(t, day)) throw new Error('이미 신고한 날이다.')
    if (day === today && checkDay(t, day).adjustment) throw new Error('이미 어긋난 뒤다. 신고 말고 조정을 따라라.')
    let run = 1
    for (let d = addDays(day, -1); plannedOn(t, d); d = addDays(d, -1)) run++
    for (let d = addDays(day, 1); plannedOn(t, d); d = addDays(d, 1)) run++
    if (run > PLANNED_RUN) throw new Error(`이어서 ${PLANNED_RUN}일까지만 신고한다. 그 사이에 복귀가 있어야 한다.`)
    return { planned: [...t.planned, { day, title: title.trim().slice(0, 40), reportedAt: today }].sort((a, b) => a.day.localeCompare(b.day)) }
  })
}
/** A day that has begun keeps its report. */
export const unplan = (ws: Workspace, day: Day, today: Day) => change(ws, t => (day <= today ? {} : { planned: t.planned.filter(p => p.day !== day) }))

/* ---- measuring → verdict → prescription ---- */

export function measuring(t: Training, today: Day) {
  let recorded = 0
  for (let d = t.enlistedAt; d < today; d = addDays(d, 1)) if (!checkDay(t, d).missing.length) recorded++
  const day = daysBetween(t.enlistedAt, today) + 1
  return { day, recorded, ready: !t.prescriptions.length && day > MEASURE_DAYS && recorded >= MEASURE_MIN, until: addDays(t.enlistedAt, MEASURE_DAYS) }
}

export type Finding = { head: string; facts: string[] }
export function findings(t: Training): Finding {
  const mains = t.slots.map(slot => {
    const eaten = t.meals.filter(m => m.slot === slot && m.amount !== 'none')
    return { slot, total: eaten.length, large: eaten.filter(m => m.amount === 'large').length }
  })
  const worst = [...mains].sort((a, b) => b.large - a.large)[0]
  const days = new Set(t.meals.map(m => m.day)).size || 1
  const snacks = t.meals.filter(m => m.slot === 'snack' && m.amount !== 'none').length
  const moves = new Set(t.moves.map(m => m.day)).size
  const facts = mains.map(m => `${slotNames[m.slot]} ${m.total}번 가운데 많음 ${m.large}번`)
  facts.push(`간식 ${snacks}번, 움직인 날 ${moves}일`)
  const band = hungerBand(t)
  if (band) facts.push(`배고픔은 ${band}에 가장 잦다`)
  const head = worst && worst.large >= 2 ? `${slotNames[worst.slot]}이 가장 자주 많다. 거기부터 잡는다.`
    : snacks / days >= 1.5 ? '끼니보다 간식이 잦다. 거기부터 잡는다.' : '양은 고르다. 움직임부터 늘린다.'
  return { head, facts }
}

export function firstPrescription(t: Training, today: Day): Prescription {
  return { since: today, minutes: t.noMove ? 0 : t.habit === 'strength' ? 5 : 10, mealStep: 1 }
}
export const accept = (ws: Workspace, next: Prescription) => change(ws, t => ({ prescriptions: [...t.prescriptions.filter(p => p.since !== next.since), next], declinedAt: null }))
export const decline = (ws: Workspace, today: Day) => change(ws, () => ({ declinedAt: today }))

export function moveAdvice(t: Training): string {
  if (t.noMove) return '운동은 처방하지 않는다. 허락이 나면 준비에서 바꿔라.'
  return { none: '밥 먹고 바로 나가서 걸어라.', strength: '근력 운동 끝나면 바로. 쉬는 날도 한다.', cardio: '근력 기초도 일주일에 두 번 넣어라.', both: '하던 운동이면 된다.' }[t.habit]
}

const kept = (v: Verdict) => v === 'kept' || v === 'adjusted'
/** Two weeks on one prescription with at least 12 days kept: a bigger minute or a closer look at the meal. Offered, never imposed. */
export function nextStep(t: Training, today: Day): Prescription | null {
  const now = t.prescriptions.at(-1)
  if (!now || daysBetween(now.since, today) < 14 || (t.declinedAt && daysBetween(t.declinedAt, today) < 14)) return null
  let good = 0
  for (let i = 1; i <= 14; i++) if (kept(judge(t, addDays(today, -i), today))) good++
  if (good < 12) return null
  const before = t.prescriptions.at(-2)
  const mealTurn = now.mealStep < 3 && (!before || before.mealStep === now.mealStep || now.minutes === 0 || now.minutes >= MOVE_CAP)
  if (mealTurn) return { since: today, minutes: now.minutes, mealStep: (now.mealStep + 1) as 2 | 3 }
  return now.minutes > 0 && now.minutes < MOVE_CAP ? { since: today, minutes: Math.min(MOVE_CAP, now.minutes + 5), mealStep: now.mealStep } : null
}

/* ---- today's board ---- */

export type Order = {
  key: Slot | 'snack' | 'move'
  label: string
  /** What was first on the board. */
  text: string
  /** What the trainer wrote over it; null while the first line stands. */
  rewrite: string | null
  done: boolean
  /** What was recorded, once it was. */
  record: string | null
}

export function ordersOf(t: Training, day: Day): Order[] {
  const check = checkDay(t, day)
  const meals = mealsOn(t, day)
  const training = check.phase === 'train'
  const free = !!plannedOn(t, day)
  const adj = check.broken ? null : check.adjustment
  const lastRest = adj?.rest.at(-1)
  const orders: Order[] = t.slots.map(slot => {
    const meal = meals.find(m => m.slot === slot)
    const rewrite = !adj?.rest.includes(slot) ? null
      : t.medical ? '의료진 기준대로, 거르지 않기'
        : slot === lastRest ? '평소의 반, 단백질 먼저' : '평소대로, 단백질 먼저'
    return {
      key: slot, label: slotNames[slot], text: !training ? '먹던 대로, 적기만' : free ? '즐기고 적기' : t.medical ? '의료진 기준대로' : '평소대로',
      rewrite, done: !!meal && check.skipped !== slot, record: meal ? `${amountNames[meal.amount]}, ${clock(meal.time)}` : null,
    }
  })
  const snacks = meals.filter(m => m.slot === 'snack' && m.amount !== 'none')
  orders.push({ key: 'snack', label: '간식', text: !training ? '먹으면 적기' : free ? '자유' : '한 번까지', rewrite: adj ? '없음. 배고프면 버튼부터' : null,
    done: false, record: snacks.length ? `${snacks.length}번` : null })
  const base = prescriptionOn(t, day)?.minutes ?? 0
  if (training ? base : !t.noMove) {
    orders.push({ key: 'move', label: '운동', text: training ? `${moveName(t.habit)} ${base}분` : t.workoutDays?.includes(weekdayOf(day)) ? '오늘 운동 예정' : '종류와 시간 기록', rewrite: training && check.moveGoal > base && !check.broken ? `${moveName(t.habit)} ${check.moveGoal}분` : null,
      done: training && check.moved >= check.moveGoal, record: t.moves.some(m => m.day === day) ? t.moves.filter(m => m.day === day).map(m => `${moveNames[m.kind]} ${m.minutes}분`).join(', ') : null })
  }
  return orders
}

/** The meal to write next: by the clock, but never past one that is still missing. */
export function nextSlot(t: Training, day: Day, time: string): Slot | null {
  const missing = checkDay(t, day).missing
  const due = missing.filter(slot => ({ breakfast: '04:00', lunch: '10:30', dinner: '16:00' })[slot] <= time)
  return due.at(-1) ?? missing[0] ?? null
}

export type Speech = { head: string; tail: string; loud: boolean }
/** The trainer's line: facts and the next action. Never the body, never willpower, never a list of past failures. */
export function speech(t: Training, today: Day): Speech {
  const check = checkDay(t, today)
  const verdict = judge(t, today, today)
  const left = leftToday(t, today).join(', ')
  const planned = plannedOn(t, today)
  if (check.phase === 'measure') {
    const m = measuring(t, today)
    if (check.done) return { head: '오늘 식사 기록 완료. 올라잇!', tail: '내일도 평소대로 식사하고 기록하세요.', loud: false }
    if (m.day > MEASURE_DAYS) return { head: `다 적은 날이 ${m.recorded}일이다. ${MEASURE_MIN}일이면 처방한다.`, tail: `오늘 남은 것은 ${left}.`, loud: false }
    return { head: '오늘도 정진.', tail: `오늘 남은 항목 · ${left}`, loud: false }
  }
  if (verdict === 'adjusted') return { head: '오늘도 지켰다.', tail: '어긋난 하루를 오늘 안에 되찾았다.', loud: true }
  if (verdict === 'kept') return { head: '오늘 바닥, 끝.', tail: '쉬어라. 내일 다시 한다.', loud: false }
  if (planned) return { head: `오늘은 계획된 날이다. ${planned.title}.`, tail: '즐겨라. 내일 바닥은 의무다.', loud: false }
  if (verdict === 'lost') return { head: '오늘은 놓쳤다.', tail: '벌충하지 마라. 내일 바닥이 복귀다.', loud: true }
  if (check.skipped) return { head: '거른 것은 조정이 아니다.', tail: `${josa(slotNames[check.skipped], '은', '는')} 적게라도 먹고 다시 적어라.`, loud: true }
  if (check.adjustment) {
    const { cause } = check.adjustment
    const why = cause.amount === 'large' ? `${slotNames[cause.slot]}이 많았다.` : '간식이 더 들어갔다.'
    return { head: `${why} 남은 오늘을 다시 짠다.`, tail: '이대로 하면 오늘은 완료다.', loud: true }
  }
  const back = returnCall(t, today)
  if (back?.from === 'planned') return { head: `${back.title}, 끝났다. 오늘 복귀한다.`, tail: `바닥은 ${left}.`, loud: true }
  if (back) return { head: '복귀했다. 오늘 바닥부터 한다.', tail: `바닥은 ${left}.`, loud: true }
  return { head: `남은 것은 ${left}.`, tail: '오늘 안이면 완료다.', loud: false }
}

export type DayMark = { day: Day; verdict: Verdict; planned: boolean }
export function weekMarks(t: Training, today: Day, weeksBack = 0): DayMark[] {
  const monday = addDays(today, 1 - weekdayOf(today) - weeksBack * 7)
  return Array.from({ length: 7 }, (_, i) => { const day = addDays(monday, i); return { day, verdict: judge(t, day, today), planned: !!plannedOn(t, day) } })
}
export const markNames: Record<Verdict, string> = { before: '아직', kept: '지킴', adjusted: '조정 완료', planned: '계획된 날', open: '진행 중', lost: '놓침', missed: '놓침' }
export const keptCount = (marks: DayMark[]) => marks.filter(m => kept(m.verdict)).length

/** 'two-hour' band with the most 배고파 presses, once there are at least four. */
export function hungerBand(t: Training): string | null {
  if (t.hungers.length < 4) return null
  const counts = new Map<number, number>()
  for (const h of t.hungers) { const hour = Math.floor(((Date.parse(h.at) / 3_600_000 + 9) % 24) / 2) * 2; counts.set(hour, (counts.get(hour) ?? 0) + 1) }
  const [hour] = [...counts].sort((a, b) => b[1] - a[1])[0]
  return `${hour}시에서 ${hour + 2}시 사이`
}

/** The main board's card. It never shows a weight. */
export function hangjeokView(ws: Workspace, today: Day): TodayView {
  const t = ws.training
  const action = (label: string) => ({ label, to: '/hangjeok' })
  if (!t) return { headline: '아직 입소 전이다', detail: '네 가지만 답하면 시작한다', action: action('입소하기') }
  if (measuring(t, today).ready) return { headline: '2주를 다 쟀다', detail: '판정을 듣고 처방을 받아라', action: action('판정 듣기') }
  const { head, tail } = speech(t, today)
  const over = ['kept', 'adjusted', 'lost'].includes(judge(t, today, today)) || !leftToday(t, today).length
  return { headline: head, detail: tail, action: action(over ? '보드 보기' : '기록하기') }
}
