/** Behaviour rules for the executioner watch window (design 2026-12-04, section 4). Pure: no DOM, no timers. */
export type WatchAction = 'run' | 'jump' | 'polish' | 'breathe' | 'glare' | 'ledger' | 'stamp'
/** `toX` is a position across the stage, 0 to 1. Actions that stay in place return the current x. */
export type WatchStep = { action: WatchAction; durationMs: number; pauseMs: number; toX: number }

const MINUTE = 60_000
const PAUSES: Record<0 | 1 | 2, [number, number]> = { 0: [800, 1500], 1: [400, 1000], 2: [0, 500] }
const DURATIONS: Record<Exclude<WatchAction, 'run'>, [number, number]> = {
  jump: [500, 500], polish: [2000, 3000], breathe: [1500, 2000], glare: [1500, 2500], ledger: [2000, 3000], stamp: [1500, 1500],
}
const IN_PLACE = ['polish', 'breathe', 'glare', 'ledger', 'stamp'] as const
const RUN_MS_ACROSS = 2500
const MOVE_CHANCE = 0.6

export function watchLevel(elapsedMs: number): 0 | 1 | 2 {
  return elapsedMs < 25 * MINUTE ? 0 : elapsedMs < 50 * MINUTE ? 1 : 2
}

const between = (random: () => number, [lo, hi]: [number, number]) => lo + random() * (hi - lo)

function pick<T>(random: () => number, options: readonly T[], weight: (option: T) => number) {
  const total = options.reduce((sum, option) => sum + weight(option), 0)
  let roll = random() * total
  for (const option of options) if ((roll -= weight(option)) < 0) return option
  return options[options.length - 1]
}

/** A run target at least 0.3 away from x, inside 0.05–0.95. */
function runTarget(random: () => number, x: number) {
  const spots = [[0.05, x - 0.3], [x + 0.3, 0.95]].filter(([lo, hi]) => hi >= lo) as [number, number][]
  const [lo, hi] = pick(random, spots, ([a, b]) => b - a + 1e-9)
  return between(random, [lo, hi])
}

export function nextWatchStep({ elapsedMs, previous, x, random }: { elapsedMs: number; previous: WatchAction | null; x: number; random: () => number }): WatchStep {
  const level = watchLevel(elapsedMs)
  const pauseMs = between(random, PAUSES[level])
  const moved = previous === 'run' || previous === 'jump'
  if (!moved && random() < MOVE_CHANCE) {
    if (random() < 0.75) {
      const toX = runTarget(random, x)
      return { action: 'run', durationMs: Math.abs(toX - x) * RUN_MS_ACROSS, pauseMs, toX }
    }
    return { action: 'jump', durationMs: DURATIONS.jump[0], pauseMs, toX: x }
  }
  const choices = IN_PLACE.filter(action => action !== previous)
  const action = pick(random, choices, option => option === 'glare' ? level + 1 : 1)
  return { action, durationMs: between(random, DURATIONS[action]), pauseMs, toX: x }
}

export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

/** Left alone this long since the window opened or was last calmed, the executioner peeks at the user (peek design, section 1). */
export const PEEK_AFTER_MS = 30 * MINUTE
export function peekDue(since: number, now: number): boolean {
  return now - since >= PEEK_AFTER_MS
}
