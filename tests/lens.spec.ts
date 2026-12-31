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
    expect(systemLine({ kind: 'tier', from: '실버', to: '골드', reward: '골드 훈장, 칭호' })).toBe('[SYSTEM] 실버 → 골드. 보상: 골드 훈장, 칭호')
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
  await expect(page.getByLabel('레벨 7')).toBeVisible()
}
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) })
const toast = (page: Page) => page.getByRole('status')

test.describe('렌즈 · 보드 화면', () => {
  test('숙제를 누르면 짬 한 칸과 연결된 업적의 준비 칸이 찬다', async ({ page }) => {
    await openLens(page)
    await expect(page.getByLabel('짬 Lv.4')).toBeVisible()
    await expect(page.getByText('짬 7/10칸')).toBeVisible()
    await card(page, '노멀 윌').click()
    await expect(page.getByText('짬 8/10칸')).toBeVisible()
    await expect(card(page, '하드 루시드 첫 격파')).toContainText('준비 3/4')
    // Pressing it again asks to take it back; saying no keeps one press.
    page.once('dialog', dialog => dialog.dismiss())
    await card(page, '노멀 윌').click()
    await expect(page.getByText('짬 8/10칸')).toBeVisible()
    page.on('dialog', dialog => dialog.dismiss())
    await card(page, '카오스 벨룸').dblclick()
    await expect(page.getByText('짬 9/10칸')).toBeVisible()
  })

  test('잠긴 업적은 깨지지 않고, 선행을 깨면 레벨이 오르며 열린다', async ({ page }) => {
    await openLens(page)
    await card(page, '하드 윌 첫 격파').click()
    await expect(toast(page)).toHaveText('[SYSTEM] 먼저 깨야 합니다: 하드 루시드 첫 격파')
    await expect(page.getByLabel('레벨 7')).toBeVisible()
    await card(page, '하드 루시드 첫 격파').click()
    await expect(card(page, '하드 루시드 첫 격파')).toContainText('CLEAR')
    await expect(page.getByLabel('레벨 8')).toBeVisible()
    await expect(toast(page)).toContainText('[SYSTEM] Lv.7 → Lv.8. 이제 할 수 있는 것:')
    await expect(card(page, '하드 윌 첫 격파')).not.toHaveAttribute('data-status', 'locked')
  })

  test('짬이 10칸 차면 짬 레벨이 오른다', async ({ page }) => {
    await openLens(page)
    for (const name of ['노멀 윌', '카오스 벨룸', '카오스 파풀']) await card(page, name).click()
    await expect(page.getByLabel('짬 Lv.5')).toBeVisible()
    await expect(toast(page)).toContainText('[SYSTEM] 짬 Lv.5 도달.')
  })

  test('모바일 첫 화면에서 숙제 카드를 누를 수 있고 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await openLens(page)
    const box = await page.locator('[data-kind="chore"]').first().boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(860)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
  })

  test('프로젝트를 바꾸면 그 프로젝트의 레벨과 딱지가 보인다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('tab', { name: /일렉기타/ }).click()
    await expect(page.getByLabel('레벨 3')).toBeVisible()
    for (const tag of ['FINISH', 'SKILL', 'FIRST', 'CREATE']) await expect(page.getByText(tag, { exact: true }).first()).toBeVisible()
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

test.describe('렌즈 · 포착', () => {
  test('깬 업적에 사진을 붙이면 카드가 그 사진이 되고, 되돌렸다 다시 깨도 사진이 남는다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('tab', { name: /일렉기타/ }).click()
    const cover = page.locator('[data-achievement="cover"]')
    await expect(cover).toHaveAttribute('data-captured', 'false')
    const moments = page.locator('section[aria-label="내 진행"]').getByText('포착한 순간').locator('..')
    await expect(moments).toContainText('1 / 깬 업적 2')
    await page.getByLabel('사진 올리기: 첫 커버 30초 녹음').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: await pngBuffer(page) })
    await expect(cover).toHaveAttribute('data-captured', 'true')
    await expect(cover).toContainText('CLEAR')
    await expect(moments).toContainText('2 / 깬 업적 2')

    page.once('dialog', dialog => dialog.accept())
    await cover.getByRole('button', { name: '되돌리기' }).click()
    await expect(cover).toHaveAttribute('data-captured', 'false')
    await card(page, '첫 커버 30초 녹음').click()
    await expect(cover).toHaveAttribute('data-captured', 'true')
  })
})

test.describe('렌즈 · 만들기', () => {
  test('라이브러리에서 새 프로젝트를 만들고 카드를 더하면 그 보드가 열린다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '프로젝트' }).click()
    await expect(page.getByRole('link', { name: /검은마법사 솔로 격파/ })).toContainText('Lv.7 · 초점 Lv.10')
    await expect(page.getByRole('link', { name: /좋아하는 곡 한 곡 완주/ })).toContainText('Lv.3 · 초점 Lv.6')
    await page.getByRole('link', { name: '새 프로젝트' }).click()

    await page.getByLabel('대상').fill('독서')
    await page.getByLabel('목표').fill('토지 완독')
    await page.getByLabel('한 주에 쓸 시간').fill('3')
    await page.getByText('더 정하기').click()
    await page.getByLabel('리셋 요일').selectOption('0')
    await page.getByLabel('시작 레벨').fill('1')
    await page.getByLabel('레벨 상한').fill('5')
    await page.getByLabel('초점 레벨').fill('3')
    await page.getByRole('button', { name: '만들기' }).click()

    await page.getByRole('button', { name: '업적 더하기' }).click()
    let sheet = page.getByRole('dialog')
    await sheet.getByLabel('제목').fill('1부 완독')
    await sheet.getByLabel('유형').selectOption('FINISH')
    await sheet.getByLabel('보상 레벨').fill('2')
    await sheet.getByRole('button', { name: '저장' }).click()
    await page.getByRole('button', { name: '숙제 더하기' }).click()
    sheet = page.getByRole('dialog')
    await sheet.getByLabel('제목').fill('100쪽 읽기')
    await sheet.getByLabel('채우는 업적').selectOption({ label: '1부 완독' })
    await sheet.getByRole('button', { name: '저장' }).click()

    await expect(page.getByText('[SYSTEM] 보상 합이 상한과 다릅니다. 상한을 3으로 맞출까요?')).toBeVisible()
    await page.getByRole('button', { name: '맞추기' }).click()
    await expect(page.getByText('[SYSTEM] 보상 합이')).toHaveCount(0)
    await expect(page.getByText('Lv.1 → 상한 Lv.3')).toBeVisible()

    // The preview keeps the board in memory: reopen the app the way a person does, not by reloading.
    await openApp(page, '렌즈')
    await expect(page).toHaveURL(/\/lens\/p\/[^/]+$/)
    await expect(page.getByRole('heading', { name: '토지 완독' })).toBeVisible()
    await expect(card(page, '1부 완독')).toBeVisible()
    await expect(card(page, '100쪽 읽기')).toBeVisible()
  })

  test('선행이 돌면 저장할 수 없다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '고치기' }).click()
    for (const title of ['A', 'B']) {
      await page.getByRole('button', { name: '업적 더하기' }).click()
      await page.getByRole('dialog').getByLabel('제목').fill(title)
      await page.getByRole('dialog').getByRole('button', { name: '저장' }).click()
    }
    await page.getByRole('button', { name: 'A 고치기' }).click()
    await page.getByRole('dialog').getByRole('checkbox', { name: 'B' }).check()
    await page.getByRole('dialog').getByRole('button', { name: '저장' }).click()
    await page.getByRole('button', { name: 'B 고치기' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('checkbox', { name: 'A', exact: true }).check()
    await expect(sheet.getByRole('button', { name: '저장' })).toBeDisabled()
    await expect(sheet.getByText('선행 순서가 돌고 있습니다: A → B → A')).toBeVisible()
  })

  test('숙제 카드를 지워도 쌓인 짬은 그대로다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '고치기' }).click()
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: '카오스 벨룸 지우기' }).click()
    await expect(page.getByRole('button', { name: '카오스 벨룸 고치기' })).toHaveCount(0)
    await page.getByRole('link', { name: '보드로' }).click()
    await expect(page.getByText('짬 7/10칸')).toBeVisible()
    await expect(card(page, '카오스 벨룸')).toHaveCount(0)
  })
})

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
  const store = { row: { revision: 'r0', workspace: { version: 1, activeProject: 'p1', projects: [project] } } as { revision: string; workspace: unknown } }
  const user = { id: uid, email: 'tester@example.invalid', aud: 'authenticated', role: 'authenticated', created_at: '2026-11-17T00:00:00Z', app_metadata: { provider: 'google' }, user_metadata: {} }
  const token = `${btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${btoa(JSON.stringify({ sub: uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }))}.test-signature`
  await page.addInitScript(value => localStorage.setItem('migdot-127-0-0-1-54329-auth', JSON.stringify(value)), { access_token: token, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user })
  await page.route('http://127.0.0.1:54329/**', async route => {
    const req = route.request(), url = new URL(req.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS', 'content-type': 'application/json' }
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) })
    if (req.method() === 'OPTIONS') return json({})
    if (url.pathname.endsWith('/user')) return json(user)
    if (url.pathname.endsWith('/get_app_access')) return json({ user_id: uid, approved: true, role: 'owner', module_ids: ['lens'] })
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
  return Object.assign(store, { signs })
}
const pressesOf = (store: { row: { workspace: unknown } }) => (store.row.workspace as { projects: Project[] }).projects[0].presses.map(p => p.chore)

test.describe('렌즈 · 클라우드', () => {
  test.use({ baseURL: 'http://127.0.0.1:5176' })

  test('저장이 끝나기 전에 다른 숙제를 눌러도 둘 다 저장된다', async ({ page }) => {
    const store = await cloudLens(page, { delay: 500 })
    await page.goto('/lens')
    await expect(page.getByText('짬 0/10칸')).toBeVisible()
    await card(page, '주간 보스').click()
    await card(page, '주간 퀘스트').click()
    await expect(page.getByText('짬 2/10칸')).toBeVisible()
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
    await card(page, '주간 보스').click()
    await expect(page.getByRole('alert')).toContainText('다른 기기에서 바뀐 보드를 불러왔습니다.')
    await expect(page.getByRole('heading', { name: '다른 기기의 목표' })).toBeVisible()
    expect(store.row.revision).toBe('other')
  })
})

test.describe('렌즈 · 검토 뒤 고침', () => {
  test('프로젝트 설정에서 다음 초점과 리셋 요일을 고른다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '고치기' }).click()
    await page.getByRole('button', { name: '프로젝트 설정' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('초점 레벨').fill('12')
    await sheet.getByLabel('리셋 요일').selectOption('1')
    await sheet.getByRole('button', { name: '저장' }).click()
    await page.getByRole('link', { name: '보드로' }).click()
    await expect(page.getByText('Lv.7 · 초점 Lv.12')).toBeVisible()
  })

  test('카드가 없는 새 프로젝트는 상한을 맞추라고 하지 않는다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('link', { name: '프로젝트' }).click()
    await page.getByRole('link', { name: '새 프로젝트' }).click()
    await page.getByLabel('대상').fill('독서')
    await page.getByLabel('목표').fill('토지 완독')
    await page.getByLabel('한 주에 쓸 시간').fill('3')
    await page.getByRole('button', { name: '만들기' }).click()
    await expect(page.getByRole('heading', { name: '토지 완독 고치기' })).toBeVisible()
    await expect(page.getByText('[SYSTEM] 보상 합이')).toHaveCount(0)
  })

  test('사진 올리기는 키보드로 닿는다', async ({ page }) => {
    await openLens(page)
    await page.getByRole('tab', { name: /일렉기타/ }).click()
    const input = page.getByLabel('사진 올리기: 첫 커버 30초 녹음')
    await input.focus()
    await expect(input).toBeFocused()
  })
})
