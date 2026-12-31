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
  if (p.startLevel + total !== p.maxLevel) problems.push({ kind: 'reward', total, maxLevel: p.maxLevel })
  return problems
}

/* ---- the system's voice: facts only ---- */

export type LensEvent =
  | { kind: 'level'; from: number; to: number; unlock: string }
  | { kind: 'focus'; level: number }
  | { kind: 'jj'; level: number; hours: number }
  | { kind: 'locked'; needs: string[] }

export function systemLine(e: LensEvent): string {
  switch (e.kind) {
    case 'level': return `[SYSTEM] Lv.${e.from} → Lv.${e.to}. 이제 할 수 있는 것: ${e.unlock}`
    case 'focus': return `[SYSTEM] 초점 Lv.${e.level} 달성. 다음 초점을 고르거나 쉬어 가도 됩니다.`
    case 'jj': return `[SYSTEM] 짬 Lv.${e.level} 도달. 누적 약 ${e.hours}시간.`
    case 'locked': return `[SYSTEM] 먼저 깨야 합니다: ${e.needs.join(', ')}`
  }
}
