// 렌즈: the rules of a project board. Pure functions shared by the app and, later, the notice scheduler.
// Chores come back every period and fill 짬 (immersion); achievements are cleared once and are the only thing that raises the level.
import { seoulDay } from './daily-dots.ts'

export type Day = string
export type LensType = 'AREA' | 'PLAY' | 'BOSS' | 'SKILL' | 'CREATE' | 'FIRST' | 'FINISH' | 'REACH'
export type Minutes = { min: number; expected: number; max: number }
export type Achievement = {
  id: string; title: string; type: LensType; reward: number; after: string[]; icon?: string; prep?: number; unlock: string
  memory?: { note: string; featured: boolean; best?: boolean }
  estimate?: Minutes; confidence?: 'low' | 'mid' | 'high'; points?: number
}
export type Chore = { id: string; title: string; note: string; minutes: number; feeds?: string; icon?: string; wide?: boolean }
export type Press = { chore: string; day: Day; at: string }
export type GrowthMetric = { label: string; start: string; current: string }
export type Clear = { snapshot?: { tier: string; points: number; missions: number; chores: number }; achievement: string; day: Day; at: string; minutes: number | null }
export type Capture = { achievement: string; path: string; at: string }
/** Only these explicitly reviewed values can appear in the members directory. */
export type Showcase = {
  alias_name: string; subject: string; goal: string; intro: string; tier: string
  completed: number; total: number; highlights: string[]; upcoming: string[]; published: string
}
export type Project = {
  showcase?: Showcase & { visible: true }
  id: string; subject: string; goal: string; createdAt: string; resetWeekday: number; weeklyHours: number
  startLevel: number; maxLevel: number; focus: number; focusSetAt: string; status: 'active' | 'paused' | 'closed'
  achievements: Achievement[]; chores: Chore[]; presses: Press[]; clears: Clear[]; captures: Capture[]
  focusHistory: { level: number; reachedAt: string }[]
  metrics?: GrowthMetric[]
  season?: { startAt: string; weeks: number }; tiers?: Tier[]; photo?: string; analysis?: { prompt: string; raw: string; at: string }
}
/** One rung of the season ladder. The name comes from TIER_NAMES by position. */
export type Tier = { need: number; gate?: string; required?: string[]; outcome?: string; reward?: string }
export type LensWorkspace = { version: 1; profile?: { name: string; photo?: string }; activeProject: string | null; projects: Project[] }

export const JJ_PER_LEVEL = 10

export const emptyWorkspace = (): LensWorkspace => ({ version: 1, activeProject: null, projects: [] })

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Only the shape the table's check also holds; projects are trusted as this app wrote them. */
export function readWorkspace(json: unknown): LensWorkspace | null {
  if (!isObject(json) || json.version !== 1 || !Array.isArray(json.projects)) return null
  if (json.activeProject !== null && typeof json.activeProject !== 'string') return null
  return json as LensWorkspace
}

const DAY = 86_400_000
const time = (day: Day) => Date.parse(`${day}T00:00:00Z`)
const dayOf = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)

/** The first day of the period that holds `day`: the last reset weekday on or before it. */
export function periodStart(day: Day, resetWeekday: number): Day {
  const weekday = new Date(time(day)).getUTCDay()
  return dayOf(time(day) - ((weekday - resetWeekday + 7) % 7) * DAY)
}

const cleared = (p: Project, id: string) => p.clears.some(item => item.achievement === id)

export function levelOf(p: Project): number {
  const rewards = p.achievements.filter(a => cleared(p, a.id)).reduce((sum, a) => sum + a.reward, 0)
  return Math.min(p.maxLevel, p.startLevel + rewards)
}

export function jjOf(p: Project) {
  const minutes = p.presses.reduce((sum, item) => sum + (p.chores.find(chore => chore.id === item.chore)?.minutes ?? 0), 0)
  const count = p.presses.length
  return { count, level: Math.floor(count / JJ_PER_LEVEL), inLevel: count % JJ_PER_LEVEL, minutes }
}

/** A prerequisite that no longer exists does not hold anything back. */
export function statusOf(p: Project, id: string): 'cleared' | 'open' | 'locked' {
  if (cleared(p, id)) return 'cleared'
  const achievement = p.achievements.find(a => a.id === id)
  const known = new Set(p.achievements.map(a => a.id))
  return achievement?.after.every(before => !known.has(before) || cleared(p, before)) ?? true ? 'open' : 'locked'
}

export function prepOf(p: Project, id: string): number {
  const feeding = new Set(p.chores.filter(chore => chore.feeds === id).map(chore => chore.id))
  const count = p.presses.filter(item => feeding.has(item.chore)).length
  return Math.min(count, p.achievements.find(a => a.id === id)?.prep ?? 0)
}

export function choreDone(p: Project, choreId: string, today: Day): boolean {
  const period = periodStart(today, p.resetWeekday)
  return p.presses.some(item => item.chore === choreId && periodStart(item.day, p.resetWeekday) === period)
}

export function press(p: Project, choreId: string, at: Date): Project {
  const day = seoulDay(at)
  if (choreDone(p, choreId, day)) return p
  return { ...p, presses: [...p.presses, { chore: choreId, day, at: at.toISOString() }] }
}

export function unpress(p: Project, choreId: string, today: Day): Project {
  const period = periodStart(today, p.resetWeekday)
  const presses = p.presses.filter(item => !(item.chore === choreId && periodStart(item.day, p.resetWeekday) === period))
  return presses.length === p.presses.length ? p : { ...p, presses }
}

export function clear(p: Project, id: string, at: Date, minutes?: number): Project {
  const achievement = p.achievements.find(a => a.id === id)
  if (!achievement || statusOf(p, id) !== 'open') return p
  const next: Project = {
    ...p, clears: [...p.clears, { achievement: id, day: seoulDay(at), at: at.toISOString(), minutes: minutes ?? achievement.estimate?.expected ?? null }],
  }
  next.clears[next.clears.length - 1].snapshot = {
    tier: TIER_NAMES[tierOf(next)] ?? '입문', points: pointsFor(achievement),
    missions: next.achievements.filter(a => cleared(next, a.id)).length, chores: next.presses.length,
  }
  if (levelOf(next) < p.focus || p.focusHistory.some(item => item.level === p.focus)) return next
  return { ...next, focusHistory: [...p.focusHistory, { level: p.focus, reachedAt: at.toISOString() }] }
}

/** Takes the clear back; the photo and the focus record stay. */
export function unclear(p: Project, id: string): Project {
  return cleared(p, id) ? { ...p, clears: p.clears.filter(item => item.achievement !== id) } : p
}

export function setFocus(p: Project, level: number, at: Date): Project {
  return { ...p, focus: level, focusSetAt: at.toISOString() }
}

/* ---- the board ---- */

export type Size = 's1' | 's2w' | 's2' | 's4'
export type BoardAchievement = { achievement: Achievement; status: 'cleared' | 'open' | 'locked'; prep: number; size: Size; capture?: Capture }
export type BoardChore = { chore: Chore; done: boolean; size: 's1' | 's2w' }

export function sizeOf(a: Achievement): Size {
  if (a.reward >= 2) return 's4'
  return a.type === 'BOSS' || a.type === 'FINISH' ? 's2' : 's2w'
}

/** Open cards, the locked ones that open next, and what was cleared since the current focus was set. */
export function boardOf(p: Project, today: Day) {
  const achievements: BoardAchievement[] = p.achievements.flatMap(achievement => {
    const status = statusOf(p, achievement.id)
    const shown = status === 'open'
      || (status === 'locked' && achievement.after.every(before => statusOf(p, before) !== 'locked'))
      || (status === 'cleared' && p.clears.some(item => item.achievement === achievement.id && item.at >= p.focusSetAt))
    if (!shown) return []
    const capture = status === 'cleared' ? p.captures.find(item => item.achievement === achievement.id) : undefined
    return [{ achievement, status, prep: prepOf(p, achievement.id), size: sizeOf(achievement), ...(capture ? { capture } : {}) }]
  })
  const chores: BoardChore[] = p.chores.map(chore => ({ chore, done: choreDone(p, chore.id, today), size: chore.wide ? 's2w' : 's1' }))
  return { achievements, chores }
}

/* ---- stopping and stalling ---- */

export const IDLE_DAYS = 14
export const STALL_JJ = 20

export function stateOf(p: Project, today: Day): 'active' | 'stalled' | 'idle' {
  const last = [seoulDay(new Date(p.createdAt)), ...p.presses.map(item => item.day), ...p.clears.map(item => item.day)].sort().at(-1)!
  if ((time(today) - time(last)) / DAY >= IDLE_DAYS) return 'idle'
  const lastClear = p.clears.map(item => item.at).sort().at(-1) ?? ''
  return p.presses.filter(item => item.at > lastClear).length >= STALL_JJ ? 'stalled' : 'active'
}

/* ---- checks before saving a hand-made board ---- */

export type Problem = { kind: 'cycle'; ids: string[] } | { kind: 'missing'; id: string; ref: string } | { kind: 'reward'; total: number; maxLevel: number }

function firstCycle(achievements: Achievement[]): string[] | null {
  const byId = new Map(achievements.map(a => [a.id, a]))
  const done = new Set<string>()
  const visit = (id: string, path: string[]): string[] | null => {
    const at = path.indexOf(id)
    if (at >= 0) return [...path.slice(at), id]
    if (done.has(id) || !byId.has(id)) return null
    for (const before of byId.get(id)!.after) {
      const found = visit(before, [...path, id])
      if (found) return found
    }
    done.add(id)
    return null
  }
  for (const a of achievements) {
    const found = visit(a.id, [])
    if (found) return found
  }
  return null
}

export function problemsOf(p: Project): Problem[] {
  const problems: Problem[] = []
  const cycle = firstCycle(p.achievements)
  if (cycle) problems.push({ kind: 'cycle', ids: cycle })
  const known = new Set(p.achievements.map(a => a.id))
  for (const a of p.achievements) for (const ref of a.after) if (!known.has(ref)) problems.push({ kind: 'missing', id: a.id, ref })
  for (const chore of p.chores) if (chore.feeds && !known.has(chore.feeds)) problems.push({ kind: 'missing', id: chore.id, ref: chore.feeds })
  const total = p.achievements.reduce((sum, a) => sum + a.reward, 0)
  if (!p.tiers && p.startLevel + total !== p.maxLevel) problems.push({ kind: 'reward', total, maxLevel: p.maxLevel })
  return problems
}

/* ---- the system's voice: facts only ---- */

export type LensEvent =
  | { kind: 'level'; from: number; to: number; unlock: string }
  | { kind: 'focus'; level: number }
  | { kind: 'jj'; level: number; hours: number }
  | { kind: 'achievement'; title: string; unlock: string }
  | { kind: 'locked'; needs: string[] }
  | { kind: 'tier'; from: string; to: string; outcome: string }

export function systemLine(e: LensEvent): string {
  switch (e.kind) {
    case 'level': return `[SYSTEM] Lv.${e.from} → Lv.${e.to}. 이제 할 수 있는 것: ${e.unlock}`
    case 'focus': return `[SYSTEM] 초점 Lv.${e.level} 달성. 다음 초점을 고르거나 쉬어 가도 됩니다.`
    case 'jj': return `[SYSTEM] 짬 Lv.${e.level} 도달. 누적 약 ${e.hours}시간.`
    case 'achievement': return `[SYSTEM] ${e.title} 완료${e.unlock ? ' · ' + e.unlock : ''}`
    case 'locked': return `[SYSTEM] 먼저 깨야 합니다: ${e.needs.join(', ')}`
    case 'tier': return `[SYSTEM] ${e.from} → ${e.to}. ${e.outcome}`
  }
}

/* ---- seasons: points, ten tiers with gate missions, the weekly pass ---- */

export const TIER_NAMES = ['브론즈', '실버', '골드', '플래티넘', '에메랄드', '사파이어', '다이아몬드', '마스터', '그랜드마스터', '챌린저'] as const
export const SEASON_WEEKS = 12
export const PASS_CAP = 500
export const PASS_PER_PRESS = 100
export const COINS_PER_PRESS = 300
const TIER_SHARE = [0.04, 0.08, 0.13, 0.19, 0.26, 0.34, 0.43, 0.58, 0.76, 1]

/** The points a mission gives: what the reply wrote, else its reward step. */
export function pointsFor(a: Achievement): number {
  return a.points ?? (a.reward >= 3 ? 8000 : a.reward === 2 ? 3000 : 1000)
}

export function pointsOf(p: Project): number {
  return p.achievements.filter(a => cleared(p, a.id)).reduce((sum, a) => sum + pointsFor(a), 0)
}

/** Shares of the whole, in 500s, always above zero and strictly rising. */
export function autoTiers(total: number): Tier[] {
  const needs: number[] = []
  TIER_SHARE.forEach((share, i) => {
    let need = Math.max(Math.round(total * share / 500) * 500, 500 * (i + 1))
    if (i) need = Math.max(need, needs[i - 1] + 500)
    needs.push(need)
  })
  return needs.map(need => ({ need }))
}

export function defaultTiers(missions: Achievement[]) {
  const core = missions.filter(a => a.type !== 'PLAY')
  return autoTiers((core.length ? core : missions).reduce((sum, a) => sum + pointsFor(a), 0))
}

export function tiersOf(p: Project) {
  const tiers = p.tiers?.length === TIER_NAMES.length ? p.tiers : defaultTiers(p.achievements)
  return tiers.map((t, i) => ({ name: TIER_NAMES[i] as string, ...t }))
}

export function requirementsOf(p: Project, t: Tier): Achievement[] {
  const ids = new Set([t.gate, ...(t.required ?? [])])
  return p.achievements.filter(a => ids.has(a.id))
}

export function outcomeOf(p: Project, t: Tier): string {
  return t.outcome || requirementsOf(p, t).map(a => a.title).join(' · ') || t.need.toLocaleString('ko-KR') + '점 달성'
}

/** The highest tier reached climbing from the bottom: enough points and, where there is one, the gate mission cleared. */
export function tierOf(p: Project): number {
  const points = pointsOf(p)
  let reached = -1
  for (const [i, t] of tiersOf(p).entries()) {
    if (points < t.need || requirementsOf(p, t).some(a => !cleared(p, a.id))) break
    reached = i
  }
  return reached
}

/** The next tier's gate, the open way towards a locked gate, or the biggest open mission. */
export function nextGoal(p: Project): Achievement | null {
  const open = p.achievements.filter(a => statusOf(p, a.id) === 'open')
  if (!open.length) return null
  const next = tiersOf(p)[tierOf(p) + 1]
  for (const { id: gate } of next ? requirementsOf(p, next) : []) {
    if (cleared(p, gate)) continue
    const opened = [...closureOf(p, gate)].map(id => open.find(a => a.id === id)).filter((a): a is Achievement => !!a)
    if (opened.some(a => a.id === gate)) return open.find(a => a.id === gate)!
    if (opened.length) return opened.reduce((best, a) => (pointsFor(a) > pointsFor(best) ? a : best))
  }
  return open.reduce((best, a) => (pointsFor(a) > pointsFor(best) ? a : best))
}

function closureOf(p: Project, id: string, seen = new Set<string>()): Set<string> {
  if (seen.has(id)) return seen
  seen.add(id)
  p.achievements.find(a => a.id === id)?.after.forEach(before => closureOf(p, before, seen))
  return seen
}

export function seasonOf(p: Project, today: Day) {
  const weeks = p.season?.weeks ?? SEASON_WEEKS
  const start = seoulDay(new Date(p.season?.startAt ?? p.createdAt))
  const days = Math.max(0, Math.round((time(today) - time(start)) / DAY))
  return { week: Math.min(weeks, Math.floor(days / 7) + 1), weeks, daysLeft: Math.max(0, weeks * 7 - days), ended: days >= weeks * 7 }
}

export function passOf(p: Project, today: Day) {
  const period = periodStart(today, p.resetWeekday)
  const count = p.presses.filter(item => periodStart(item.day, p.resetWeekday) === period).length
  return { points: Math.min(PASS_CAP, count * PASS_PER_PRESS), cap: PASS_CAP }
}

export const coinsOf = (p: Project) => p.presses.length * COINS_PER_PRESS

const hoursOf = (a: Achievement) => (a.estimate ? (a.estimate.min + a.estimate.max) / 2 / 60 : 10)

/** The tier this season reaches if the shortest open missions are played first within the weekly hours. */
export function forecastTier(p: Project, perWeek: number, weeks = SEASON_WEEKS): number {
  let budget = perWeek * weeks
  let q = p
  const at = new Date(0)
  for (;;) {
    const next = q.achievements.filter(a => statusOf(q, a.id) === 'open').sort((a, b) => hoursOf(a) - hoursOf(b))[0]
    if (!next || hoursOf(next) > budget) break
    budget -= hoursOf(next)
    q = clear(q, next.id, at)
  }
  return tierOf(q)
}
