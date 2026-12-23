/*
 * MIG DOT's daily dot: a day counts once the account saves something in any app (recorded by the database in
 * app_activity_days). Consecutive days make the streak; every seven recorded days earn a rest token (two at most),
 * and a missed day is filled with a token when one is left. Each app recorded on a day adds a piece to the month's
 * picture. Shared by the hub and the push function so the numbers always agree.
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
 * The month's picture: one image cut into a square grid, the same for every account in the same month. Each app
 * recorded on a day adds one piece (DAY_PIECE_LIMIT a day at most; a rested day adds one) at a random place: the
 * order is drawn once per month and picture, so every account sees the same one. Cells with nothing drawn on them
 * are there from the start. A picture has PIECES_PER_MONTH
 * pieces, so about thirty uses in a month complete it. When the month ends the picture stays as far as it got.
 */
export const PIECES_PER_MONTH = 30
export const DAY_PIECE_LIMIT = 3

/**
 * `from` is the first month (YYYY-MM) of the picture; it stays until the next picture's month. `pieces` lists the
 * grid cells (row-major index) that carry the picture; the month draws their order.
 */
export type Picture = { id: string; title: string; from: string; grid: number; pieces: number[] }
export type Tile = { index: number; row: number; col: number; piece: number | null; kind: DotDay['kind'] | 'fixed' | null; day: string | null }
export type MonthPicture = {
  month: string; picture: Picture; tiles: Tile[]; filled: number; size: number
  full: boolean; closed: boolean; daysLeft: number
}

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1
const monthOf = (index: number) => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`
const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()

/** A fixed shuffle for a seed (FNV-1a into mulberry32, then Fisher-Yates). */
function shuffled<T>(items: T[], seed: string) {
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const random = () => {
    hash = (hash + 0x6d2b79f5) | 0
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The picture whose `from` is the latest not after the month (the first picture for months before it). */
export function pictureFor(month: string, pictures: Picture[]) {
  const sorted = [...pictures].sort((a, b) => a.from.localeCompare(b.from))
  return sorted.filter(picture => picture.from <= month).at(-1) ?? sorted[0]
}

export function monthPicture(days: DotDay[], month: string, today: string, pictures: Picture[]): MonthPicture {
  const picture = pictureFor(month, pictures)
  const gains = days.filter(day => day.day.startsWith(`${month}-`))
    .flatMap(day => Array.from({ length: day.kind === 'active' ? Math.min(DAY_PIECE_LIMIT, Math.max(1, day.modules.length)) : 1 }, () => day))
  const order = new Map(shuffled(picture.pieces, `${month}:${picture.id}`).map((index, piece) => [index, piece]))
  const tiles = Array.from({ length: picture.grid ** 2 }, (_, index): Tile => {
    const piece = order.get(index) ?? null
    const gain = piece === null ? undefined : gains[piece]
    return { index, row: Math.floor(index / picture.grid), col: index % picture.grid, piece, kind: piece === null ? 'fixed' : gain?.kind ?? null, day: gain?.day ?? null }
  })
  const size = picture.pieces.length
  const filled = Math.min(gains.length, size)
  const current = today.slice(0, 7)
  return {
    month, picture, tiles, filled, size, full: filled === size, closed: month < current,
    daysLeft: month < current ? 0 : month > current ? daysIn(month) : daysIn(month) - Number(today.slice(8, 10)),
  }
}

/** One picture per month, from the first recorded month (or this month) to this month, oldest first. */
export function monthPictures(days: DotDay[], today: string, pictures: Picture[]) {
  const last = monthIndex(today.slice(0, 7))
  const first = days.length ? Math.min(last, monthIndex(days[0].day.slice(0, 7))) : last
  return Array.from({ length: last - first + 1 }, (_, i) => monthPicture(days, monthOf(first + i), today, pictures))
}
