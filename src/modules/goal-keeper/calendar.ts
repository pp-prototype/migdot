import { addDays, decisionLabels, stateLabels, weekStart, type Day, type GrassColor, type Workspace } from './model'
import { versionAt } from './rules'

export type RecordKind = 'review' | 'progress' | 'action' | 'created' | 'closed'
export type DayRecord = { kind: RecordKind; goalId: string; goalTitle: string; day: Day; text: string }
export type GrassDay = { day: Day; count: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }
export type RecordCalendar = { weeks: Day[]; days: GrassDay[][]; total: number }

/** 0 records → 0, then one step per record up to 4 or more. Fixed steps, so a busy month never repaints a quiet one. */
export const grassLevel = (count: number): GrassDay['level'] => (Math.min(4, Math.max(0, count)) as GrassDay['level'])

/** Every dated thing the user wrote down: reviews, Key Result readings, project checks, objectives set and closed. */
function allRecords(ws: Workspace): DayRecord[] {
  const title = (goalId: string) => ws.goals.find(g => g.id === goalId)?.title ?? ''
  const records: DayRecord[] = []
  for (const r of ws.reviews) {
    records.push({ kind: 'review', goalId: r.goalId, goalTitle: title(r.goalId), day: r.at, text: `점검 · ${decisionLabels[r.decision]}${r.reason ? ` · ${r.reason}` : ''}` })
  }
  for (const p of ws.progress) {
    const measure = ws.measures.find(m => m.id === p.measureId)
    if (!measure) continue
    const v = versionAt(measure, p.at)
    const value = measure.kind === 'number' ? `${p.value}${v.unit ?? ''}` : p.done ? '완성' : '미완성'
    records.push({ kind: 'progress', goalId: measure.goalId, goalTitle: title(measure.goalId), day: p.at, text: `Key Result · ${v.title} ${value}` })
  }
  for (const p of ws.projects) {
    if (!p.goalId) continue
    for (const day of p.checks ?? []) records.push({ kind: 'action', goalId: p.goalId, goalTitle: title(p.goalId), day, text: `실행 · ${p.title}` })
  }
  for (const g of ws.goals) {
    records.push({ kind: 'created', goalId: g.id, goalTitle: g.title, day: g.start, text: 'Objective 설정' })
    if (g.closed) records.push({ kind: 'closed', goalId: g.id, goalTitle: g.title, day: g.closed.at, text: `Objective 종료 · ${stateLabels[g.state]} · ${g.closed.reason}` })
  }
  return records
}

const order: Record<RecordKind, number> = { review: 0, progress: 1, action: 2, created: 3, closed: 4 }

export function recordsOn(ws: Workspace, day: Day, goalIds?: string[]): DayRecord[] {
  return allRecords(ws)
    .filter(r => r.day === day && (!goalIds || goalIds.includes(r.goalId)))
    .sort((a, b) => order[a.kind] - order[b.kind])
}

/** GitHub-style grid: one column per week (Monday first), seven rows per column. */
export function recordCalendar(ws: Workspace, today: Day, weeks = 26, goalIds?: string[]): RecordCalendar {
  const counts = new Map<Day, number>()
  for (const r of allRecords(ws)) if (!goalIds || goalIds.includes(r.goalId)) counts.set(r.day, (counts.get(r.day) ?? 0) + 1)
  const current = weekStart(today)
  const list = Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)))
  let total = 0
  const days = list.map(week => Array.from({ length: 7 }, (_, i) => {
    const day = addDays(week, i)
    const future = day > today
    const count = future ? 0 : counts.get(day) ?? 0
    total += count
    return { day, count, level: grassLevel(count), future }
  }))
  return { weeks: list, days, total }
}

/* Grass ramps: one hue each, light → dark, every step at least 2:1 against white (dataviz ordinal check). */
export const grassPalettes: Record<GrassColor, { label: string; steps: [string, string, string, string] }> = {
  blue: { label: '남색', steps: ['#86a9dc', '#5f8fcf', '#3d72b9', '#1f4f8c'] },
  green: { label: '초록', steps: ['#86c595', '#55a46b', '#2e8048', '#175c2e'] },
  orange: { label: '주황', steps: ['#eda578', '#dc8248', '#ba5f24', '#8a4214'] },
  violet: { label: '보라', steps: ['#ad9de0', '#8b73cf', '#6950b4', '#493287'] },
  gray: { label: '먹색', steps: ['#a9afb8', '#848b95', '#5f6670', '#3a4048'] },
}
export const grassColorOf = (ws: Workspace): GrassColor => (ws.settings.grassColor && ws.settings.grassColor in grassPalettes ? ws.settings.grassColor : 'blue')

/** Folder covers reuse the ramps: the darkest step is the hard cover, the lightest tints an unselected tab. */
export const coverHex = (color: GrassColor) => grassPalettes[color].steps[3]
export const tabTint = (color: GrassColor) => grassPalettes[color].steps[0]
