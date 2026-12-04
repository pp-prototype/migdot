import { expect, test } from '@playwright/test'
import { formatElapsed, nextWatchStep, watchLevel, type WatchAction } from '../src/modules/execution-tracker/watchBehavior'

/** Small deterministic PRNG so behaviour statistics are repeatable. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const MIN = 60_000
const moves: WatchAction[] = ['run', 'jump']

test('집행 창 동작은 같은 동작을 연달아 고르지 않는다', () => {
  const random = mulberry32(1)
  let previous: WatchAction | null = null
  let x = 0.5
  for (let i = 0; i < 2000; i++) {
    const step = nextWatchStep({ elapsedMs: (i % 3) * 30 * MIN, previous, x, random })
    expect(step.action).not.toBe(previous)
    previous = step.action
    x = step.toX
  }
})

test('경과 시간에 따라 단계가 나뉜다', () => {
  expect(watchLevel(0)).toBe(0)
  expect(watchLevel(25 * MIN - 1)).toBe(0)
  expect(watchLevel(25 * MIN)).toBe(1)
  expect(watchLevel(50 * MIN - 1)).toBe(1)
  expect(watchLevel(50 * MIN)).toBe(2)
})

test('경과 시간이 길수록 쉬는 틈이 짧아진다', () => {
  const random = mulberry32(2)
  for (const [elapsedMs, lo, hi] of [[0, 800, 1500], [30 * MIN, 400, 1000], [60 * MIN, 0, 500]]) {
    for (let i = 0; i < 500; i++) {
      const { pauseMs } = nextWatchStep({ elapsedMs, previous: 'polish', x: 0.5, random })
      expect(pauseMs).toBeGreaterThanOrEqual(lo)
      expect(pauseMs).toBeLessThanOrEqual(hi)
    }
  }
})

test('오래 집행할수록 째려보기가 늘어난다', () => {
  const share = (elapsedMs: number) => {
    const random = mulberry32(3)
    let glare = 0
    for (let i = 0; i < 3000; i++) if (nextWatchStep({ elapsedMs, previous: 'run', x: 0.5, random }).action === 'glare') glare++
    return glare / 3000
  }
  expect(share(60 * MIN)).toBeGreaterThan(share(0) * 1.8)
})

test('제자리 동작 뒤에는 절반 이상 위치를 옮긴다', () => {
  const random = mulberry32(4)
  let moved = 0
  for (let i = 0; i < 3000; i++) {
    const x = random()
    const step = nextWatchStep({ elapsedMs: 0, previous: 'polish', x, random })
    if (moves.includes(step.action)) moved++
    if (step.action === 'run') {
      expect(Math.abs(step.toX - x)).toBeGreaterThanOrEqual(0.3)
      expect(step.toX).toBeGreaterThanOrEqual(0.05)
      expect(step.toX).toBeLessThanOrEqual(0.95)
      expect(step.durationMs).toBeCloseTo(Math.abs(step.toX - x) * 2500, 5)
    } else expect(step.toX).toBe(x)
  }
  expect(moved / 3000).toBeGreaterThanOrEqual(0.5)
})

test('이동한 다음에는 제자리 동작을 한다', () => {
  const random = mulberry32(5)
  for (let i = 0; i < 500; i++) {
    expect(moves).not.toContain(nextWatchStep({ elapsedMs: 0, previous: 'run', x: 0.5, random }).action)
    expect(moves).not.toContain(nextWatchStep({ elapsedMs: 0, previous: 'jump', x: 0.5, random }).action)
  }
})

test('제자리 동작의 길이', () => {
  const random = mulberry32(6)
  const ranges: Partial<Record<WatchAction, [number, number]>> = { polish: [2000, 3000], breathe: [1500, 2000], glare: [1500, 2500], ledger: [2000, 3000], stamp: [1500, 1500], jump: [500, 500] }
  for (let i = 0; i < 2000; i++) {
    const step = nextWatchStep({ elapsedMs: 0, previous: i % 2 ? 'run' : 'polish', x: 0.5, random })
    const range = ranges[step.action]
    if (!range) continue
    expect(step.durationMs).toBeGreaterThanOrEqual(range[0])
    expect(step.durationMs).toBeLessThanOrEqual(range[1])
  }
})

test('경과 시간 표시', () => {
  expect(formatElapsed(0)).toBe('00:00:00')
  expect(formatElapsed(3_723_000)).toBe('01:02:03')
  expect(formatElapsed(59_999)).toBe('00:00:59')
  expect(formatElapsed(-5)).toBe('00:00:00')
})
