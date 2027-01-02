import { expect, test, type Page } from '@playwright/test'
import {
  autoTiers, boardOf, choreDone, clear, coinsOf, forecastTier, jjOf, levelOf, nextGoal, passOf, periodStart, pointsFor, pointsOf, prepOf, press, problemsOf, readWorkspace, seasonOf, sizeOf, stateOf, statusOf, systemLine, tierOf, tiersOf, unclear, unpress,
  type Achievement, type Project,
} from '../supabase/functions/_shared/lens.ts'
import { openApp } from './helpers/shell'
import { readFileSync } from 'node:fs'
import { buildPrompt, projectFromAnswer, readAnswer } from '../supabase/functions/_shared/lens-answer.ts'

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
    expect(p.clears[0]).toEqual({ achievement: 'lucid', day: THU, at: at(THU).toISOString(), minutes: 120, snapshot: { tier: '실버', points: 1000, missions: 1, chores: 0 } })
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


/** Ten tiers by hand: low steps up to 다이아몬드, 마스터 needs 3,000 and the gate mission. */
const laddered = (gate = 'lucid', patch: Partial<Project> = {}): Project => maple({
  tiers: [100, 200, 300, 400, 500, 600, 700, 3000, 3500, 4000].map((need, i) => (i === 7 ? { need, gate } : { need })), ...patch,
})
const withPoints = (p: Project, id: string, points: number): Project => ({ ...p, achievements: p.achievements.map(a => (a.id === id ? { ...a, points } : a)) })

test.describe('렌즈 · 시즌', () => {
  test('미션 점수는 적힌 점수, 없으면 보상으로 바꾼다', () => {
    const a = (patch: Partial<Achievement>) => ({ id: 'x', title: 'x', type: 'REACH' as const, reward: 1, after: [], unlock: '', ...patch })
    expect([pointsFor(a({ reward: 1 })), pointsFor(a({ reward: 2 })), pointsFor(a({ reward: 3 })), pointsFor(a({ reward: 5 }))]).toEqual([1000, 3000, 8000, 8000])
    expect(pointsFor(a({ reward: 1, points: 2500 }))).toBe(2500)
    expect(pointsOf(clear(maple(), 'lucid', at(THU)))).toBe(1000)
    const gone = clear(maple(), 'lucid', at(THU))
    expect(pointsOf({ ...gone, achievements: gone.achievements.filter(x => x.id !== 'lucid') })).toBe(0)
  })

  test('자동 사다리는 점수 합의 비율이고, 작아도 0보다 큰 오름차순이다', () => {
    expect(autoTiers(94000).map(t => t.need)).toEqual([4000, 7500, 12000, 18000, 24500, 32000, 40500, 54500, 71500, 94000])
    const small = autoTiers(6000).map(t => t.need)
    expect(small).toHaveLength(10)
    small.forEach((need, i) => { expect(need).toBeGreaterThan(i ? small[i - 1] : 0) })
    expect(small[9]).toBeGreaterThanOrEqual(6000)
    expect(tiersOf(maple()).map(t => t.name)).toEqual(['브론즈', '실버', '골드', '플래티넘', '에메랄드', '사파이어', '다이아몬드', '마스터', '그랜드마스터', '챌린저'])
    expect(tiersOf(maple()).map(t => t.need)).toEqual(autoTiers(5000).map(t => t.need))
    expect(tiersOf(laddered())[7]).toEqual({ name: '마스터', need: 3000, gate: 'lucid' })
  })

  test('티어는 아래부터 차례로 오르고, 관문을 깨기 전에는 그 위로 못 간다', () => {
    const p = withPoints(laddered(), 'sym', 5000)
    expect(tierOf(p)).toBe(-1)
    const sym = clear(p, 'sym', at(THU))
    expect(tierOf(sym)).toBe(6)
    const gated = clear(sym, 'lucid', at(THU))
    expect(tierOf(gated)).toBe(9)
    expect(tierOf(unclear(gated, 'lucid'))).toBe(6)
  })

  test('브론즈 필수 미션을 모두 완료해야 점수가 충분해도 승급하고, 취소하면 내려간다', () => {
    const p = withPoints(laddered(), 'sym', 5000)
    p.tiers![0].required = ['sym', 'lucid']
    const one = clear(p, 'sym', at(THU))
    expect(tierOf(one)).toBe(-1)
    expect(nextGoal(one)?.id).toBe('lucid')
    const both = clear(one, 'lucid', at(THU))
    expect(tierOf(both)).toBe(9)
    expect(tierOf(unclear(both, 'lucid'))).toBe(-1)
  })

  test('다음 목표는 관문, 잠긴 관문이면 그 선행, 아니면 가장 큰 열린 미션', () => {
    expect(nextGoal(withPoints(laddered(), 'lucid', 2000))?.id).toBe('lucid')
    const sym = clear(laddered(), 'sym', at(THU))
    expect(nextGoal(sym)?.id).toBe('lucid')
    expect(nextGoal(clear(laddered('will'), 'sym', at(THU)))?.id).toBe('lucid')
    let all = laddered()
    for (const id of ['sym', 'lucid', 'will']) all = clear(all, id, at(THU))
    expect(nextGoal(all)).toBeNull()
  })

  test('시즌은 만든 날부터 12주', () => {
    expect(seasonOf(maple(), '2026-12-01')).toEqual({ week: 1, weeks: 12, daysLeft: 84, ended: false })
    expect(seasonOf(maple(), '2026-12-15')).toMatchObject({ week: 3, daysLeft: 70 })
    expect(seasonOf(maple(), addDays('2026-12-01', 84))).toMatchObject({ ended: true, daysLeft: 0 })
    expect(seasonOf(maple({ season: { startAt: '2027-01-05T00:00:00.000Z', weeks: 4 } }), '2027-01-06')).toMatchObject({ week: 1, weeks: 4, daysLeft: 27 })
  })

  test('이번 주 패스는 숙제 하나에 100, 500까지이고, 코인은 누름마다 300', () => {
    const six = maple({ chores: ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, title: id, note: '', minutes: 10 })) })
    let p = six
    for (const id of ['a', 'b']) p = press(p, id, at(THU))
    expect(passOf(p, THU)).toEqual({ points: 200, cap: 500 })
    for (const id of ['c', 'd', 'e', 'f']) p = press(p, id, at(THU))
    expect(passOf(p, THU).points).toBe(500)
    expect(passOf(p, NEXT_THU).points).toBe(0)
    expect(coinsOf(press(press(press(six, 'a', at(WED)), 'a', at(THU)), 'b', at(THU)))).toBe(900)
  })

  test('시즌 예측은 주간 시간 안에 깨지는 미션으로 닿는 티어', () => {
    expect(forecastTier(laddered(), 1, 12)).toBe(6)
    expect(forecastTier(laddered(), 2, 12)).toBe(9)
  })

  test('티어가 오르면 사실만 알린다', () => {
    expect(systemLine({ kind: 'tier', from: '실버', to: '골드', outcome: '30단계 격파' })).toBe('[SYSTEM] 실버 → 골드. 30단계 격파')
  })
})


const fixture = (name: string) => readFileSync(new URL(`./fixtures/lens/${name}`, import.meta.url), 'utf8')

test.describe('렌즈 · 회신서', () => {
  test('의뢰서 3판은 점수와 티어를 받아 오고 징검다리는 묻지 않는다', () => {
    const prompt = buildPrompt({ subject: '천하제일상 거상', goal: '각성 다문천왕 만들기', state: '', asOf: '2026년 12월' })
    for (const text of ['- 지금 상태: 알려 주지 않음. 처음 시작한다고 가정하고', '## 티어', '관문: <업적 제목>', '+<점수>점', '미션은 30개까지', '- 목표: 각성 다문천왕 만들기', '- 기준 시점: 2026년 12월']) expect(prompt).toContain(text)
    expect(prompt).not.toContain('## 징검다리')
    expect(buildPrompt({ subject: 'a', goal: 'b', state: '주인공 220레벨', asOf: '2026년 12월' })).toContain('- 지금 상태: 주인공 220레벨')
  })

  test('자동 티어의 점수 문턱은 선택 탐구를 추가해도 같다', () => {
    const p = maple({ tiers: undefined })
    const extra: Achievement = { ...p.achievements[0], id: 'play', type: 'PLAY', points: 9000 }
    expect(tiersOf({ ...p, achievements: [...p.achievements, extra] })).toEqual(tiersOf(p))
  })

  test('3판 답은 점수, 티어 10단계, 관문을 그대로 읽는다', () => {
    const a = readAnswer(fixture('answer-v3.md'))
    expect([a.achievements.length, a.chores.length, a.tierNote, a.unread, a.missing]).toEqual([24, 13, 'given', [], []])
    expect(a.tiers).toHaveLength(10)
    expect(a.tiers![7].gate).toBe(a.achievements.find(x => x.title === '다문천왕 260레벨 확장 완료')!.id)
    expect(a.tiers![0].gate).toBeUndefined()
    expect(a.achievements.reduce((sum, x) => sum + (x.points ?? 0), 0)).toBe(94000)
  })

  test('ChatGPT식 복사본(굵은 제목, 이스케이프, 링크)도 읽고, 티어가 없으면 앱이 계산한다', () => {
    const a = readAnswer(fixture('answer-other.md'))
    expect([a.achievements.length, a.sources.length, a.tiers, a.tierNote]).toEqual([24, 16, null, 'auto'])
    expect(a.sources[0].url).toBe('https://www.gersang.co.kr/news/notice.gs?GSbid=1004&page=14')
    expect(a.achievements[0].points).toBeUndefined()
    expect(readAnswer(fixture('answer-claude.md'))).toMatchObject({ unread: [] })
    expect(readAnswer(fixture('answer-claude.md')).achievements).toHaveLength(15)
  })

  test('엉성한 티어는 통째로 다시 계산하고, 없는 관문만 비운다', () => {
    const v3 = fixture('answer-v3.md')
    const nine = v3.replace(/- 챌린저 \| 94000[^\n]*\n/, '')
    expect(readAnswer(nine)).toMatchObject({ tiers: null, tierNote: 'rebuilt' })
    expect(readAnswer(v3.replace('실버 | 8000', '실버 | 2000'))).toMatchObject({ tiers: null, tierNote: 'rebuilt' })
    const typo = readAnswer(v3.replace('관문: 다문천왕 260레벨 확장 완료', '관문: 다문천왕 확장'))
    expect(typo.tiers![7].gate).toBeUndefined()
    expect(typo.missing).toContain("티어 '마스터'의 관문 '다문천왕 확장'")
  })

  test('답으로 시즌 프로젝트를 만든다', () => {
    const p = projectFromAnswer(readAnswer(fixture('answer-v3.md')), { subject: '천하제일상 거상', goal: '각성 다문천왕 만들기', weeklyHours: 3, now: new Date('2026-12-31T03:00:00Z'), prompt: 'P', raw: 'R' })
    expect(p.tiers).toHaveLength(10)
    expect(p).toMatchObject({ weeklyHours: 3, startLevel: 1, season: { weeks: 12 }, analysis: { prompt: 'P', raw: 'R' } })
    expect(p.maxLevel).toBe(1 + p.achievements.reduce((sum, a) => sum + a.reward, 0))
    expect(problemsOf(p).filter(x => x.kind !== 'reward')).toEqual([])
  })
})

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const achievement = (patch: Partial<Achievement>): Achievement => ({ id: 'a', title: 'A', type: 'REACH', reward: 1, after: [], unlock: '', ...patch })
/** Presses one chore once a week, `count` weeks in a row from `from`. */
function weekly(p: Project, chore: string, from: string, count: number) {
  for (let week = 0; week < count; week++) p = press(p, chore, at(addDays(from, week * 7)))
  return p
}

test.describe('렌즈 · 보드와 상태', () => {
  test('카드 크기는 보상과 유형으로 정한다', () => {
    expect(sizeOf(achievement({ reward: 2 }))).toBe('s4')
    expect(sizeOf(achievement({ type: 'BOSS' }))).toBe('s2')
    expect(sizeOf(achievement({ type: 'FINISH' }))).toBe('s2')
    expect(sizeOf(achievement({ type: 'REACH' }))).toBe('s2w')
  })

  test('보드에는 열린 업적과 바로 다음에 열릴 업적, 이번 초점에서 깬 업적이 오른다', () => {
    const end = achievement({ id: 'end', title: '끝', after: ['will'] })
    const p = maple({ achievements: [...maple().achievements, end] })
    const ids = (q: Project) => boardOf(q, THU).achievements.map(item => `${item.achievement.id}:${item.status}`)
    expect(ids(p)).toEqual(['sym:open', 'lucid:open', 'will:locked'])
    const lucid = clear(p, 'lucid', at(THU))
    expect(ids(lucid)).toEqual(['sym:open', 'lucid:cleared', 'will:open', 'end:locked'])
    // Cleared before the current focus was set: it belongs to the archive.
    expect(ids({ ...lucid, focusSetAt: at(NEXT_THU).toISOString() })).toEqual(['sym:open', 'will:open', 'end:locked'])
  })

  test('보드의 업적에는 준비 칸, 크기, 사진이 붙는다', () => {
    const shot = { achievement: 'lucid', path: 'me/a.webp', at: at(THU).toISOString() }
    const p = { ...clear(press(maple(), 'daily', at(WED)), 'lucid', at(THU)), captures: [shot] }
    const lucid = boardOf(p, THU).achievements.find(item => item.achievement.id === 'lucid')!
    expect(lucid).toMatchObject({ status: 'cleared', prep: 1, size: 's2', capture: shot })
    expect(boardOf(p, THU).achievements.find(item => item.achievement.id === 'sym')!.capture).toBeUndefined()
  })

  test('숙제 카드는 이번 주기에 눌렀는지와 넓이를 가진다', () => {
    const p = press(maple({ chores: [...maple().chores, { id: 'bosses', title: '보스 묶음', note: '', minutes: 60, wide: true }] }), 'daily', at(WED))
    expect(boardOf(p, WED).chores.map(item => [item.chore.id, item.done, item.size])).toEqual([['daily', true, 's1'], ['epic', false, 's1'], ['bosses', false, 's2w']])
    expect(boardOf(p, THU).chores[0].done).toBe(false)
  })

  test('마지막 기록에서 14일째면 멈춤이다', () => {
    const p = press(maple(), 'daily', at(THU))
    expect(stateOf(p, addDays(THU, 13))).toBe('active')
    expect(stateOf(p, addDays(THU, 14))).toBe('idle')
    expect(stateOf(clear(p, 'lucid', at(addDays(THU, 10))), addDays(THU, 20))).toBe('active')
    expect(stateOf(maple(), '2026-12-14')).toBe('active')
    expect(stateOf(maple(), '2026-12-15')).toBe('idle')
  })

  test('마지막 깸 뒤로 짬이 20칸 쌓이면 정체다', () => {
    const many = (count: number) => weekly(maple(), 'daily', THU, count)
    const last = (count: number) => addDays(THU, (count - 1) * 7)
    expect(stateOf(many(19), last(19))).toBe('active')
    expect(stateOf(many(20), last(20))).toBe('stalled')
    const clearedEarly = clear(weekly(maple(), 'daily', THU, 5), 'sym', at(addDays(THU, 29)))
    const after = weekly(clearedEarly, 'epic', addDays(THU, 35), 19)
    expect(stateOf(after, addDays(THU, 35 + 18 * 7))).toBe('active')
    expect(stateOf(press(after, 'daily', at(addDays(THU, 35 + 18 * 7))), addDays(THU, 35 + 18 * 7))).toBe('stalled')
  })

  test('보드 검사: 순환, 없는 참조, 상한과 다른 보상 합', () => {
    expect(problemsOf(maple({ maxLevel: 11 }))).toEqual([])
    expect(problemsOf(maple())).toEqual([{ kind: 'reward', total: 4, maxLevel: 30 }])
    const cycle = maple({ maxLevel: 9, achievements: [achievement({ id: 'a', after: ['b'] }), achievement({ id: 'b', after: ['a'] })], chores: [] })
    expect(problemsOf(cycle)).toEqual([{ kind: 'cycle', ids: ['a', 'b', 'a'] }])
    const missing = maple({ maxLevel: 8, achievements: [achievement({ id: 'a', after: ['ghost'] })], chores: [{ id: 'c', title: 'C', note: '', minutes: 1, feeds: 'nope' }] })
    expect(problemsOf(missing)).toEqual([{ kind: 'missing', id: 'a', ref: 'ghost' }, { kind: 'missing', id: 'c', ref: 'nope' }])
  })

  test('시스템 문장은 사실만 말한다', () => {
    expect(systemLine({ kind: 'level', from: 7, to: 8, unlock: '하드 윌 도전 가능' })).toBe('[SYSTEM] Lv.7 → Lv.8. 이제 할 수 있는 것: 하드 윌 도전 가능')
    expect(systemLine({ kind: 'focus', level: 10 })).toBe('[SYSTEM] 초점 Lv.10 달성. 다음 초점을 고르거나 쉬어 가도 됩니다.')
    expect(systemLine({ kind: 'jj', level: 5, hours: 41 })).toBe('[SYSTEM] 짬 Lv.5 도달. 누적 약 41시간.')
    expect(systemLine({ kind: 'locked', needs: ['하드 루시드 첫 격파'] })).toBe('[SYSTEM] 먼저 깨야 합니다: 하드 루시드 첫 격파')
  })
})

async function openLens(page: Page) {
  await page.goto('/')
  await openApp(page, '렌즈')
  await expect(page.getByLabel('내 티어 실버')).toBeVisible()
}
/** A mission row's main button, found by the start of its name. */
const mission = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^${title.replace(/[()]/g, '\\$&')}`) })
const row = (page: Page, title: string) => page.locator('[data-mission]', { has: mission(page, title) })
const tab = (page: Page, name: string) => page.getByRole('tablist', { name: '미션' }).getByRole('tab', { name })
const toast = (page: Page) => page.getByRole('status')

test.describe('렌즈 · 대시보드', () => {
  test('첫 화면에 티어, 점수, 다음 티어까지, 주간 및 누적 숙제이 보인다', async ({ page }) => {
    await openLens(page)
    const tier = page.getByLabel('내 티어 실버')
    await expect(tier).toContainText('9,000점')
    await expect(tier).toContainText('골드까지 5,000점 남음')
    await expect(page.getByText('이번 주 숙제 1/13')).toBeVisible()
    await expect(page.getByLabel('누적 숙제 21회')).toBeVisible()
    await expect(tab(page, '레벨')).toHaveAttribute('aria-selected', 'true')
    await expect(row(page, '다문천왕 250레벨 달성')).toContainText('+3,000')
    await tab(page, '관문').click()
    await expect(row(page, '다문천왕 260레벨 확장 완료')).toHaveAttribute('data-state', 'locked')
  })

  test('주간 성장을 완료하면 주간 및 누적 횟수이 오르고, 다시 누르면 되돌릴지 묻는다', async ({ page }) => {
    await openLens(page)
    await tab(page, '주간 성장').click()
    const quest = row(page, '민쿤의 진시황의 전설 주간 퀘스트')
    await quest.getByRole('button', { name: '완료' }).click()
    await expect(page.getByText('이번 주 숙제 2/13')).toBeVisible()
    await expect(page.getByLabel('누적 숙제 22회')).toBeVisible()
    page.once('dialog', dialog => dialog.dismiss())
    await quest.getByRole('button', { name: '되돌리기' }).click()
    await expect(page.getByText('이번 주 숙제 2/13')).toBeVisible()
  })

  test('미션을 깨면 점수가 오르고, 문턱을 넘으면 티어가 오른다', async ({ page }) => {
    await openLens(page)
    await tab(page, '수집·제작').click()
    await mission(page, '다문천왕부 확보').click()
    const tier = page.getByLabel('내 티어 실버')
    await expect(tier).toContainText('12,000점')
    await expect(tier).toContainText('골드까지 2,000점 남음')
    await mission(page, '상시 강주박 수단 확보').click()
    await expect(toast(page)).toContainText('[SYSTEM] 실버 → 골드. 다문천왕부와 상시 강주박 수단을 확보했다.')
    await expect(page.getByLabel('내 티어 골드')).toBeVisible()
  })

  test('실버 도달 상태와 골드 필수 미션, 브론즈 기록을 확인한다', async ({ page }) => {
    await openLens(page)
    await expect(page.getByLabel('내 티어 실버')).toContainText('무도장 개인전 30단계를 격파')
    const gold = page.getByRole('region', { name: '골드 도달 조건' })
    await expect(gold).toContainText('필수 미션 0/2')
    await tab(page, '수집·제작').click()
    await mission(page, '다문천왕부 확보').click()
    await expect(gold).toContainText('필수 미션 1/2')
    await page.getByRole('button', { name: '브론즈 3,000점' }).click()
    const bronze = page.getByRole('region', { name: '브론즈 도달 조건' })
    await expect(bronze).toContainText('화포장 오문 사냥터에 진입')
    await expect(bronze).toContainText('필수 미션 2/2')
    await expect(page.getByText(/칭호|훈장|짬 코인|이번 주 패스/)).toHaveCount(0)
  })

  test('지역 입장과 가이드, 목록 스크롤, 미션 및 전시실 붙여넣기', async ({ page }) => {
    await openLens(page)
    await expect(page.getByRole('img', { name: '기본 사용자 아이콘' })).toBeVisible()
    await tab(page, '수집·제작').click()
    const list = page.getByRole('tabpanel', { name: '수집·제작' })
    expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
    await row(page, '다문천왕부 확보').getByText('플레이 가이드').click()
    await expect(list.getByText(/장착 전후/)).toBeVisible()
    await page.setViewportSize({ width: 400, height: 800 })
    await tab(page, '플레이 탐구').click()
    const experiment = row(page, '오문 사냥터에서 두 가지 진형으로 한 판씩 비교')
    await experiment.getByText('탐구 질문').click()
    await expect(experiment.getByText(/동료를 지키는 배치/)).toBeVisible()
    await tab(page, '지역 입장').click()
    const area = row(page, '화포장 오문 사냥터 진입')
    await area.getByText(/붙여넣기/).click()
    const paste = () => page.evaluate(async () => {
      const data = new DataTransfer()
      const canvas = document.createElement('canvas')
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!)))
      data.items.add(new File([blob], 'capture.png', { type: 'image/png' }))
      document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
    })
    await paste()
    await expect(area).toHaveAttribute('data-captured', 'true')
    await mission(page, '화포장 오문 사냥터 진입').click()
    await expect(page.getByLabel('사진 추가')).toBeAttached()
    await paste()
    await expect(page.getByText('사진 2', { exact: true })).toBeVisible()
  })

  test('깬 미션에 사진을 붙이고, 되돌렸다 다시 깨도 사진이 남는다', async ({ page }) => {
    await openLens(page)
    await tab(page, '관문').click()
    const duel = row(page, '무도장 개인전 30단계 격파')
    await expect(duel).toHaveAttribute('data-captured', 'false')
    const input = page.getByLabel('사진 올리기: 무도장 개인전 30단계 격파')
    await input.focus()
    await expect(input).toBeFocused()
    await input.setInputFiles({ name: 'duel.png', mimeType: 'image/png', buffer: await pngBuffer(page) })
    await expect(duel).toHaveAttribute('data-captured', 'true')
    page.once('dialog', dialog => dialog.accept())
    await duel.getByRole('button', { name: '되돌리기' }).click()
    await expect(duel).toHaveAttribute('data-captured', 'false')
    await mission(page, '무도장 개인전 30단계 격파').click()
    await expect(duel).toHaveAttribute('data-captured', 'true')
  })

  test('점수와 티어가 없는 예전 프로젝트도 자동 사다리로 열린다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('tablist', { name: '프로젝트' }).getByRole('tab', { name: /일렉기타/ }).click()
    await expect(page.getByLabel(/^내 티어 /)).toBeVisible()
    await expect(page.getByRole('button', { name: /^챌린저 [\d,]+점$/ })).toBeVisible()
  })

  test('모바일 첫 화면에서 미션을 누를 수 있고 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await openLens(page)
    const box = await page.locator('[data-mission]').first().boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(860)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
  })
})

/** A 64×40 PNG painted in the page, so no picture file lives in the repo. */
async function pngBuffer(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 64; canvas.height = 40
    const context = canvas.getContext('2d')!
    context.fillStyle = '#c0392b'; context.fillRect(0, 0, 64, 40)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  return Buffer.from(data, 'base64')
}

/* ---- signed in: the board lives in lens_workspaces, mocked like PostgREST would answer ---- */

const uid = '22222222-2222-4222-8222-222222222222'
async function cloudLens(page: Page, { delay = 0, photo = '' } = {}) {
  const now = new Date().toISOString()
  const project: Project = {
    id: 'p1', subject: '메이플스토리', goal: '하드 보스 격파', createdAt: now, resetWeekday: 4, weeklyHours: 5,
    startLevel: 1, maxLevel: 3, focus: 3, focusSetAt: now, status: 'active',
    achievements: [{ id: 'boss', title: '첫 보스', type: 'BOSS', reward: 2, after: [], unlock: '다음 보스' }],
    chores: [{ id: 'c1', title: '주간 보스', note: '', minutes: 30 }, { id: 'c2', title: '주간 퀘스트', note: '', minutes: 30 }],
    presses: [], clears: photo ? [{ achievement: 'boss', day: now.slice(0, 10), at: now, minutes: null }] : [],
    captures: photo ? [{ achievement: 'boss', path: photo, at: now }] : [], focusHistory: [],
  }
  const signs: string[][] = []
  const deleted: string[] = []
  const store = { row: { revision: 'r0', workspace: { version: 1, activeProject: 'p1', projects: [project] } } as { revision: string; workspace: unknown } }
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(), url = new URL(req.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'content-type': 'application/json' }
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (url.pathname.endsWith('/user')) return json(user)
    if (url.pathname.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['lens'] })
    if (url.pathname === '/storage/v1/object/lens-photos' && req.method() === 'DELETE') {
      deleted.push(...req.postDataJSON().prefixes)
      return json([])
    }
    if (url.pathname === '/storage/v1/object/sign/lens-photos') {
      // The file is gone: Storage answers without a signed URL.
      const paths = (req.postDataJSON() as { paths: string[] }).paths
      signs.push(paths)
      return json(paths.map(path => ({ path, signedURL: null, error: 'Object not found' })))
    }
    if (url.pathname === '/rest/v1/lens_workspaces') {
      if (req.method() === 'PATCH') {
        await new Promise(done => setTimeout(done, delay))
        if (url.searchParams.get('revision') !== `eq.${store.row.revision}`) return json([])
        store.row = req.postDataJSON()
      }
      return json([store.row])
    }
    return json({ code: 'unexpected' }, 400)
  })
  return Object.assign(store, { signs, deleted })
}
const pressesOf = (store: { row: { workspace: unknown } }) => (store.row.workspace as { projects: Project[] }).projects[0].presses.map(p => p.chore)

test.describe('렌즈 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('프로젝트 삭제를 취소하거나 마지막 프로젝트를 삭제하고 다시 연다', async ({ page }) => {
    const store = await cloudLens(page, { photo: uid + '/capture.webp' })
    const workspace = store.row.workspace as { projects: Project[] }
    workspace.projects[0].photo = uid + '/cover.webp'
    await page.goto('/lens/library')
    const remove = page.getByRole('button', { name: '하드 보스 격파 프로젝트 삭제' })
    await remove.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('메이플스토리 · 하드 보스 격파')
    await dialog.getByText('취소').click()
    await expect(remove).toBeVisible()
    expect(store.row.revision).toBe('r0')
    expect(store.deleted).toEqual([])
    await remove.click()
    await dialog.getByRole('button', { name: '삭제', exact: true }).click()
    await expect(page.getByText(/아직 프로젝트가 없습니다/)).toBeVisible()
    await expect.poll(() => store.deleted).toEqual([uid + '/capture.webp', uid + '/cover.webp'])
    expect(store.row.workspace).toMatchObject({ activeProject: null, projects: [] })
    await page.goto('/lens')
    await expect(page.getByText(/아직 프로젝트가 없습니다/)).toBeVisible()
  })

  test('삭제가 충돌하면 사진과 다른 기기에서 수정한 프로젝트를 유지한다', async ({ page }) => {
    const store = await cloudLens(page, { photo: uid + '/keep.webp' })
    await page.goto('/lens/library')
    await page.getByRole('button', { name: /프로젝트 삭제/ }).click()
    store.row.revision = 'other'
    await page.getByRole('button', { name: '삭제', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('다른 기기')
    await expect(page.getByText('하드 보스 격파')).toBeVisible()
    expect(store.deleted).toEqual([])
  })

  test('모바일에서 현재 프로젝트를 삭제하면 다른 프로젝트와 공유 사진을 유지한다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    const store = await cloudLens(page, { photo: uid + '/shared.webp' })
    const workspace = store.row.workspace as { projects: Project[] }
    workspace.projects.push({ ...workspace.projects[0], id: 'p2', goal: '두 번째 목표' })
    await page.goto('/lens/library')
    await page.getByRole('button', { name: '하드 보스 격파 프로젝트 삭제' }).click()
    await page.getByRole('button', { name: '삭제', exact: true }).click()
    await expect(page.getByText('하드 보스 격파')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /프로젝트 삭제/ })).toBeEnabled()
    expect(store.row.workspace).toMatchObject({ activeProject: 'p2', projects: [{ id: 'p2' }] })
    expect(store.deleted).toEqual([])
  })

  test('저장이 끝나기 전에 다른 숙제를 완료해도 둘 다 저장된다', async ({ page }) => {
    const store = await cloudLens(page, { delay: 500 })
    await page.goto('/lens')
    await tab(page, '주간 성장').click()
    await expect(page.getByText('이번 주 숙제 0/2')).toBeVisible()
    await row(page, '주간 보스').getByRole('button', { name: '완료' }).click()
    await row(page, '주간 퀘스트').getByRole('button', { name: '완료' }).click()
    await expect(page.getByText('이번 주 숙제 2/2')).toBeVisible()
    await expect.poll(() => pressesOf(store)).toEqual(['c1', 'c2'])
  })

  test('지워진 사진은 한 번만 서명을 청하고 다시 조르지 않는다', async ({ page }) => {
    const store = await cloudLens(page, { photo: `${uid}/gone.webp` })
    await page.goto('/lens')
    await expect(page.getByRole('heading', { name: '하드 보스 격파' })).toBeVisible()
    await page.waitForTimeout(1500)
    expect(store.signs.length).toBe(1)
  })

  test('다른 기기에서 먼저 저장했으면 그 보드를 불러오고 다시 누르라고 알린다', async ({ page }) => {
    const store = await cloudLens(page)
    await page.goto('/lens')
    await expect(page.getByRole('heading', { name: '하드 보스 격파' })).toBeVisible()
    const elsewhere = structuredClone(store.row.workspace) as { projects: Project[] }
    elsewhere.projects[0].goal = '다른 기기의 목표'
    store.row = { revision: 'other', workspace: elsewhere }
    await tab(page, '주간 성장').click()
    await row(page, '주간 보스').getByRole('button', { name: '완료' }).click()
    await expect(page.getByRole('alert')).toContainText('다른 기기에서 바뀐 보드를 불러왔습니다.')
    await expect(page.getByRole('heading', { name: '다른 기기의 목표' })).toBeVisible()
    expect(store.row.revision).toBe('other')
  })
})

test.describe('렌즈 · 새 프로젝트', () => {
  test.beforeEach(async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '프로젝트', exact: true }).click()
    await page.getByRole('link', { name: '새 프로젝트' }).click()
    await page.getByLabel('목표', { exact: true }).fill('토지 완독')
    await page.getByLabel('대상', { exact: true }).fill('박경리 토지')
  })

  for (const width of [400, 1440]) test('의뢰서부터 시즌 실행까지 ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 })
    await context.grantPermissions(['clipboard-write', 'clipboard-read'])
    await page.getByLabel('시즌 사진').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: await pngBuffer(page) })
    await page.getByText('의뢰서 발급').click()
    await page.getByText('원문 보기').click()
    await expect(page.locator('pre')).toContainText('- 목표: 토지 완독')
    await page.getByText('원문 보기').click()
    await page.getByText('의뢰서 복사').click()
    const reply = page.getByRole('textbox', { name: '회신서', exact: true })
    await expect(reply).toBeFocused()
    await reply.fill('잘못된 답변')
    await expect(page.getByText(/업적을 하나도/)).toBeVisible()
    const submit = page.getByRole('button', { name: '제출', exact: true })
    await expect(submit).toBeDisabled()
    await reply.fill(fixture('answer-other.md'))
    await expect(page.getByText(/티어는 앱이 계산/)).toBeVisible()
    const raw = fixture('answer-v3.md').replace('브론즈 | 3000 | 관문: 없음', '브론즈 | 3000 | 관문: 없음 | 상태: 첫 사냥터 진입 | 필수: 화포장 오문 사냥터 진입; 다문천왕 230레벨 달성')
    await reply.fill(raw.replace('필수: 화포장', '필수: 오타'))
    await expect(submit).toBeDisabled()
    await reply.fill(raw)
    await expect(page.getByText('업적 24 · 숙제 13 · 티어 10 · 근거 16')).toBeVisible()
    await submit.click()
    await expect(page.locator('ol li')).toHaveCount(10)
    await expect(page.locator('ol li').first()).toContainText('첫 사냥터 진입')
    await expect(page.locator('ol li').first()).toContainText('필수: 다문천왕 230레벨 달성')
    await expect(page.locator('ol li').nth(7)).toContainText('관문: 다문천왕 260레벨 확장 완료')
    const p = projectFromAnswer(readAnswer(raw), { subject: '', goal: '', weeklyHours: 3, now: new Date(), prompt: '', raw })
    for (const hours of [3, 6, 10]) {
      await page.getByText('주 ' + hours + '시간').click()
      await expect(page.getByText('이번 시즌 예상: ' + (tiersOf(p)[forecastTier(p, hours)]?.name ?? '입문'))).toBeVisible()
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole('button', { name: '실행', exact: true }).click()
    await expect(page.getByLabel('내 티어 입문')).toBeVisible()
    await expect(page.getByRole('heading', { name: '토지 완독' }).locator('..').locator('..')).toHaveCSS('background-image', /blob:/)
  })

  test('빈 보드로 시작', async ({ page }) => {
    await page.getByText('빈 보드로 시작').click()
    await expect(page.getByLabel('내 티어 입문')).toBeVisible()
    await expect(page.locator('[data-mission]')).toHaveCount(0)
  })
})

test.describe('렌즈 · 고치기', () => {
  test('점수, 관문과 문턱을 검증하고 저장한다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '고치기' }).click()
    await page.getByLabel('다문천왕부 확보 고치기').click()
    await page.getByLabel('점수', { exact: true }).fill('5000')
    const save = page.getByRole('dialog').getByText('저장')
    await save.click()
    await page.getByText('티어 고치기').click()
    await page.getByLabel('실버 문턱').fill('100')
    await expect(save).toBeDisabled()
    await expect(page.getByText(/문턱은 아래/)).toBeVisible()
    await page.getByLabel('실버 문턱').fill('8000')
    await page.getByRole('combobox', { name: '마스터 관문', exact: true }).selectOption('')
    await save.click()
    await page.getByText('보드로').click()
    await tab(page, '수집·제작').click()
    await expect(row(page, '다문천왕부 확보')).toContainText('+5,000')
    await expect(page.getByRole('button', { name: /^마스터 / })).not.toContainText('관문')
  })

  test('선행 순환 차단, 리셋 요일 저장, 숙제 삭제 뒤 짬 유지', async ({ page }) => {
    await openLens(page)
    await tab(page, '주간 성장').click()
    await row(page, '민쿤의 진시황의 전설 주간 퀘스트').getByText('완료').click()
    await page.getByRole('link', { name: '고치기' }).click()
    await page.getByLabel('다문천왕 230레벨 달성 고치기').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('다문천왕 250레벨 달성', { exact: true }).check()
    await expect(dialog.getByText('저장')).toBeDisabled()
    await dialog.getByText('취소').click()
    await page.getByText('프로젝트 설정').click()
    await dialog.getByLabel('리셋 요일').selectOption('1')
    await dialog.getByText('저장').click()
    await page.getByText('프로젝트 설정').click()
    await expect(dialog.getByLabel('리셋 요일')).toHaveValue('1')
    await dialog.getByText('취소').click()
    page.once('dialog', d => d.accept())
    await page.getByLabel('민쿤의 진시황의 전설 주간 퀘스트 지우기').click()
    await page.getByText('보드로').click()
    await expect(page.getByLabel('누적 숙제 22회')).toBeVisible()
  })
})

test.describe('렌즈 · 프로젝트 보완', () => {
  const first = 'N1 | 준비물 확보 | CREATE | 300 | 20 | M1 | M6 | 도전 준비 완료'
  const second = 'C1 | 주간 재료 수집 | 15 | N1'
  test('출처와 표가 섞인 미션 10개와 비연속 숙제 번호를 함께 추가한다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '프로젝트 보완' }).click()
    await page.getByText('보완 의뢰서 만들기').click()
    const reply = page.getByRole('textbox', { name: '보완 회신서' })
    const submit = page.getByText('선택한 항목 추가')
    const rows = Array.from({ length: 10 }, (_, i) =>
      `N${i + 1} | 비교 ${i + 1}\\~12 | PLAY | 500 | 15 | ${i ? 'N' + i : 'M1'} | - | 차이 관찰.\\&#x20;\\`)
    const raw = [...rows, '[image](https://example.com/icon)', '출처 이름', '\\',
      '\\| C1 | 재료 기록 | 10 | M25 |\\', '| -- | ---- | -- | --- |', '| C3 | 시세 기록 | 5 | M26 |'].join('\n')
    await reply.fill(raw)
    await expect(page.getByText('추가할 항목 · 12/12')).toBeVisible()
    await expect(submit).toBeEnabled()
    await reply.fill(raw.replace('M25', 'M32'))
    await expect(page.getByRole('alert')).toContainText('M32')
    await expect(submit).toBeDisabled()
    await reply.fill(raw + '\nN11 | 누락')
    await expect(page.getByRole('alert')).toContainText('8칸')
    await reply.fill(raw)
    await submit.click()
    await expect(page.getByText('비교 10~12', { exact: true })).toBeVisible()
    await expect(page.getByText('재료 기록', { exact: true })).toBeVisible()
    await expect(page.getByText('시세 기록', { exact: true })).toBeVisible()
  })

  test('보완 의뢰서에 진행 상태를 담고 선택한 미션만 기존 목표 앞에 넣는다', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width: 400, height: 860 })
    await openLens(page)
    await page.getByRole('link', { name: '프로젝트 보완' }).click()
    await page.getByLabel('집중 구간').selectOption({ label: '다문천왕 250레벨 달성 직전' })
    await page.getByLabel(/보완할 내용/).fill('재료가 빠졌어요')
    await page.getByText('보완 의뢰서 만들기').click()
    await page.getByText('보완 의뢰서 복사').click()
    await expect(page.getByText('복사 완료')).toBeVisible()
    const prompt = await page.evaluate(() => navigator.clipboard.readText())
    expect(prompt).toContain('집중 구간: M6')
    expect(prompt).toContain('재료가 빠졌어요')
    expect(prompt).toContain('M1 | 화포장 오문 사냥터 진입 | 1000점 | 완료')
    const reply = page.getByRole('textbox', { name: '보완 회신서' })
    const submit = page.getByText('선택한 항목 추가')
    await reply.fill(first.replace('M1', 'M6'))
    await expect(submit).toBeDisabled()
    await expect(page.getByRole('alert')).toContainText('선행 조건')
    await reply.fill(first.replace('M6', 'M1'))
    await expect(submit).toBeDisabled()
    await reply.fill(first.replace('준비물 확보', '다문천왕부 확보'))
    await expect(submit).toBeDisabled()
    await reply.fill([first, second].join('\n'))
    await page.getByRole('checkbox').first().uncheck()
    await expect(submit).toBeDisabled()
    await page.getByRole('checkbox').first().check()
    await page.getByRole('checkbox').last().uncheck()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
    await submit.click()
    await expect(page.getByText('준비물 확보', { exact: true })).toBeVisible()
    await expect(page.getByText('주간 재료 수집')).toHaveCount(0)
    await page.getByText('보드로').click()
    await expect(page.getByLabel('내 티어 실버')).toContainText('9,000점')
    await expect(page.getByLabel('누적 숙제 21회')).toBeVisible()
    await expect(row(page, '다문천왕 250레벨 달성')).toHaveAttribute('data-state', 'locked')
    await tab(page, '수집·제작').click()
    await mission(page, '준비물 확보').click()
    await tab(page, '레벨').click()
    await expect(row(page, '다문천왕 250레벨 달성')).toHaveAttribute('data-state', 'open')
  })
})

test.describe('렌즈 · 보완 저장', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })
  test('기존 사진과 완료 기록을 유지하고 새 미션과 숙제 연결을 저장한다', async ({ page }) => {
    const store = await cloudLens(page, { photo: uid + '/old.webp' })
    const project = () => (store.row.workspace as { projects: Project[] }).projects[0]
    const original = project()
    await page.goto('/lens/p/p1/supplement')
    await page.getByText('보완 의뢰서 만들기').click()
    await page.getByRole('textbox', { name: '보완 회신서' }).fill('N1 | 준비물 확보 | CREATE | 300 | 20 | M1 | - | 준비 완료\nC1 | 재료 수집 | 15 | N1')
    await page.getByText('선택한 항목 추가').click()
    await expect(page.getByText('보드로')).toBeVisible()
    expect(project().captures).toEqual(original.captures)
    expect(project().clears).toEqual(original.clears)
    expect(project().achievements[1].after).toEqual(['boss'])
    expect(project().chores[2].feeds).toBe(project().achievements[1].id)
    expect(tiersOf(project())).toEqual(tiersOf(original))
  })
})

test.describe('렌즈 · 성장 기록과 전시실', () => {
  test('회신에서 제안한 지표는 현재값을 임의로 채우지 않는다', () => {
    expect(readAnswer('## 성장 지표\n- 연주 속도 | 60 BPM\n- 완주한 곡 | -').metrics).toEqual([
      { label: '연주 속도', start: '60 BPM', current: '' }, { label: '완주한 곡', start: '', current: '' },
    ])
  })

  test('모바일에서 성장 지표를 고치고 대표 업적, 소감, 개인 최고 기록을 남긴다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await openLens(page)
    await page.getByRole('link', { name: '성장 기록' }).click()
    await expect(page.getByRole('table')).toContainText('220레벨')
    await page.getByText('비교 항목 편집').click()
    await page.getByLabel('현재', { exact: true }).first().fill('231레벨')
    await page.getByRole('button', { name: '저장', exact: true }).click()
    await expect(page.getByRole('table')).toContainText('231레벨')
    await expect(page.getByText('새롭게 할 수 있게 된 것')).toBeVisible()
    await page.getByRole('link', { name: '대시보드' }).click()
    await mission(page, '다문천왕 230레벨 달성').click()
    await page.getByLabel('달성 소감').fill('처음으로 혼자 해냈다')
    await page.getByLabel('대표 업적으로 전시').check()
    await page.getByLabel('개인 최고 기록').check()
    await page.getByText('기록 저장').click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    await page.getByRole('link', { name: '전시실' }).click()
    const featured = page.getByRole('region', { name: '대표 업적' })
    await expect(featured).toContainText('처음으로 혼자 해냈다')
    await expect(featured).toContainText('앰프 연결해서 첫 소리')
    await page.getByLabel('업적 보기').selectOption('best')
    await expect(page.getByText('달성한 업적 · 1')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
    await page.getByRole('link', { name: '대시보드' }).click()
    page.once('dialog', d => d.accept())
    await row(page, '다문천왕 230레벨 달성').getByText('되돌리기').click()
    await page.getByRole('link', { name: '전시실' }).click()
    await expect(featured).not.toContainText('처음으로 혼자 해냈다')
  })

  test('기기 공유에는 미리 본 PNG 파일 하나만 전달한다', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
        const file = data.files![0]
        document.body.dataset.share = [Object.keys(data), data.files!.length, file.name, file.type, file.size].join('|')
      } })
    })
    await page.goto('/lens/gallery/guitar/amp')
    await page.getByText('기념 카드 만들기').click()
    await page.getByRole('button', { name: '공유하기' }).click()
    const size = await page.getByAltText('기념 카드 미리보기').evaluate(async (img: HTMLImageElement) => (await (await fetch(img.src)).blob()).size)
    await expect(page.locator('body')).toHaveAttribute('data-share', 'files|1|lens-card.png|image/png|' + size)
  })

  test('여러 사진을 관리하고 세 비율로 카드를 만들고 PNG로 저장한다', async ({ page }) => {
    await openLens(page)
    await tab(page, '수집·제작').click()
    await mission(page, '다문천왕부 확보').click()
    await expect(row(page, '다문천왕부 확보')).toHaveAttribute('data-state', 'cleared')
    await expect(toast(page)).toContainText('마나 수급 개선')
    await mission(page, '다문천왕부 확보').click()
    await expect(page.getByText(/달성 당시 실버/)).toBeVisible()
    const file = { name: 'image.png', mimeType: 'image/png', buffer: await pngBuffer(page) }
    const upload = page.getByLabel('사진 추가')
    await upload.setInputFiles(file)
    await expect(page.getByRole('button', { name: '대표 사진', exact: true })).toBeVisible()
    await upload.setInputFiles(file)
    await page.getByText('대표 사진으로').click()
    await expect(page.getByRole('button', { name: '대표 사진', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByText('기념 카드 만들기').click()
    await expect(page.getByLabel('선택한 사진 포함')).not.toBeChecked()
    await expect(page.getByLabel('달성 날짜')).not.toBeChecked()
    await page.getByLabel('닉네임').fill('나의 기록')
    await page.getByLabel('선택한 사진 포함').check()
    for (const [format, width, height] of [['정사각형', 1080, 1080], ['스토리', 1080, 1920], ['가로형', 1200, 630]] as const) {
      await page.getByLabel('비율').selectOption(format)
      const preview = page.getByAltText('기념 카드 미리보기')
      await expect(preview).toBeVisible()
      await expect.poll(() => preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([width, height])
    }
    const download = page.waitForEvent('download')
    await page.getByText('PNG 저장').click()
    expect((await download).suggestedFilename()).toBe('lens-card.png')
    page.once('dialog', d => d.accept())
    await page.getByText('사진 삭제').click()
    await expect(page.getByText('사진 2')).toHaveCount(0)
  })
})

test.describe('렌즈 · 전시실 저장', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })
  test('기존 완료 기록을 전시하고 새로고침해도 유지한다', async ({ page }) => {
    await cloudLens(page, { photo: uid + '/old.webp' })
    await page.goto('/lens/gallery/p1/boss')
    await page.getByLabel('달성 소감').fill('첫 도전 성공')
    await page.getByLabel('대표 업적으로 전시').check()
    await page.getByText('기록 저장').click()
    await expect(page.getByText('저장했습니다.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('달성 소감')).toHaveValue('첫 도전 성공')
    await expect(page.getByLabel('대표 업적으로 전시')).toBeChecked()
    await expect(page.getByText(/달성 당시/)).toHaveCount(0)
  })
})

test.describe('렌즈 · 프로필과 게임 목록', () => {
  test('모바일에서 사진과 닉네임이 프로젝트 간 유지되고 최근 성취가 갱신된다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await openLens(page)
    const summary = page.getByRole('region', { name: '내 성취' })
    await expect(summary).toContainText('전체 업적 7개')
    await expect(summary).toContainText('각성석 5개 확보')
    const games = page.getByRole('tablist', { name: '프로젝트' })
    await expect(games.getByRole('tab')).toHaveCount(2)
    await expect(games.getByRole('tab', { selected: true })).toContainText('실버 · 5/26 완료')
    const edit = page.getByRole('button', { name: '프로필 편집' })
    const dialog = page.getByRole('dialog')
    await edit.click()
    await dialog.getByLabel('닉네임').fill('나의 렌즈')
    await dialog.getByLabel('프로필 사진 올리기').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await pngBuffer(page) })
    await expect(dialog.getByAltText('내 프로필 사진')).toBeVisible()
    await dialog.getByText('저장', { exact: true }).click()
    await expect(edit.getByRole('img')).toBeVisible()
    await games.getByRole('tab', { name: /일렉기타/ }).click()
    await expect(edit).toContainText('나의 렌즈')
    await expect(edit.getByRole('img')).toHaveAttribute('src', /^blob:/)
    await expect(summary).toContainText('첫 커버 30초 녹음')
    await games.getByRole('tab', { name: /거상/ }).click()
    await tab(page, '수집·제작').click()
    await mission(page, '다문천왕부 확보').click()
    await expect(summary).toContainText('전체 업적 8개')
    await expect(summary).toContainText('다문천왕부 확보')
    await edit.click()
    await dialog.getByText('사진 지우기').click()
    await dialog.getByText('취소').click()
    await expect(edit.getByRole('img')).toBeVisible()
    await edit.click()
    await dialog.getByText('사진 지우기').click()
    await dialog.getByText('저장', { exact: true }).click()
    await expect(edit.getByAltText('내 프로필 사진')).toHaveCount(0)
    await expect(edit.getByRole('img', { name: '기본 사용자 아이콘' })).toBeVisible()
    await summary.getByRole('link', { name: /최근 달성/ }).click()
    await expect(page.getByRole('heading', { name: '다문천왕부 확보' })).toBeVisible()
  })
})

test.describe('렌즈 · 프로필 저장', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })
  test('프로필 사진은 서명 대상이며 마지막 프로젝트를 지워도 보존한다', async ({ page }) => {
    const store = await cloudLens(page)
    const profile = { name: '모험가', photo: uid + '/profile.webp' }
    store.row.workspace = { ...(store.row.workspace as object), profile }
    await page.goto('/lens/library')
    await expect.poll(() => store.signs).toEqual([[profile.photo]])
    await page.getByRole('button', { name: '하드 보스 격파 프로젝트 삭제' }).click()
    await page.getByRole('button', { name: '삭제', exact: true }).click()
    await expect(page.getByText(/아직 프로젝트가 없습니다/)).toBeVisible()
    expect(store.row.workspace).toMatchObject({ profile, projects: [] })
    expect(store.deleted).toEqual([])
    await page.reload()
    await expect(page.getByRole('button', { name: '프로필 편집' })).toContainText('모험가')
  })
})

test('렌즈 · 모바일에서 다른 사람의 프로젝트를 검색하고 도전 과정을 펼친다', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 })
  await openLens(page)
  await page.getByRole('link', { name: '둘러보기' }).click()
  await expect(page.getByText(/체험용 예시/)).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(3)
  await page.getByRole('searchbox').fill('일렉기타')
  await page.getByRole('button', { name: '검색' }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByText('도전 과정 보기').click()
  await expect(page.getByText('첫 리프 녹음')).toBeVisible()
  await expect(page.getByText('브리지와 후렴 이어서 연주하기')).toBeVisible()
  await page.getByRole('button', { name: '초기화' }).click()
  await expect(page.getByRole('article')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
  await page.getByText('내 공개 설정').click()
  await expect(page.getByText('공개 미리보기')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
})

test.describe('렌즈 · 회원 프로젝트 둘러보기', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })
  test('다른 회원의 공개 정보만 읽고 내 프로젝트는 선택한 내용만 공개, 갱신, 철회한다', async ({ page }) => {
    const store = await cloudLens(page, { photo: uid + '/secret.webp' })
    const own = () => (store.row.workspace as { projects: Project[] }).projects[0]
    own().analysis = { raw: '개인 회신서', prompt: '개인 의뢰서', at: new Date().toISOString() }
    await page.route('**/rpc/lens_explore', async route => {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers })
      await route.fulfill({ headers, json: [{ alias_name: '다른 회원', subject: '달리기', goal: '5km 완주', tier: '골드', total: 10, completed: 4, intro: '매일 한 걸음', highlights: ['첫 2km'], upcoming: ['첫 3km'], published: '2026-12-25' }] })
    })
    await page.goto('/lens/explore')
    await expect(page.getByText('5km 완주')).toBeVisible()
    await expect(page.getByText(/체험용 예시/)).toHaveCount(0)
    await page.getByText('내 공개 설정').click()
    await expect(page.getByText('비공개 · 공개할 내용 선택')).toBeVisible()
    await page.getByLabel('프로젝트 소개').fill('도전 중입니다.')
    await page.getByText(/공개할 미션 선택/).click()
    await page.getByRole('checkbox', { name: /첫 보스/ }).check()
    await expect(page.getByRole('article')).toContainText('첫 보스')
    expect(own().showcase).toBeUndefined()
    await page.getByRole('button', { name: '렌즈 회원에게 공개' }).click()
    await expect(page.getByText('렌즈 회원에게 공개했습니다.')).toBeVisible()
    expect(own().showcase).toMatchObject({ visible: true, alias_name: '익명', highlights: ['첫 보스'], upcoming: [], intro: '도전 중입니다.' })
    expect(JSON.stringify(own().showcase)).not.toMatch(/secret|개인 회신서|개인 의뢰서|주간 퀘스트/)
    await page.reload()
    await page.getByText('내 공개 설정').click()
    await page.getByLabel('공개 닉네임').fill('도전자')
    await page.getByRole('button', { name: '공개 내용 갱신' }).click()
    await expect.poll(() => own().showcase?.alias_name).toBe('도전자')
    await page.getByRole('button', { name: '공개 중단' }).click()
    await expect(page.getByText('공개를 중단했습니다.')).toBeVisible()
    expect(own().showcase).toBeUndefined()
    expect(own().captures[0].path).toBe(uid + '/secret.webp')
  })
})
