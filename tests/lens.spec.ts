import { expect, test } from '@playwright/test'
import {
  choreDone, clear, jjOf, levelOf, periodStart, prepOf, press, readWorkspace, statusOf, unclear, unpress,
  type Project,
} from '../supabase/functions/_shared/lens.ts'

/** Noon in Seoul on that day. */
const at = (day: string) => new Date(`${day}T12:00:00+09:00`)
const THU = '2026-12-31', WED = '2026-12-30', NEXT_THU = '2027-01-07'

const maple = (patch: Partial<Project> = {}): Project => ({
  id: 'maple', subject: '메이플스토리', goal: '검은마법사 솔로 격파', createdAt: '2026-12-01T00:00:00.000Z', resetWeekday: 4, weeklyHours: 5,
  startLevel: 7, maxLevel: 30, focus: 10, focusSetAt: '2026-12-01T00:00:00.000Z', status: 'active',
  achievements: [
    { id: 'sym', title: '아케인 심볼 Lv.20', type: 'REACH', reward: 1, after: [], prep: 5, unlock: '사냥 효율 상승' },
    { id: 'lucid', title: '하드 루시드 첫 격파', type: 'BOSS', reward: 1, after: [], prep: 4, unlock: '하드 윌 도전 가능', estimate: { min: 60, expected: 120, max: 300 } },
    { id: 'will', title: '하드 윌 첫 격파', type: 'BOSS', reward: 2, after: ['lucid'], unlock: '초점 도달' },
  ],
  chores: [
    { id: 'daily', title: '아케인 일퀘', note: '주 합계', minutes: 30, feeds: 'lucid' },
    { id: 'epic', title: '에픽 던전', note: '주 1회', minutes: 20, feeds: 'sym' },
  ],
  presses: [], clears: [], captures: [], focusHistory: [], ...patch,
})

test.describe('렌즈 · 규칙', () => {
  test('주기는 리셋 요일 당일에 새로 시작한다', () => {
    expect(periodStart(THU, 4)).toBe(THU)
    expect(periodStart(WED, 4)).toBe('2026-12-24')
    expect(periodStart('2027-01-03', 0)).toBe('2027-01-03')
  })

  test('레벨은 시작 레벨에 깬 업적의 보상을 더하고, 잠긴 업적은 깨지지 않는다', () => {
    const p = maple()
    expect(levelOf(p)).toBe(7)
    expect(statusOf(p, 'will')).toBe('locked')
    expect(levelOf(clear(p, 'will', at(THU)))).toBe(7)
    expect(clear(p, 'will', at(THU))).toBe(p)
    const lucid = clear(p, 'lucid', at(THU))
    expect(levelOf(lucid)).toBe(8)
    expect(statusOf(lucid, 'will')).toBe('open')
    expect(levelOf(clear(lucid, 'will', at(THU)))).toBe(10)
    expect(levelOf(clear(maple({ startLevel: 29 }), 'lucid', at(THU)))).toBe(29 + 1)
    expect(levelOf(clear(clear(maple({ startLevel: 28 }), 'lucid', at(THU)), 'will', at(THU)))).toBe(30)
  })

  test('같은 주기에 같은 숙제는 한 번만 짬이 된다', () => {
    const once = press(maple(), 'daily', at(THU))
    expect(press(once, 'daily', at('2027-01-06'))).toBe(once)
    expect(jjOf(once).count).toBe(1)
    expect(choreDone(once, 'daily', '2027-01-06')).toBe(true)
    expect(choreDone(once, 'daily', NEXT_THU)).toBe(false)
    const twice = press(once, 'daily', at(NEXT_THU))
    expect(jjOf(twice)).toMatchObject({ count: 2, minutes: 60 })
  })

  test('짬 10칸이 짬 1레벨이다', () => {
    let p = maple()
    for (let week = 0; week < 11; week++) p = press(p, 'daily', new Date(at(THU).getTime() + week * 7 * 86_400_000))
    expect(jjOf(p)).toMatchObject({ count: 11, level: 1, inLevel: 1 })
  })

  test('되돌리기는 이번 주기의 누름만 지운다', () => {
    const p = press(press(maple(), 'daily', at(WED)), 'daily', at(THU))
    const undone = unpress(p, 'daily', THU)
    expect(undone.presses.map(item => item.day)).toEqual([WED])
    expect(unpress(maple(), 'daily', THU).presses).toEqual([])
  })

  test('준비 칸은 연결된 숙제의 누름이고 다 차지 않아도 깰 수 있다', () => {
    let p = maple()
    for (let week = 0; week < 6; week++) p = press(p, 'daily', new Date(at(THU).getTime() + week * 7 * 86_400_000))
    expect(prepOf(p, 'lucid')).toBe(4)
    expect(prepOf(press(maple(), 'daily', at(THU)), 'lucid')).toBe(1)
    expect(statusOf(clear(press(maple(), 'daily', at(THU)), 'lucid', at(THU)), 'lucid')).toBe('cleared')
  })

  test('초점에 닿으면 한 번 기록하고, 되돌려도 기록은 남는다', () => {
    const reached = clear(clear(maple(), 'lucid', at(THU)), 'will', at(THU))
    expect(reached.focusHistory).toEqual([{ level: 10, reachedAt: at(THU).toISOString() }])
    const undone = unclear(reached, 'will')
    expect(levelOf(undone)).toBe(8)
    expect(undone.focusHistory).toHaveLength(1)
    expect(clear(undone, 'will', at(NEXT_THU)).focusHistory).toHaveLength(1)
  })

  test('깸에는 예상 시간이 기본으로 남고, 되돌려도 사진은 남는다', () => {
    const p = clear(maple(), 'lucid', at(THU))
    expect(p.clears[0]).toEqual({ achievement: 'lucid', day: THU, at: at(THU).toISOString(), minutes: 120 })
    expect(clear(maple(), 'sym', at(THU), 45).clears[0].minutes).toBe(45)
    expect(clear(maple(), 'sym', at(THU)).clears[0].minutes).toBeNull()
    const shot = { achievement: 'lucid', path: 'me/a.webp', at: at(THU).toISOString() }
    const undone = unclear({ ...p, captures: [shot] }, 'lucid')
    expect(undone.clears).toEqual([])
    expect(undone.captures).toEqual([shot])
  })

  test('지운 카드의 기록: 누름은 짬에 남고 시간에서 빠지며, 깸은 레벨에서 빠진다', () => {
    const pressed = press(maple(), 'daily', at(THU))
    const noChore = { ...pressed, chores: pressed.chores.filter(chore => chore.id !== 'daily') }
    expect(jjOf(noChore)).toMatchObject({ count: 1, minutes: 0 })
    const cleared = clear(maple(), 'lucid', at(THU))
    const noLucid = { ...cleared, achievements: cleared.achievements.filter(a => a.id !== 'lucid') }
    expect(levelOf(noLucid)).toBe(7)
    expect(statusOf({ ...maple(), achievements: maple().achievements.filter(a => a.id !== 'lucid') }, 'will')).toBe('open')
  })

  test('함수는 인자를 바꾸지 않는다', () => {
    const p = maple()
    const before = JSON.stringify(p)
    unclear(clear(press(p, 'daily', at(THU)), 'lucid', at(THU)), 'lucid')
    expect(JSON.stringify(p)).toBe(before)
  })

  test('작업공간은 버전 1만 읽는다', () => {
    const blank = { version: 1, activeProject: null, projects: [] }
    expect(readWorkspace(blank)).toEqual(blank)
    expect(readWorkspace({ version: 2 })).toBeNull()
    expect(readWorkspace(null)).toBeNull()
    expect(readWorkspace({ version: 1, activeProject: null, projects: {} })).toBeNull()
  })
})
