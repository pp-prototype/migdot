import { expect, test } from '@playwright/test'
import { dailyDots, DAY_PIECE_LIMIT, monthPicture, monthPictures, PIECES_PER_MONTH, seoulDay, type DotDay, type Picture } from '../supabase/functions/_shared/daily-dots.ts'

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

test.describe('하루 점 · 이달의 그림 조각', () => {
  // A 3 x 3 picture: corners are empty background, the five others are pieces.
  const pictures: Picture[] = [
    { id: 'a', title: '가', from: '2026-01', grid: 3, pieces: [4, 1, 3, 5, 7] },
    { id: 'b', title: '나', from: '2027-01', grid: 3, pieces: [4, 0, 2, 6, 8] },
  ]
  const active = (day: string, ...modules: string[]): DotDay => ({ day, kind: 'active', modules })

  test('그림은 시작하는 달부터 다음 그림이 나올 때까지 쓰이고, 새 그림을 더해도 지난달 그림은 그대로다', () => {
    const id = (month: string, list = pictures) => monthPicture([], month, TODAY, list).picture.id
    expect([id('2026-12'), id('2027-01'), id('2028-12')]).toEqual(['a', 'b', 'b'])
    expect(id('2025-06')).toBe('a') // before the first picture: the first one
    const more = [...pictures, { id: 'c', title: '다', from: '2027-03', grid: 3, pieces: [4] }]
    expect([id('2026-12', more), id('2027-02', more), id('2027-03', more)]).toEqual(['a', 'b', 'c'])
  })

  test('그날 기록한 앱 하나마다 한 조각, 하루 최대 세 조각, 토큰으로 메운 날은 한 조각이다', () => {
    const month = monthPicture([active('2026-12-20', 'stilla', 'galpi', 'hangjeok', 'meta-wallet'), { day: '2026-12-21', kind: 'frozen', modules: [] }], '2026-12', TODAY, pictures)
    expect(month).toMatchObject({ filled: 4, size: 5, full: false })
    expect(month.tiles.filter(tile => tile.day === '2026-12-20')).toHaveLength(DAY_PIECE_LIMIT)
    expect(month.tiles.filter(tile => tile.day === '2026-12-21').map(tile => tile.kind)).toEqual(['frozen'])
  })

  test('조각은 달마다 정해진 무작위 순서로 하나씩 들어오고, 내용이 없는 칸은 처음부터 채워져 있다', () => {
    const month = monthPicture([active('2026-12-01', 'stilla', 'galpi')], '2026-12', TODAY, pictures)
    const byPiece = (piece: number) => month.tiles.find(tile => tile.piece === piece)!
    expect(byPiece(0)).toMatchObject({ kind: 'active', day: '2026-12-01' })
    expect(byPiece(1)).toMatchObject({ kind: 'active' })
    expect(byPiece(2)).toMatchObject({ kind: null, day: null })
    // Every piece once, the same order for every account in that month.
    expect(month.tiles.flatMap(tile => tile.piece ?? []).sort()).toEqual([0, 1, 2, 3, 4])
    expect(monthPicture([], '2026-12', '2026-12-31', pictures).tiles.map(tile => tile.piece)).toEqual(month.tiles.map(tile => tile.piece))
    const fixed = month.tiles.filter(tile => tile.piece === null)
    expect(fixed).toHaveLength(4)
    expect(fixed.every(tile => tile.kind === 'fixed')).toBe(true)
    expect(month.tiles.slice(0, 4).map(tile => [tile.row, tile.col])).toEqual([[0, 0], [0, 1], [0, 2], [1, 0]])
  })

  test('다른 달의 날은 이달 그림에 들어가지 않는다', () => {
    expect(monthPicture([active('2026-11-30', 'stilla'), active('2026-12-01', 'stilla')], '2026-12', TODAY, pictures).filled).toBe(1)
  })

  test('조각을 다 모으면 넘치는 기록은 버리고 완성이다', () => {
    const days = Array.from({ length: 4 }, (_, i) => active(`2026-12-0${i + 1}`, 'stilla', 'galpi'))
    expect(monthPicture(days, '2026-12', TODAY, pictures)).toMatchObject({ filled: 5, size: 5, full: true })
  })

  test('달이 끝나면 덜 모은 그림 그대로 남고, 이번 달은 남은 날을 센다', () => {
    const november = monthPicture([active('2026-11-03', 'stilla')], '2026-11', TODAY, pictures)
    expect(november).toMatchObject({ filled: 1, full: false, closed: true, daysLeft: 0 })
    expect(monthPicture([], '2026-12', TODAY, pictures).daysLeft).toBe(9)
    expect(monthPicture([], '2026-02', '2026-02-01', pictures).daysLeft).toBe(27)
  })

  test('기록한 첫 달부터 이번 달까지 달마다 그림이 하나씩 남는다', () => {
    const months = monthPictures([active('2026-10-05', 'stilla'), active(TODAY, 'galpi')], TODAY, pictures)
    expect(months.map(month => [month.month, month.filled])).toEqual([['2026-10', 1], ['2026-11', 0], ['2026-12', 1]])
    expect(monthPictures([], TODAY, pictures).map(month => month.month)).toEqual(['2026-12'])
  })

  test('무작위 순서는 달마다 다르고, 그림에 적은 순서를 따르지 않는다', () => {
    const big: Picture[] = [{ id: 'big', title: '큰', from: '2026-01', grid: 6, pieces: Array.from({ length: 30 }, (_, i) => i + 3) }]
    const order = (month: string) => monthPicture([], month, TODAY, big).tiles.filter(tile => tile.piece !== null).sort((a, b) => a.piece! - b.piece!).map(tile => tile.index)
    expect(order('2026-12')).not.toEqual(big[0].pieces)
    expect(order('2026-12')).not.toEqual(order('2027-01'))
    expect([...order('2026-12')].sort((a, b) => a - b)).toEqual(big[0].pieces)
  })

  test('실제 그림은 한 달 30번 이용으로 완성되고, 조각은 겹치지 않는다', async () => {
    const { pictures: real } = await import('../src/shared/dots/pictures.ts')
    for (const picture of real) {
      expect(picture.pieces, picture.id).toHaveLength(PIECES_PER_MONTH)
      expect(new Set(picture.pieces).size, picture.id).toBe(picture.pieces.length)
      expect(picture.pieces.every(index => index >= 0 && index < picture.grid ** 2), picture.id).toBe(true)
    }
  })
})
