import { addDays, newId, type Day, type LogStatus, type Mode, type Rule, type RuleLog, type Workspace } from './model'

export const modeOf = (ws: Workspace, day: Day): Mode => ws.days.find(d => d.day === day)?.mode ?? 'cruise'

/** Rules in force that day: started on or before it and not archived by then. */
export const rulesOn = (ws: Workspace, day: Day) => ws.rules.filter(r => r.activeFrom <= day && (r.archivedAt === null || r.archivedAt > day))

/** Whether a rule counts on a day: in force and meant for the day's mode (a rest day leaves out exercise). */
export const appliesOn = (rule: Rule, mode: Mode) => rule.modes.includes(mode)

export const logOf = (ws: Workspace, ruleId: string, day: Day) => ws.logs.find(l => l.ruleId === ruleId && l.day === day)

/** One log per rule per day. `null` clears it back to "not logged". */
export function setLog(ws: Workspace, ruleId: string, day: Day, status: LogStatus | null): Workspace {
  const logs = ws.logs.filter(l => !(l.ruleId === ruleId && l.day === day))
  if (status) logs.push({ ruleId, day, status })
  return { ...ws, logs }
}

/** One mode per day. Logs stay; only which rules count changes. */
export function setMode(ws: Workspace, day: Day, mode: Mode): Workspace {
  return { ...ws, days: [...ws.days.filter(d => d.day !== day), { day, mode }] }
}

export function addRule(ws: Workspace, title: string, modes: Mode[], today: Day): Workspace {
  const clean = title.trim()
  if (!clean) throw new Error('약속을 적어 주세요.')
  if (!modes.length) throw new Error('적용할 날을 하나 이상 골라 주세요.')
  return { ...ws, rules: [...ws.rules, { id: newId(), title: clean, modes, activeFrom: today, archivedAt: null }] }
}

/** Archiving keeps the rule and its logs, so past days are never re-counted. */
export const archiveRule = (ws: Workspace, ruleId: string, today: Day): Workspace =>
  ({ ...ws, rules: ws.rules.map(r => (r.id === ruleId ? { ...r, archivedAt: today } : r)) })

export type Practice = {
  /** Rule-days that counted (in force, meant for the mode, not marked "해당 없음"). */
  applicable: number
  recorded: number
  completed: number
  partial: number
  notCompleted: number
  unlogged: number
  /** completed / recorded; null when nothing was recorded. Partial is shown on its own, never folded in. */
  rate: number | null
  /** recorded / applicable; null when nothing applied. */
  recordRate: number | null
}

export function practice(ws: Workspace, from: Day, to: Day): Practice {
  const p = { applicable: 0, recorded: 0, completed: 0, partial: 0, notCompleted: 0, unlogged: 0 }
  const index = new Map<string, RuleLog>(ws.logs.map(l => [`${l.ruleId}|${l.day}`, l]))
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const mode = modeOf(ws, day)
    for (const rule of rulesOn(ws, day)) {
      if (!appliesOn(rule, mode)) continue
      const log = index.get(`${rule.id}|${day}`)
      if (log?.status === 'not_applicable') continue
      p.applicable++
      if (!log) { p.unlogged++; continue }
      p.recorded++
      if (log.status === 'completed') p.completed++
      else if (log.status === 'partial') p.partial++
      else p.notCompleted++
    }
  }
  return { ...p, rate: p.recorded ? p.completed / p.recorded : null, recordRate: p.applicable ? p.recorded / p.applicable : null }
}

export const percent = (value: number | null) => (value === null ? '기록 없음' : `${Math.round(value * 100)}%`)

/** Default rules offered at onboarding; the user edits or drops any of them. */
export const ruleTemplates: { title: string; modes: Mode[] }[] = [
  { title: '밥은 부담 없는 적정량으로 먹기', modes: ['cruise', 'anchor', 'port'] },
  { title: '좋아하는 메인 메뉴 즐기기', modes: ['cruise', 'anchor', 'port'] },
  { title: '허기가 남으면 허용된 음식으로 보충하기', modes: ['cruise', 'anchor'] },
  { title: '예정된 운동 하기', modes: ['cruise'] },
]
