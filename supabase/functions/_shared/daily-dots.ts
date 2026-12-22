/*
 * MIG DOT's daily dot: a day counts once the account saves something in any app (recorded by the database in
 * app_activity_days). Consecutive days make the streak; every seven recorded days earn a rest token (two at most),
 * and a missed day is filled with a token when one is left. Each app recorded on a day paints a cell of the month's
 * dot picture. Shared by the hub and the push function so the numbers always agree.
 */

export type ActivityRow = { day: string; module_id: string }
export type DotDay = { day: string; kind: 'active' | 'frozen'; modules: string[] }
export type DailyDots = {
  today: string
  todayDone: boolean
  /** Filled days in a row up to today, or up to yesterday while today is still open. */
  streak: number
  best: number
  tokens: number
  /** Every filled day so far, recorded or rested; streak breaks do not take any away. */
  total: number
  days: DotDay[]
}

export const TOKEN_EVERY = 7
export const TOKEN_LIMIT = 2

/** The calendar day in Korea (YYYY-MM-DD). */
export function seoulDay(at = new Date()) {
  return new Date(at.getTime() + 9 * 3_600_000).toISOString().slice(0, 10)
}

const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

export function dailyDots(rows: ActivityRow[], today: string): DailyDots {
  const byDay = new Map<string, Set<string>>()
  for (const row of rows) {
    if (row.day > today) continue
    const modules = byDay.get(row.day) ?? new Set<string>()
    modules.add(row.module_id)
    byDay.set(row.day, modules)
  }
  const recorded = [...byDay.keys()].sort()
  const days: DotDay[] = []
  let streak = 0, best = 0, tokens = 0, earning = 0
  if (recorded.length) {
    for (let day = recorded[0]; day <= today; day = nextDay(day)) {
      const modules = byDay.get(day)
      if (modules) {
        days.push({ day, kind: 'active', modules: [...modules].sort() })
        streak++
        if (++earning === TOKEN_EVERY) {
          earning = 0
          tokens = Math.min(TOKEN_LIMIT, tokens + 1)
        }
      } else if (day === today) {
        break // Today is still open.
      } else if (streak > 0 && tokens > 0) {
        tokens--
        streak++
        days.push({ day, kind: 'frozen', modules: [] })
      } else {
        streak = 0
        earning = 0
      }
      best = Math.max(best, streak)
    }
  }
  return { today, todayDone: byDay.has(today), streak, best, tokens, total: days.length, days }
}

/*
 * The month's dot picture: every account paints the same picture in the same month. Each app recorded on a day
 * paints one cell (a rested day paints one), so using more apps fills it faster; a picture of 60 cells is full
 * after about two apps a day. The cells fill in one fixed order spread over the whole grid, background included,
 * so the silhouette shows little by little. When the month ends the picture stays as far as it got.
 */
export type Picture = { id: string; title: string; rows: string[] }
export type Cell = { row: number; col: number; ink: boolean; order: number; kind: DotDay['kind'] | null; day: string | null }
export type MonthPicture = {
  month: string; picture: Picture; cells: Cell[]; filled: number; size: number
  full: boolean; closed: boolean; daysLeft: number
}

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1
const monthOf = (index: number) => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`
const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()

export function pictureFor(month: string, pictures: Picture[]) {
  return pictures[monthIndex(month) % pictures.length]
}

/** Farthest-point order: each next cell is the one farthest from those already filled; ties go by a seeded draw. */
function fillOrder(rows: number, cols: number, seed: string) {
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const random = () => {
    hash = (hash + 0x6d2b79f5) | 0
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const left = Array.from({ length: rows * cols }, (_, i) => ({ row: Math.floor(i / cols), col: i % cols, gap: Infinity, tie: random() }))
  const order: { row: number; col: number }[] = []
  while (left.length) {
    let best = 0
    for (let i = 1; i < left.length; i++) {
      if (left[i].gap > left[best].gap || (left[i].gap === left[best].gap && left[i].tie > left[best].tie)) best = i
    }
    const [cell] = left.splice(best, 1)
    order.push(cell)
    for (const other of left) other.gap = Math.min(other.gap, (other.row - cell.row) ** 2 + (other.col - cell.col) ** 2)
  }
  return order
}

export function monthPicture(days: DotDay[], month: string, today: string, pictures: Picture[]): MonthPicture {
  const picture = pictureFor(month, pictures)
  const cols = Math.max(...picture.rows.map(line => line.length))
  const order = fillOrder(picture.rows.length, cols, `${month}:${picture.id}`)
  const paints = days.filter(day => day.day.startsWith(`${month}-`))
    .flatMap(day => Array.from({ length: day.kind === 'active' ? Math.max(1, day.modules.length) : 1 }, () => day))
  const rank = new Map(order.map((cell, i) => [`${cell.row}:${cell.col}`, i]))
  const cells = picture.rows.flatMap((line, row) => Array.from({ length: cols }, (_, col) => {
    const at = rank.get(`${row}:${col}`)!
    return { row, col, ink: line[col] === '#', order: at, kind: paints[at]?.kind ?? null, day: paints[at]?.day ?? null }
  }))
  const size = cells.length
  const filled = Math.min(paints.length, size)
  const current = today.slice(0, 7)
  return {
    month, picture, cells, filled, size, full: filled === size, closed: month < current,
    daysLeft: month < current ? 0 : month > current ? daysIn(month) : daysIn(month) - Number(today.slice(8, 10)),
  }
}

/** One picture per month, from the first recorded month (or this month) to this month, oldest first. */
export function monthPictures(days: DotDay[], today: string, pictures: Picture[]) {
  const last = monthIndex(today.slice(0, 7))
  const first = days.length ? Math.min(last, monthIndex(days[0].day.slice(0, 7))) : last
  return Array.from({ length: last - first + 1 }, (_, i) => monthPicture(days, monthOf(first + i), today, pictures))
}
