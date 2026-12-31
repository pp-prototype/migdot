// 렌즈: the rules of a project board. Pure functions shared by the app and, later, the notice scheduler.
// Chores come back every period and fill 짬 (immersion); achievements are cleared once and are the only thing that raises the level.
import { seoulDay } from './daily-dots.ts'

export type Day = string
export type LensType = 'BOSS' | 'SKILL' | 'CREATE' | 'FIRST' | 'FINISH' | 'REACH'
export type Minutes = { min: number; expected: number; max: number }
export type Achievement = {
  id: string; title: string; type: LensType; reward: number; after: string[]; icon?: string; prep?: number; unlock: string
  estimate?: Minutes; confidence?: 'low' | 'mid' | 'high'
}
export type Chore = { id: string; title: string; note: string; minutes: number; feeds?: string; icon?: string; wide?: boolean }
export type Press = { chore: string; day: Day; at: string }
export type Clear = { achievement: string; day: Day; at: string; minutes: number | null }
export type Capture = { achievement: string; path: string; at: string }
export type Project = {
  id: string; subject: string; goal: string; createdAt: string; resetWeekday: number; weeklyHours: number
  startLevel: number; maxLevel: number; focus: number; focusSetAt: string; status: 'active' | 'paused' | 'closed'
  achievements: Achievement[]; chores: Chore[]; presses: Press[]; clears: Clear[]; captures: Capture[]
  focusHistory: { level: number; reachedAt: string }[]
}
export type LensWorkspace = { version: 1; activeProject: string | null; projects: Project[] }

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
