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

/** Growth (presence design follow-up): over this long the executioner grows until it is pressed flat against the window. */
export const GROW_MS = 30 * MINUTE
/** Progress points: head reaches the ceiling, then the face is pressed against the glass. */
export const GROW_CEILING = 0.4
export const GROW_PRESSED = 0.8
const SPRITE_W = 108
/** Drawn part of the 126 px sprite, from the hat tip to the bottom edge (rows 7–63 of 63 at 2×). The rest is empty canvas. */
const VISIBLE_H = 112

export function growthProgress(grownMs: number): number {
  return Math.min(1, Math.max(0, grownMs / GROW_MS))
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t))
/**
 * Sprite scale for a growth progress inside a stage of the given size. Grows evenly until the hat touches the ceiling,
 * then cannot grow taller: it bulges sideways under the ceiling, and at the end fills the width as if squashed against the glass.
 * Height overshoots the ceiling a little once pressed, so the hat tip is cut off by the window edge.
 * Phase: 0 growing, 1 squashed under the ceiling, 2 pressed against the glass.
 */
export function growthShape(progress: number, stageW: number, stageH: number): { x: number; y: number; phase: 0 | 1 | 2 } {
  const ceiling = Math.max(1, stageH / VISIBLE_H)
  if (progress < GROW_CEILING) {
    const s = lerp(1, ceiling, progress / GROW_CEILING)
    return { x: s, y: s, phase: 0 }
  }
  if (progress < GROW_PRESSED) {
    const t = (progress - GROW_CEILING) / (GROW_PRESSED - GROW_CEILING)
    return { x: ceiling * lerp(1, 1.6, t), y: ceiling * lerp(1, 1.04, t), phase: 1 }
  }
  const t = (progress - GROW_PRESSED) / (1 - GROW_PRESSED)
  const full = Math.max(ceiling * 1.6, (stageW / SPRITE_W) * 1.15)
  return { x: lerp(ceiling * 1.6, full, t), y: ceiling * lerp(1.04, 1.08, t), phase: 2 }
}
