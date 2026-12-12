/** One spend written in the 지출 일기. `habit` set by the user wins over the keyword guess. */
export type Spend = { id: string; amount: number | null; approximate: boolean; note: string; habit?: boolean; at?: string }
export type Day = { items: Spend[] }
export type Journal = Record<string, Day>
/** The shape before a day could hold several spends. */
export type LegacyEntry = { amount: number | null; approximate: boolean; note: string }

export const defaultKeywords = ['편의점', '배달', '커피']
/** Topics the weekly review looked for before keywords were editable. */
export const reviewTopics = ['배달', '장보기', '커피', '택시', '외식']

const isLegacy = (value: Day | LegacyEntry): value is LegacyEntry => !('items' in value)

/** Reads stored journals of either shape; drops days that hold nothing. */
export function normalizeJournal(raw: Record<string, Day | LegacyEntry> | undefined): Journal {
  const journal: Journal = {}
  for (const [date, value] of Object.entries(raw ?? {})) {
    const items = isLegacy(value)
      ? [{ id: `legacy-${date}`, amount: value.amount, approximate: value.approximate, note: value.note }]
      : value.items
    const kept = items.filter(item => item.amount !== null || item.note.trim())
    if (kept.length) journal[date] = { items: kept }
  }
  return journal
}

export function matchesKeyword(note: string, keywords: string[]) {
  return keywords.some(keyword => keyword.trim() !== '' && note.includes(keyword.trim()))
}

export function isHabit(item: Spend, keywords: string[]) {
  return item.habit ?? matchesKeyword(item.note, keywords)
}

type Sum = { amount: number; approximate: boolean }
function sum(items: Spend[]): Sum & { counted: number } {
  const priced = items.filter(item => item.amount !== null)
  return { amount: priced.reduce((total, item) => total + (item.amount ?? 0), 0), approximate: priced.some(item => item.approximate), counted: priced.length }
}

export function dayTotal(day: Day) {
  return sum(day.items)
}

const monthOf = (date: string) => date.slice(0, 7)
function daysIn(month: string) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number, 0)).getUTCDate()
}
function previousMonth(month: string) {
  const [year, number] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, number - 2, 1))
  return date.toISOString().slice(0, 7)
}
function itemsBetween(journal: Journal, from: string, through: string) {
  return Object.entries(journal).filter(([date]) => date >= from && date <= through)
}

export type MonthReport = {
  month: string
  recordDays: number
  daysElapsed: number
  daysInMonth: number
  spent: Sum
  habit: Sum & { count: number }
  /** The same span of last month: day 1 through today's day number, or last month's final day. */
  previous: { through: string; amount: number; count: number }
  /** 1 − this month's habit amount ÷ last month's; null when last month had none. */
  reduction: number | null
  budget: { limit: number; remaining: number } | null
}

export function monthReport(journal: Journal, today: string, keywords: string[], limit: number | null): MonthReport {
  const month = monthOf(today)
  const days = itemsBetween(journal, `${month}-01`, today)
  const items = days.flatMap(([, day]) => day.items)
  const habits = items.filter(item => isHabit(item, keywords))
  const habitSum = sum(habits)

  const last = previousMonth(month)
  const through = `${last}-${String(Math.min(Number(today.slice(8)), daysIn(last))).padStart(2, '0')}`
  const lastHabits = itemsBetween(journal, `${last}-01`, through).flatMap(([, day]) => day.items).filter(item => isHabit(item, keywords))
  const previous = { through, amount: sum(lastHabits).amount, count: lastHabits.length }

  const spent = sum(items)
  return {
    month,
    recordDays: days.length,
    daysElapsed: Number(today.slice(8)),
    daysInMonth: daysIn(month),
    spent: { amount: spent.amount, approximate: spent.approximate },
    habit: { amount: habitSum.amount, count: habits.length, approximate: habitSum.approximate },
    previous,
    reduction: previous.amount > 0 ? 1 - habitSum.amount / previous.amount : null,
    budget: limit === null ? null : { limit, remaining: limit - spent.amount },
  }
}

/** Last month's outcome against its own limit, judged on every day of that month. */
export function previousMonthResult(journal: Journal, today: string, budgets: Record<string, number>) {
  const month = previousMonth(monthOf(today))
  const limit = budgets[month]
  if (limit === undefined) return null
  const days = itemsBetween(journal, `${month}-01`, `${month}-31`)
  const spent = sum(days.flatMap(([, day]) => day.items))
  return { month, limit, spent: spent.amount, approximate: spent.approximate, recordDays: days.length, daysInMonth: daysIn(month), within: spent.amount <= limit }
}

/**
 * Spends written after the balance was confirmed. Same-day spends count only when their write
 * time is after the confirmation time; without times, the confirmation day is left out.
 */
export function spentSince(journal: Journal, confirmed: string, confirmedAt?: string) {
  if (!confirmed) return { amount: 0, approximate: false, count: 0 }
  const items = Object.entries(journal).flatMap(([date, day]) => {
    if (date > confirmed) return day.items
    if (date === confirmed && confirmedAt) return day.items.filter(item => item.at !== undefined && item.at > confirmedAt)
    return []
  })
  const total = sum(items)
  return { amount: total.amount, approximate: total.approximate, count: total.counted }
}

/** A topic seen on at least 3 of at least 4 recorded days in the window, averaged over its own spends. */
export function findPattern(journal: Journal, recentDays: string[], topics: string[]) {
  const days = recentDays.flatMap(date => journal[date] ? [{ date, items: journal[date].items }] : [])
  if (days.length < 4) return
  for (const topic of topics.map(item => item.trim()).filter(Boolean)) {
    const matches = days.flatMap(({ date, items }) => {
      const hits = items.filter(item => item.note.includes(topic))
      return hits.length ? [{ date, items: hits }] : []
    })
    const amounts = matches.flatMap(match => match.items.flatMap(item => item.amount != null && item.amount > 0 ? [item.amount] : []))
    if (matches.length >= 3 && amounts.length >= 3) {
      return { topic, matches, count: days.length, average: Math.round(amounts.reduce((total, value) => total + value, 0) / amounts.length), countWithAmount: amounts.length }
    }
  }
}

/** A purchase the user decided not to make, from 사기 전에. */
export type Resist = { id: string; date: string; note: string; amount: number; at: string }

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/** Notes written at least twice in the last 60 days, most used first, with their latest amount. */
export function quickPicks(journal: Journal, today: string, limit = 4) {
  const from = addDays(today, -59)
  const picks = new Map<string, { note: string; amount: number | null; count: number; last: string }>()
  for (const [date, day] of Object.entries(journal).filter(([date]) => date >= from && date <= today).sort(([a], [b]) => a.localeCompare(b))) {
    day.items.forEach((item, index) => {
      const note = item.note.trim()
      if (!note) return
      const order = `${date}-${String(index).padStart(3, '0')}`
      const seen = picks.get(note)
      const latest = !seen || order >= seen.last
      picks.set(note, { note, count: (seen?.count ?? 0) + 1, amount: latest ? item.amount : seen.amount, last: latest ? order : seen.last })
    })
  }
  return [...picks.values()].filter(pick => pick.count >= 2)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit)
    .map(({ note, amount, count }) => ({ note, amount, count }))
}

/** The same habit over the last 7 days: matched by habit keyword in the note, else by the exact note. */
export function habitWeek(journal: Journal, today: string, note: string, keywords: string[]) {
  const text = note.trim()
  if (!text) return null
  const keyword = keywords.map(word => word.trim()).find(word => word && text.includes(word))
  const label = keyword ?? text
  const items = itemsBetween(journal, addDays(today, -6), today).flatMap(([, day]) => day.items)
    .filter(item => keyword ? item.note.includes(keyword) && item.habit !== false : item.note.trim() === text)
  const total = sum(items)
  return { label, count: items.length, amount: total.amount, approximate: total.approximate }
}

export function resistedIn(resisted: Resist[] | undefined, month: string) {
  const items = (resisted ?? []).filter(item => item.date.startsWith(month))
  return { amount: items.reduce((total, item) => total + item.amount, 0), count: items.length }
}

/** Days in a row with at least one record, counting back from today (or from yesterday when today is empty). */
export function recordStreak(journal: Journal, today: string) {
  let date = journal[today] ? today : addDays(today, -1)
  let streak = 0
  while (journal[date]) {
    streak += 1
    date = addDays(date, -1)
  }
  return streak
}
