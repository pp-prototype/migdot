/*
 * MIG DOT's daily dot: a day counts once the account saves something in any app (recorded by the database in
 * app_activity_days). Consecutive days make the streak; every seven recorded days earn a rest token (two at most),
 * and a missed day is filled with a token when one is left. Filled days, recorded or rested, paint the cells of a
 * dot picture one by one. Shared by the hub and the push function so the numbers always agree.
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

/* Dot pictures: '#' marks a cell to paint, anything else stays blank. */
export type Picture = { id: string; title: string; rows: string[] }
export type Cell = { row: number; col: number; kind: DotDay['kind'] | null; day: string | null }
export type PictureState = { picture: Picture; round: number; cells: Cell[]; filled: number; size: number; rowClues: number[][]; colClues: number[][] }

const runs = (line: boolean[]) => line.reduce<number[]>((out, on, i) => {
  if (on) {
    if (i > 0 && line[i - 1]) out[out.length - 1]++
    else out.push(1)
  }
  return out
}, [])

function paintCells(picture: Picture) {
  return picture.rows.flatMap((line, row) => [...line].flatMap((mark, col) => (mark === '#' ? [{ row, col }] : [])))
}

function state(picture: Picture, round: number, filledDays: Pick<DotDay, 'day' | 'kind'>[]): PictureState {
  const grid = picture.rows.map(line => [...line].map(mark => mark === '#'))
  const width = Math.max(...picture.rows.map(line => line.length))
  const cells = paintCells(picture).map((cell, i) => ({ ...cell, kind: filledDays[i]?.kind ?? null, day: filledDays[i]?.day ?? null }))
  return {
    picture, round, cells, filled: Math.min(filledDays.length, cells.length), size: cells.length,
    rowClues: grid.map(runs),
    colClues: Array.from({ length: width }, (_, col) => runs(grid.map(line => line[col] ?? false))),
  }
}

/** Which pictures the filled days have completed (in order, repeating the set) and how far the current one is. */
export function pictureProgress(filled: Pick<DotDay, 'day' | 'kind'>[], pictures: Picture[]) {
  const completed: PictureState[] = []
  let used = 0
  for (let index = 0; ; index++) {
    const picture = pictures[index % pictures.length]
    const round = Math.floor(index / pictures.length) + 1
    const size = paintCells(picture).length
    const slice = filled.slice(used, used + size)
    if (slice.length < size) return { completed, current: state(picture, round, slice) }
    completed.push(state(picture, round, slice))
    used += size
  }
}
