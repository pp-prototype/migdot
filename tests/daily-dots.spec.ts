import { expect, test } from '@playwright/test'
import { dailyDots, pictureProgress, seoulDay, type Picture } from '../supabase/functions/_shared/daily-dots.ts'

const TODAY = '2026-12-22'
const days = (...list: string[]) => list.map(day => ({ day, module_id: 'stilla' }))
/** Consecutive days ending the day before `end` (or on it), oldest first. */
function run(end: string, length: number) {
  const out: string[] = []
  const date = new Date(`${end}T00:00:00Z`)
  for (let i = length - 1; i >= 0; i--) out.push(new Date(date.getTime() - i * 86_400_000).toISOString().slice(0, 10))
  return out
}

test.describe('하루 점 · 연속 기록과 쉬는 날 토큰', () => {
  test('기록이 없으면 모두 0이다', () => {
    expect(dailyDots([], TODAY)).toMatchObject({ streak: 0, best: 0, tokens: 0, total: 0, todayDone: false, days: [] })
  })

  test('오늘 아직 기록하지 않아도 어제까지의 연속은 살아 있다', () => {
    const dots = dailyDots(days(...run('2026-12-21', 3)), TODAY)
    expect(dots).toMatchObject({ streak: 3, todayDone: false, total: 3 })
    expect(dailyDots(days(...run(TODAY, 4)), TODAY)).toMatchObject({ streak: 4, todayDone: true, total: 4 })
  })

  test('같은 날 여러 앱의 기록은 한 칸이고, 앱 목록은 남는다', () => {
    const dots = dailyDots([{ day: TODAY, module_id: 'stilla' }, { day: TODAY, module_id: 'meta-wallet' }, { day: TODAY, module_id: 'stilla' }], TODAY)
    expect(dots.total).toBe(1)
    expect(dots.days).toEqual([{ day: TODAY, kind: 'active', modules: ['meta-wallet', 'stilla'] }])
  })

  test('7일을 이을 때마다 토큰 하나, 최대 두 개까지 모인다', () => {
    expect(dailyDots(days(...run(TODAY, 6)), TODAY).tokens).toBe(0)
    expect(dailyDots(days(...run(TODAY, 7)), TODAY).tokens).toBe(1)
    expect(dailyDots(days(...run(TODAY, 14)), TODAY).tokens).toBe(2)
    expect(dailyDots(days(...run(TODAY, 30)), TODAY).tokens).toBe(2)
  })

  test('빠진 날은 토큰이 메우고, 그 칸은 쉬는 날로 남는다', () => {
    // 7 days (one token), skip 12-15, record 12-16.
    const dots = dailyDots(days(...run('2026-12-14', 7), '2026-12-16'), '2026-12-16')
    expect(dots).toMatchObject({ streak: 9, tokens: 0, total: 9 })
    expect(dots.days.find(day => day.day === '2026-12-15')).toEqual({ day: '2026-12-15', kind: 'frozen', modules: [] })
  })

  test('토큰보다 많이 빠지면 연속이 끊기지만 쌓인 칸과 최고 기록은 남는다', () => {
    const dots = dailyDots(days(...run('2026-12-14', 7), '2026-12-17', '2026-12-18'), '2026-12-18')
    // One token covers 12-15, nothing covers 12-16: the run breaks there.
    expect(dots).toMatchObject({ streak: 2, best: 8, tokens: 0 })
    expect(dots.days.filter(day => day.kind === 'frozen').map(day => day.day)).toEqual(['2026-12-15'])
    expect(dots.total).toBe(10)
  })

  test('오늘은 아직 빠진 날이 아니고, 어제가 비면 토큰이 쓰인다', () => {
    const waiting = dailyDots(days(...run('2026-12-21', 7)), TODAY)
    expect(waiting).toMatchObject({ streak: 7, tokens: 1, todayDone: false })
    const covered = dailyDots(days(...run('2026-12-20', 7)), TODAY)
    expect(covered).toMatchObject({ streak: 8, tokens: 0 })
    expect(covered.days.at(-1)).toEqual({ day: '2026-12-21', kind: 'frozen', modules: [] })
    const broken = dailyDots(days(...run('2026-12-19', 7)), TODAY)
    expect(broken.streak).toBe(0)
  })

  test('쉬는 날로 메운 날은 토큰을 다시 벌지 않는다', () => {
    // 7 active (token) → 1 frozen → 6 active: 13 filled, only 13 - 1 = 12 active days, so no second token yet.
    const dots = dailyDots(days(...run('2026-12-14', 7), ...run('2026-12-21', 6)), '2026-12-21')
    expect(dots).toMatchObject({ streak: 14, tokens: 0 })
    expect(dailyDots(days(...run('2026-12-14', 7), ...run(TODAY, 7)), TODAY)).toMatchObject({ streak: 15, tokens: 1 })
  })

  test('한국 날짜로 하루를 나눈다', () => {
    expect(seoulDay(new Date('2026-12-21T14:59:00Z'))).toBe('2026-12-21')
    expect(seoulDay(new Date('2026-12-21T15:00:00Z'))).toBe('2026-12-22')
  })
})

test.describe('하루 점 · 그림 채우기', () => {
  const pictures: Picture[] = [
    { id: 'a', title: '가', rows: ['#.', '.#'] },
    { id: 'b', title: '나', rows: ['##', '#.'] },
  ]

  test('채운 칸 수만큼 그림을 차례로 채우고, 다 채운 그림은 앨범에 들어간다', () => {
    const filled = ['active', 'frozen', 'active'] as const
    const progress = pictureProgress(filled.map((kind, i) => ({ day: `d${i}`, kind })), pictures)
    expect(progress.completed.map(item => item.picture.id)).toEqual(['a'])
    expect(progress.current.picture.id).toBe('b')
    expect(progress.current.cells).toEqual([
      { row: 0, col: 0, kind: 'active', day: 'd2' }, { row: 0, col: 1, kind: null, day: null },
      { row: 1, col: 0, kind: null, day: null },
    ])
    expect(progress.current.filled).toBe(1)
    expect(progress.current.size).toBe(3)
  })

  test('첫 그림의 칸은 날짜 순서대로, 쉬는 날은 쉬는 칸으로 채운다', () => {
    const progress = pictureProgress([{ day: 'd0', kind: 'frozen' }], pictures)
    expect(progress.completed).toEqual([])
    expect(progress.current.cells[0]).toEqual({ row: 0, col: 0, kind: 'frozen', day: 'd0' })
  })

  test('마지막 그림까지 채우면 처음 그림부터 다음 회차를 시작한다', () => {
    const progress = pictureProgress(Array.from({ length: 6 }, (_, i) => ({ day: `d${i}`, kind: 'active' as const })), pictures)
    expect(progress.completed.map(item => `${item.picture.id}${item.round}`)).toEqual(['a1', 'b1'])
    expect(progress.current).toMatchObject({ round: 2, filled: 1 })
    expect(progress.current.picture.id).toBe('a')
  })

  test('가로·세로 힌트는 칠할 칸의 묶음 길이다', () => {
    const progress = pictureProgress([], [{ id: 'c', title: '다', rows: ['##.#', '....', '.##.'] }])
    expect(progress.current.rowClues).toEqual([[2, 1], [], [2]])
    expect(progress.current.colClues).toEqual([[1], [1, 1], [1], [1]])
  })
})
