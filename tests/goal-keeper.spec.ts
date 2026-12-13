import { expect, test } from '@playwright/test'
import { addDays, daysBetween, emptyWorkspace, isWorkspace, seoulToday, weekdayOf, weekStart, type Goal, type Measure, type Project, type Review, type Workspace } from '../src/modules/goal-keeper/model'
import { activate, closeGoal, checkedOn, completeReview, goalProgress, MAX_KEY_RESULTS, nextCoverColor, planOf, setPlan, stages, measureHints, measureProgress, nextReview, projectedProgress, recentDays, redirectGoal, reviseMeasure, suggestReviewDay, todayReviews, toggleCheck } from '../src/modules/goal-keeper/rules'
import { reviewFacts } from '../src/modules/goal-keeper/facts'
import { weeklyOverview } from '../src/modules/goal-keeper/overview'
import { grassLevel, recordCalendar, recordsOn } from '../src/modules/goal-keeper/calendar'
import { addRetro, bridgeText, lowestQuestions, mirrorOf, retroDue, retroQuestionIds, retroSections, retrosOf, retroSuggestion, scoreBand, sectionScore, type RetroInput } from '../src/modules/goal-keeper/retro'

/* 2026-12-07 is a Monday. */
const MON = '2026-12-07'

function goal(id: string, patch: Partial<Goal> = {}): Goal {
  return { id, areaId: null, title: `목표 ${id}`, why: '', start: '2026-11-01', end: null, state: 'active', reviewDay: 1, activatedAt: '2026-11-01', overLimitReason: null, directions: [], closed: null, ...patch }
}
function numberMeasure(id: string, goalId: string, start = 0, target = 100, at = '2026-11-01'): Measure {
  return { id, goalId, kind: 'number', versions: [{ at, reason: null, title: `성과 ${id}`, due: null, start, target, unit: '건' }] }
}
function review(id: string, goalId: string, at: string, patch: Partial<Review> = {}): Review {
  return { id, goalId, at, facts: [], moved: '', stillValid: '', likelihood: 'medium', decision: 'keep', reason: '', ...patch }
}
function project(id: string, goalId: string, checks: string[] = [], patch: Partial<Project> = {}): Project {
  return { id, goalId, areaId: null, title: `프로젝트 ${id}`, state: 'active', due: null, checks, ...patch }
}
function ws(patch: Partial<Workspace>): Workspace {
  return { ...emptyWorkspace(), ...patch }
}

test.describe('골키퍼 날짜', () => {
  test('요일과 주 시작을 계산한다', () => {
    expect(weekdayOf(MON)).toBe(1)
    expect(weekdayOf('2026-12-13')).toBe(7)
    expect(weekStart('2026-12-13')).toBe(MON)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(daysBetween('2026-12-01', '2026-12-15')).toBe(14)
  })

  test('서울 자정을 기준으로 오늘을 정한다', () => {
    expect(seoulToday(Date.parse('2026-12-06T14:59:00Z'))).toBe('2026-12-06')
    expect(seoulToday(Date.parse('2026-12-06T15:00:00Z'))).toBe('2026-12-07')
  })

  test('워크스페이스 모양을 검사한다', () => {
    expect(isWorkspace(emptyWorkspace())).toBe(true)
    expect(isWorkspace({ version: 1, goals: [] })).toBe(false)
  })
})

test.describe('골키퍼 목표 규칙', () => {
  test('진행 상한을 넘기면 이유가 있어야 올릴 수 있다', () => {
    const base = ws({ goals: [goal('a'), goal('b', { reviewDay: 2 }), goal('c', { reviewDay: 3 }), goal('d', { state: 'waiting', reviewDay: null, activatedAt: null })] })
    expect(() => activate(base, 'd', { reviewDay: 4, reason: ' ', today: MON })).toThrow()
    const next = activate(base, 'd', { reviewDay: 4, reason: '마감이 겹쳐서', today: MON })
    const d = next.goals.find(g => g.id === 'd')!
    expect(d).toMatchObject({ state: 'active', reviewDay: 4, activatedAt: MON, overLimitReason: '마감이 겹쳐서' })
  })

  test('상한 아래에서는 이유 없이 올린다', () => {
    const base = ws({ goals: [goal('a'), goal('d', { state: 'waiting', reviewDay: null, activatedAt: null })] })
    expect(activate(base, 'd', { reviewDay: 2, reason: '', today: MON }).goals[1]).toMatchObject({ state: 'active', overLimitReason: null })
  })

  test('비어 있는 가장 이른 평일을 점검 요일로 제안한다', () => {
    expect(suggestReviewDay(ws({}))).toBe(1)
    expect(suggestReviewDay(ws({ goals: [goal('a', { reviewDay: 1 }), goal('b', { reviewDay: 2 })] }))).toBe(3)
    expect(suggestReviewDay(ws({ goals: [goal('a', { reviewDay: 1 }), goal('b', { state: 'waiting', reviewDay: 2 })] }))).toBe(2)
  })

  test('숫자 성과 진척률은 늘리는 성과와 줄이는 성과 모두 계산한다', () => {
    const up = numberMeasure('m', 'a', 10, 30)
    expect(measureProgress(up, [])).toBeNull()
    expect(measureProgress(up, [{ id: 'p', measureId: 'm', at: MON, value: 15, evidence: '', note: '' }])).toBeCloseTo(0.25)
    const down = numberMeasure('n', 'a', 80, 70)
    expect(measureProgress(down, [{ id: 'p', measureId: 'n', at: MON, value: 75, evidence: '', note: '' }])).toBeCloseTo(0.5)
    expect(measureProgress(down, [{ id: 'p', measureId: 'n', at: MON, value: 60, evidence: '', note: '' }])).toBe(1)
  })

  test('목표 진척률은 기록이 없는 성과를 0으로 넣어 평균한다', () => {
    const measures = [numberMeasure('m', 'a', 0, 100), { id: 'd', goalId: 'a', kind: 'deliverable' as const, versions: [{ at: '2026-11-01', reason: null, title: '배포', due: null, doneWhen: '공개' }] }]
    const base = ws({ goals: [goal('a')], measures })
    expect(goalProgress(base, 'a')).toBeNull()
    const progress = [{ id: 'p', measureId: 'm', at: MON, value: 60, evidence: '', note: '' }]
    expect(goalProgress({ ...base, progress }, 'a')).toBeCloseTo(0.3)
    expect(goalProgress({ ...base, progress: [...progress, { id: 'q', measureId: 'd', at: MON, done: false, evidence: '', note: '' }] }, 'a')).toBeCloseTo(0.3)
    // a measure added later does not count before it existed
    const later = { ...measures[1], versions: [{ ...measures[1].versions[0], at: addDays(MON, 3) }] }
    expect(goalProgress({ ...base, measures: [measures[0], later], progress }, 'a', MON)).toBeCloseTo(0.6)
  })

  test('기준 고치기는 버전을 덧붙이고, 진척률은 새 기준으로 계산한다', () => {
    const progress = [{ id: 'p', measureId: 'm', at: MON, value: 50, evidence: '', note: '' }]
    const base = ws({ goals: [goal('a')], measures: [numberMeasure('m', 'a', 0, 100)], progress })
    expect(() => reviseMeasure(base, 'm', { target: 200 }, '', MON)).toThrow()
    const next = reviseMeasure(base, 'm', { target: 200 }, '범위가 커졌다', MON)
    const m = next.measures[0]
    expect(m.versions).toHaveLength(2)
    expect(m.versions[0].target).toBe(100)
    expect(m.versions[1]).toMatchObject({ target: 200, start: 0, reason: '범위가 커졌다', at: MON })
    expect(measureProgress(m, next.progress)).toBeCloseTo(0.25)
    expect(next.progress).toEqual(progress)
  })

  test('방향 바꾸기는 이전 목표 문구를 남긴다', () => {
    const next = redirectGoal(ws({ goals: [goal('a', { title: '앱 출시' })] }), 'a', '사내 도구로 전환', '외부 수요가 없음', MON)
    expect(next.goals[0].title).toBe('사내 도구로 전환')
    expect(next.goals[0].directions).toEqual([{ at: MON, previousTitle: '앱 출시', reason: '외부 수요가 없음' }])
  })

  test('목표를 끝내면 대기 목표를 올릴지 제안한다', () => {
    const base = ws({ goals: [goal('a'), goal('w', { state: 'waiting', reviewDay: null })] })
    const result = closeGoal(base, 'a', 'achieved', '출시 완료', MON)
    expect(result.workspace.goals[0]).toMatchObject({ state: 'achieved', reviewDay: null, closed: { at: MON, reason: '출시 완료' } })
    expect(result.suggestPromote).toBe(true)
    expect(closeGoal(ws({ goals: [goal('a')] }), 'a', 'stopped', '우선순위 변경', MON).suggestPromote).toBe(false)
  })

  test('성과를 적을 때 질문을 보여준다', () => {
    expect(measureHints({ kind: 'number', title: '월 매출', start: undefined, due: null })).toEqual([
      '지금 수치를 모르면 변화도 알 수 없어요. 시작값을 적을까요?',
      '언제까지 확인할까요?',
    ])
    expect(measureHints({ kind: 'deliverable', title: '블로그 글 쓰기', due: '2026-12-31' })).toEqual([
      '이건 할 일에 가까워요. 이 일을 하면 무엇이 달라지나요?',
    ])
    expect(measureHints({ kind: 'number', title: '가입자 수', start: 0, due: '2026-12-31' })).toEqual([])
  })
})

test.describe('골키퍼 오늘 점검', () => {
  const tue = addDays(MON, 1)
  const sat = addDays(MON, 5)

  test('점검 요일에 열면 대상이고, 점검하면 빠진다', () => {
    const base = ws({ goals: [goal('a', { reviewDay: 1 })] })
    expect(todayReviews(base, MON).map(g => g.id)).toEqual(['a'])
    expect(todayReviews({ ...base, reviews: [review('r', 'a', MON)] }, MON)).toEqual([])
  })

  test('건너뛴 점검은 다음 날 오늘 차례보다 앞에 온다', () => {
    const base = ws({ goals: [goal('b', { reviewDay: 2 }), goal('a', { reviewDay: 1 })], reviews: [review('old', 'a', addDays(MON, -7)), review('old2', 'b', addDays(MON, -6))] })
    expect(todayReviews(base, tue).map(g => g.id)).toEqual(['a', 'b'])
  })

  test('주말에는 금요일에 건너뛴 점검만 남는다', () => {
    const fri = goal('f', { reviewDay: 5 })
    const mon = goal('m', { reviewDay: 1 })
    const reviewed = [review('r1', 'm', MON), review('r2', 'f', addDays(MON, -3))]
    expect(todayReviews(ws({ goals: [fri, mon], reviews: reviewed }), sat).map(g => g.id)).toEqual(['f'])
    const done = ws({ goals: [fri, mon], reviews: [...reviewed, review('r3', 'f', addDays(MON, 4))] })
    expect(todayReviews(done, sat)).toEqual([])
    expect(nextReview(done, sat)).toEqual({ goalId: 'm', day: addDays(MON, 7) })
  })

  test('진행으로 올리기 전의 점검 요일은 세지 않는다', () => {
    const wed = addDays(MON, 2)
    expect(todayReviews(ws({ goals: [goal('a', { reviewDay: 1, activatedAt: wed })] }), wed)).toEqual([])
  })

  test('2주 넘게 점검하지 않은 목표가 가장 앞에 온다', () => {
    const base = ws({
      goals: [goal('today', { reviewDay: 2 }), goal('old', { reviewDay: 1 })],
      reviews: [review('r', 'today', addDays(MON, -6)), review('o', 'old', addDays(MON, -21))],
    })
    expect(todayReviews(base, tue).map(g => g.id)).toEqual(['old', 'today'])
  })
})

test.describe('골키퍼 점검 사실', () => {
  test('밀린 점검', () => {
    const base = ws({ goals: [goal('a')], reviews: [review('r', 'a', addDays(MON, -17))] })
    expect(reviewFacts(base, 'a', MON).map(f => f.text)).toContain('마지막 점검 후 17일이 지났어요.')
    expect(reviewFacts({ ...base, reviews: [review('r', 'a', addDays(MON, -13))] }, 'a', MON).map(f => f.id)).not.toContain('overdue')
  })

  test('지난 점검 이후 실행하지 않은 프로젝트', () => {
    const projects = [project('p1', 'a', [addDays(MON, -5)]), project('p2', 'a', [addDays(MON, -9)]), project('p3', 'a', [], { state: 'done' })]
    const base = ws({ goals: [goal('a')], reviews: [review('r', 'a', addDays(MON, -7))], projects })
    expect(reviewFacts(base, 'a', MON).map(f => f.text)).toContain('지난 점검 이후 프로젝트 2개 중 1개를 실행하지 않았어요.')
    const allActed = projects.map(p => ({ ...p, checks: [addDays(MON, -1)] }))
    expect(reviewFacts({ ...base, projects: allActed }, 'a', MON).map(f => f.id)).not.toContain('idle-projects')
  })

  test('프로젝트는 실행했는데 3주째 성과가 그대로면 Pivot을 묻는다', () => {
    const at = (n: number) => addDays(MON, -7 * n)
    const reviews = [review('r1', 'a', at(3)), review('r2', 'a', at(2)), review('r3', 'a', at(1))]
    const projects = [project('p', 'a', [addDays(at(3), 2), addDays(at(2), 2), addDays(at(1), 2)])]
    const flat = [{ id: 'p0', measureId: 'm', at: at(4), value: 10, evidence: '', note: '' }]
    const base = ws({ goals: [goal('a')], measures: [numberMeasure('m', 'a')], reviews, projects, progress: flat })
    expect(reviewFacts(base, 'a', MON).map(f => f.text)).toContain('프로젝트는 실행해 왔는데 3주째 Key Result가 그대로예요. Pivot이 필요한지 보세요.')
    const moved = [...flat, { id: 'p1', measureId: 'm', at: addDays(at(2), 2), value: 20, evidence: '', note: '' }]
    expect(reviewFacts({ ...base, progress: moved }, 'a', MON).map(f => f.id)).not.toContain('stalled')
    const idleWeek = [project('p', 'a', [addDays(at(3), 2), addDays(at(1), 2)])]
    expect(reviewFacts({ ...base, projects: idleWeek }, 'a', MON).map(f => f.id)).not.toContain('stalled')
  })

  test('기간 경과에 비해 성과가 늦음', () => {
    const g = goal('a', { start: '2026-11-01', end: '2026-12-31' })
    const progress = [{ id: 'p', measureId: 'm', at: MON, value: 10, evidence: '', note: '' }]
    const base = ws({ goals: [g], measures: [numberMeasure('m', 'a')], progress })
    expect(reviewFacts(base, 'a', MON).map(f => f.text)).toContain('기간은 60% 지났고 달성도는 10%예요. Revise가 필요한지 보세요.')
    expect(reviewFacts({ ...base, goals: [{ ...g, end: null }] }, 'a', MON).map(f => f.id)).not.toContain('behind')
    expect(reviewFacts({ ...base, progress: [{ ...progress[0], value: 50 }] }, 'a', MON).map(f => f.id)).not.toContain('behind')
  })
})

test.describe('골키퍼 전체 점검 표', () => {
  test('주마다 점검 여부, 결정, 달성도, 실행한 프로젝트 수를 정리한다', () => {
    const w1 = addDays(MON, -14)
    const w2 = addDays(MON, -7)
    const g = goal('a', { reviewDay: 1, activatedAt: w1 })
    const measures = [numberMeasure('m', 'a', 0, 100, '2026-11-01')]
    const progress = [{ id: 'p', measureId: 'm', at: w1, value: 40, evidence: '', note: '' }]
    const reviews = [review('r1', 'a', w1)]
    const projects = [project('p', 'a', [MON, addDays(w1, 1)]), project('q', 'a', [addDays(MON, 1)]), project('x', 'other', [MON])]
    // week 3 (this week): revise the target to 200 on Monday
    const revised = reviseMeasure(ws({ goals: [g], measures, progress, reviews, projects }), 'm', { target: 200 }, '더 크게', MON)
    const data = { ...revised, reviews: [...reviews, review('r3', 'a', MON, { decision: 'revise' as const, reason: '더 크게' })] }

    const overview = weeklyOverview(data, addDays(MON, 2), 4)
    expect(overview.weeks).toEqual([addDays(MON, -21), w1, w2, MON])
    const cells = overview.rows[0].cells
    expect(cells.map(c => c.state)).toEqual(['inactive', 'reviewed', 'missed', 'reviewed'])
    expect(cells[1].progress).toBeCloseTo(0.4)
    expect(cells[3].progress).toBeCloseTo(0.2)
    expect(cells[3].review?.decision).toBe('revise')
    expect(cells.map(c => c.acted)).toEqual([{ done: 0, total: 2 }, { done: 1, total: 2 }, { done: 0, total: 2 }, { done: 2, total: 2 }])
    expect(cells[1].change).toBeNull()
    expect(cells[2].change).toBeCloseTo(0)
    expect(cells[3].change).toBeCloseTo(-0.2)
    expect(overview).toMatchObject({ reviewed: 2, expected: 3 })
  })

  test('이번 주에 아직 오지 않은 점검 요일과 오늘 차례를 구분한다', () => {
    const data = ws({ goals: [goal('a', { reviewDay: 1 }), goal('b', { reviewDay: 3 })] })
    const overview = weeklyOverview(data, MON, 1)
    expect(overview.rows.map(r => r.cells[0].state)).toEqual(['due', 'upcoming'])
    // skipped earlier this week: still due today, not yet missed
    expect(weeklyOverview(data, addDays(MON, 3), 1).rows.map(r => r.cells[0].state)).toEqual(['due', 'due'])
  })

  test('대기 목표는 표시 기간에 점검 기록이 있을 때만 보인다', () => {
    const data = ws({ goals: [goal('a'), goal('w', { state: 'waiting', reviewDay: null, activatedAt: null })] })
    expect(weeklyOverview(data, MON, 2).rows.map(r => r.goal.id)).toEqual(['a'])
  })
})


test.describe('골키퍼 KR 단계', () => {
  const deliverable = (id: string, at = '2026-11-01'): Measure => ({ id, goalId: 'a', kind: 'deliverable', versions: [{ at, reason: null, title: `결과물 ${id}`, due: null, doneWhen: '공개' }] })
  const entry = (measureId: string, value: number | boolean, at = MON) => (typeof value === 'boolean' ? { id: `e-${measureId}-${at}`, measureId, at, done: value, evidence: '', note: '' } : { id: `e-${measureId}-${at}`, measureId, at, value, evidence: '', note: '' })
  const base = (progress: ReturnType<typeof entry>[] = []) => ws({ goals: [goal('a')], measures: [numberMeasure('m1', 'a', 0, 10), deliverable('m2'), numberMeasure('m3', 'a', 0, 4)], progress })

  test('Key Result는 세 개까지 둔다', () => {
    expect(MAX_KEY_RESULTS).toBe(3)
  })

  test('첫 단계만 진행 중이고 나머지는 잠겨 있다', () => {
    const result = stages(base([entry('m1', 5)]), 'a')
    expect(result.items.map(i => i.state)).toEqual(['current', 'locked', 'locked'])
    expect(result.current).toBe(0)
    expect(result.overall).toBeCloseTo(0.5 / 3)
  })

  test('단계를 달성하면 다음 단계가 열리고 진행 바가 그만큼 찬다', () => {
    const result = stages(base([entry('m1', 10), entry('m2', true), entry('m3', 1)]), 'a')
    expect(result.items.map(i => i.state)).toEqual(['done', 'done', 'current'])
    expect(result.overall).toBeCloseTo((2 + 0.25) / 3)
  })

  test('앞 단계를 달성하기 전에 남은 뒷 단계 값은 진행 바에 넣지 않는다', () => {
    const result = stages(base([entry('m1', 2), entry('m3', 4)]), 'a')
    expect(result.items.map(i => i.state)).toEqual(['current', 'locked', 'locked'])
    expect(result.overall).toBeCloseTo(0.2 / 3)
  })

  test('모든 단계를 달성하면 100%이고 진행 중인 단계가 없다', () => {
    const result = stages(base([entry('m1', 10), entry('m2', true), entry('m3', 4)]), 'a')
    expect(result).toMatchObject({ current: null, overall: 1 })
  })

  test('표지 색은 진행 중인 Objective가 쓰지 않는 색부터 고른다', () => {
    expect(nextCoverColor(ws({}))).toBe('blue')
    expect(nextCoverColor(ws({ goals: [goal('a', { color: 'blue' }), goal('b', { color: 'orange' }), goal('c', { color: 'green', state: 'achieved' })] }))).toBe('green')
  })
})

test.describe('골키퍼 오늘 할 일', () => {
  test('프로젝트마다 오늘 할 일 한 줄을 남기고, 날이 바뀌면 지난 줄로 읽는다', () => {
    const data = setPlan(ws({ projects: [project('p', 'a')] }), 'p', '  인터뷰 1명 섭외 ', MON)
    expect(planOf(data.projects[0], MON)).toEqual({ today: '인터뷰 1명 섭외', previous: null })
    expect(planOf(data.projects[0], addDays(MON, 1))).toEqual({ today: '', previous: { day: MON, text: '인터뷰 1명 섭외' } })
    expect(setPlan(data, 'p', '', MON).projects[0].plan).toBeUndefined()
  })
})

test.describe('골키퍼 프로젝트 실행 체크', () => {
  test('최근 7일은 오늘을 마지막으로 한 일주일이다', () => {
    expect(recentDays(MON)).toEqual([addDays(MON, -6), addDays(MON, -5), addDays(MON, -4), addDays(MON, -3), addDays(MON, -2), addDays(MON, -1), MON])
  })

  test('날짜 하나씩 체크하고 풀 수 있어, 지난주 일도 월요일에 제 날짜로 남긴다', () => {
    const base = ws({ projects: [project('p', 'a', [addDays(MON, -5)])] })
    const friday = addDays(MON, -3)
    const checked = toggleCheck(base, 'p', friday)
    expect(checked.projects[0].checks).toEqual([addDays(MON, -5), friday])
    expect(checkedOn(checked.projects[0], friday)).toBe(true)
    // un-checking one day leaves the others alone
    expect(toggleCheck(checked, 'p', addDays(MON, -5)).projects[0].checks).toEqual([friday])
  })

  test('체크 기록이 없던 예전 프로젝트도 다룬다', () => {
    const legacy = { ...project('p', 'a'), checks: undefined }
    expect(checkedOn(legacy, MON)).toBe(false)
    expect(toggleCheck(ws({ projects: [legacy] }), 'p', MON).projects[0].checks).toEqual([MON])
  })
})

test.describe('골키퍼 점검 저장', () => {
  const base = () => ws({
    goals: [goal('a')],
    measures: [numberMeasure('m', 'a'), { id: 'd', goalId: 'a', kind: 'deliverable', versions: [{ at: '2026-11-01', reason: null, title: '배포', due: null, doneWhen: '공개' }] }],
    projects: [project('p', 'a', [addDays(MON, -20)]), project('q', 'a', [MON])],
  })
  const wed = addDays(MON, 2)

  test('Key Result 값, 최근 7일 실행, 결정을 한 번에 남긴다', () => {
    const lastThu = addDays(MON, -4)
    const next = completeReview(base(), { goalId: 'a', values: { m: 40, d: true }, acted: { p: [lastThu, wed], q: [] }, decision: 'keep', reason: '', facts: ['사실'] }, wed)
    expect(next.reviews).toHaveLength(1)
    expect(next.reviews[0]).toMatchObject({ goalId: 'a', at: wed, decision: 'keep', facts: ['사실'] })
    expect(next.progress.map(p => [p.measureId, p.value ?? p.done, p.at])).toEqual([['m', 40, wed], ['d', true, wed]])
    // checks older than the 7-day window are kept; inside it the review's choice wins
    expect(next.projects.map(p => p.checks)).toEqual([[addDays(MON, -20), lastThu, wed], []])
  })

  test('새 값을 넣은 달성도를 미리 계산한다', () => {
    expect(projectedProgress(base(), 'a', { m: 100, d: true }, wed)).toBe(1)
    expect(projectedProgress(base(), 'a', { m: 50 }, wed)).toBeCloseTo(0.25)
  })

  test('Revise는 새 기준을, Pivot은 바뀐 Objective와 원하면 새 Key Result를, 중단과 달성은 종료를 남긴다', () => {
    const revised = completeReview(base(), { goalId: 'a', values: {}, acted: {}, decision: 'revise', reason: '현실적으로', revision: { measureId: 'm', changes: { target: 50 } }, facts: [] }, wed)
    expect(revised.measures[0].versions.at(-1)).toMatchObject({ at: wed, target: 50, reason: '현실적으로' })
    const pivoted = completeReview(base(), { goalId: 'a', values: {}, acted: {}, decision: 'redirect', reason: '방향 전환', newTitle: '새 Objective', revision: { measureId: 'm', changes: { title: '재방문 독자' } }, facts: [] }, wed)
    expect(pivoted.goals[0]).toMatchObject({ title: '새 Objective', directions: [{ previousTitle: '목표 a', reason: '방향 전환' }] })
    expect(pivoted.measures[0].versions.at(-1)).toMatchObject({ title: '재방문 독자', reason: '방향 전환' })
    const stopped = completeReview(base(), { goalId: 'a', values: {}, acted: {}, decision: 'stop', reason: '그만', facts: [] }, wed)
    expect(stopped.goals[0]).toMatchObject({ state: 'stopped', closed: { at: wed, reason: '그만' } })
    const achieved = completeReview(base(), { goalId: 'a', values: { m: 100, d: true }, acted: {}, decision: 'achieve', reason: '출시 완료', facts: [] }, wed)
    expect(achieved.goals[0]).toMatchObject({ state: 'achieved', closed: { at: wed, reason: '출시 완료' } })
    expect(achieved.reviews[0].decision).toBe('achieve')
  })

  test('유지가 아니면 이유가 있어야 하고, Pivot은 Objective가 바뀌어야 한다', () => {
    expect(() => completeReview(base(), { goalId: 'a', values: {}, acted: {}, decision: 'revise', reason: ' ', revision: { measureId: 'm', changes: { target: 50 } }, facts: [] }, wed)).toThrow()
    expect(() => completeReview(base(), { goalId: 'a', values: {}, acted: {}, decision: 'redirect', reason: '전환', newTitle: '목표 a', facts: [] }, wed)).toThrow('지금과 같아요')
  })

  test('달성도가 100%가 아니면 달성으로 끝낼 수 없다', () => {
    expect(() => completeReview(base(), { goalId: 'a', values: { m: 90 }, acted: {}, decision: 'achieve', reason: '거의', facts: [] }, wed)).toThrow()
  })
})

test.describe('골키퍼 기록 잔디', () => {
  const data = () => ws({
    goals: [goal('a', { start: addDays(MON, -10) }), goal('b', { start: addDays(MON, -40), state: 'stopped', closed: { at: addDays(MON, -2), reason: '우선순위 변경' } })],
    measures: [numberMeasure('m', 'a')],
    progress: [
      { id: 'p1', measureId: 'm', at: MON, value: 10, evidence: '', note: '' },
      { id: 'p2', measureId: 'm', at: MON, value: 12, evidence: '', note: '' },
    ],
    reviews: [review('r', 'a', MON), review('rb', 'b', addDays(MON, -2), { decision: 'stop', reason: '우선순위 변경' })],
    projects: [project('pa', 'a', [MON])],
  })

  test('기록 수를 다섯 단계로 나눈다', () => {
    expect([0, 1, 2, 3, 4, 9].map(grassLevel)).toEqual([0, 1, 2, 3, 4, 4])
  })

  test('날짜별로 점검, 진행 기록, 프로젝트 실행, Objective 설정과 종료를 센다', () => {
    const calendar = recordCalendar(data(), addDays(MON, 2), 2)
    expect(calendar.weeks).toEqual([addDays(MON, -7), MON])
    const days = calendar.weeks.map((_, w) => calendar.days[w])
    expect(days[1][0]).toMatchObject({ day: MON, count: 4, level: 4, future: false })
    expect(days[0][3]).toMatchObject({ day: addDays(MON, -4), count: 0, level: 0 })
    expect(days[0][5]).toMatchObject({ day: addDays(MON, -2), count: 2 })
    expect(days[0][0].count).toBe(0)
    expect(days[1][3]).toMatchObject({ future: true, count: 0 })
    expect(calendar.total).toBe(6)
  })

  test('목표를 골라 셀 수 있다', () => {
    const calendar = recordCalendar(data(), addDays(MON, 2), 2, ['b'])
    expect(calendar.total).toBe(2)
    expect(calendar.days[1][0].count).toBe(0)
  })

  test('그날 기록을 사람이 읽는 문장으로 보여준다', () => {
    expect(recordsOn(data(), MON).map(r => r.text)).toEqual(['점검 · 유지', 'Key Result · 성과 m 10건', 'Key Result · 성과 m 12건', '실행 · 프로젝트 pa'])
    expect(recordsOn(data(), addDays(MON, -2)).map(r => r.text)).toEqual(['점검 · 중단 · 우선순위 변경', 'Objective 종료 · 중단 · 우선순위 변경'])
  })
})

test.describe('골키퍼 회고 문진', () => {
  /** Every question answered with the same score, with per-section overrides. */
  const scores = (base: number, bySection: Record<string, number> = {}) => Object.fromEntries(retroSections.flatMap(sec => sec.questions.map(q => [q.id, bySection[sec.id] ?? base])))
  const input = (patch: Partial<RetroInput> = {}): RetroInput => ({ scores: scores(4), notes: {}, reflections: {}, insight: '몸이 먼저 지쳐 있었다', nextStep: '주 2회만 저녁 작업', stance: 'slow', ...patch })

  test('나의 상태 3영역과 목적 달성 4영역을 순서대로 묻는다', () => {
    expect(retroSections.map(s => [s.part, s.id])).toEqual([['self', 'body'], ['self', 'mind'], ['self', 'capacity'], ['goal', 'feasibility'], ['goal', 'impact'], ['goal', 'design'], ['goal', 'direction']])
    for (const sec of retroSections) {
      expect(sec.questions.length).toBeGreaterThanOrEqual(4)
      expect(sec.open.length).toBeGreaterThan(0)
    }
    expect(new Set(retroQuestionIds).size).toBe(retroQuestionIds.length)
  })

  test('영역 점수는 답한 문항의 평균이고, 답이 없으면 비어 있다', () => {
    const [a, b] = retroSections[0].questions
    expect(sectionScore({ [a.id]: 2, [b.id]: 5 }, 'body')).toBe(3.5)
    expect(sectionScore({}, 'body')).toBeNull()
    expect(scoreBand(2.4)).toBe('low')
    expect(scoreBand(3)).toBe('mid')
    expect(scoreBand(4)).toBe('high')
  })

  test('거울 문장은 점수대에 따라 달라지고 지난 회고와의 차이를 말한다', () => {
    const low = mirrorOf('body', scores(2), null)
    const high = mirrorOf('body', scores(5), null)
    expect(low).not.toBe(high)
    expect(mirrorOf('body', scores(4), scores(2))).toContain('지난 회고보다 2.0점 올랐어요')
    expect(mirrorOf('body', scores(2), scores(4))).toContain('지난 회고보다 2.0점 내려갔어요')
  })

  test('나의 상태를 마치면 가장 낮은 영역을 목적 점검의 눈으로 이어 준다', () => {
    expect(bridgeText(scores(4, { capacity: 2 }))).toContain('여유')
    expect(bridgeText(scores(4))).toContain('지금 상태라면')
  })

  test('제안: 몸이나 마음이 낮으면 속도 조절, 설계가 낮으면 Revise, 방향이 낮으면 Pivot 검토', () => {
    expect(retroSuggestion(scores(4, { body: 2 })).stance).toBe('slow')
    expect(retroSuggestion(scores(4, { impact: 2 })).stance).toBe('revise')
    expect(retroSuggestion(scores(4, { design: 2 })).stance).toBe('revise')
    expect(retroSuggestion(scores(4, { capacity: 2, feasibility: 2 })).stance).toBe('revise')
    expect(retroSuggestion(scores(4, { direction: 2 })).stance).toBe('pivot')
    expect(retroSuggestion(scores(4, { mind: 2, direction: 2 })).stance).toBe('slow')
    const fine = retroSuggestion(scores(4))
    expect(fine.stance).toBe('keep')
    expect(retroSuggestion(scores(4, { body: 2 })).reasons.join(' ')).toContain('몸 · 건강')
  })

  test('가장 낮게 답한 문항을 고른다', () => {
    const answers = scores(4)
    const [q1] = retroSections[3].questions
    const [, q2] = retroSections[5].questions
    answers[q1.id] = 1
    answers[q2.id] = 2
    expect(lowestQuestions(answers, 2).map(q => q.id)).toEqual([q1.id, q2.id])
  })

  test('회고는 모든 문항과 알게 된 것, 다음 한 걸음이 있어야 저장되고 번호가 붙는다', () => {
    const base = ws({ goals: [goal('a')] })
    const partial = { ...scores(4) }
    delete partial[retroQuestionIds[0]]
    expect(() => addRetro(base, 'a', input({ scores: partial }), MON)).toThrow('모든 문항')
    expect(() => addRetro(base, 'a', input({ nextStep: ' ' }), MON)).toThrow('다음 한 걸음')
    expect(() => addRetro(base, 'a', input({ scores: { ...scores(4), [retroQuestionIds[0]]: 7 } }), MON)).toThrow('모든 문항')
    const one = addRetro(base, 'a', input(), '2026-11-09')
    const two = addRetro(one, 'a', input({ insight: '두 번째' }), MON)
    expect(retrosOf(two, 'a').map(r => [r.at, r.insight])).toEqual([['2026-11-09', '몸이 먼저 지쳐 있었다'], [MON, '두 번째']])
    expect(retrosOf(two, 'b')).toEqual([])
    // older workspaces have no retros list
    expect(retrosOf(ws({}), 'a')).toEqual([])
  })

  test('회고 때: 시작 4주 후, 마지막 회고 4주 후, KR 단계를 달성했을 때', () => {
    const g = goal('a', { activatedAt: '2026-11-20' })
    expect(retroDue(ws({ goals: [g] }), g, MON)).toBeNull()
    expect(retroDue(ws({ goals: [g] }), g, '2026-12-18')).toBe('first')
    const withRetro = addRetro(ws({ goals: [g], measures: [numberMeasure('m1', 'a', 0, 10), numberMeasure('m2', 'a', 0, 10)] }), 'a', input(), '2026-12-01')
    expect(retroDue(withRetro, g, MON)).toBeNull()
    expect(retroDue(withRetro, g, '2026-12-29')).toBe('interval')
    const reached = { ...withRetro, progress: [{ id: 'e', measureId: 'm1', at: '2026-12-05', value: 10, evidence: '', note: '' }] }
    expect(retroDue(reached, g, MON)).toBe('stage')
    expect(retroDue(reached, { ...g, state: 'waiting' }, MON)).toBeNull()
  })
})

test.describe('골키퍼 화면', () => {
  /* Tuesday lunch: Monday's review was skipped, Tuesday's is due. */
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-08T12:30:00+09:00'))
  })

  test('오늘 점검, Objective 달성도와 Key Result 값, 프로젝트 실행 체크를 보여준다', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('navigation', { name: '내 앱' }).getByRole('link', { name: '골. 키퍼' }).click()
    await expect(page).toHaveURL('/goal-keeper')
    const today = page.getByRole('region', { name: '오늘 점검' })
    await expect(today.getByText('월요일 점검을 건너뛰었어요')).toBeVisible()
    await expect(today.getByText('사이드 프로젝트 정식 출시')).toBeVisible()
    await expect(page.getByRole('heading', { name: /진행 중인 Objective 3 \/ 3/ })).toBeVisible()
    // the folder due for review opens first; its tab sticks out above the cover
    const tabs = page.getByRole('tablist', { name: 'Objective 서류철' })
    await expect(tabs.getByRole('tab', { name: '사이드 프로젝트 정식 출시' })).toHaveAttribute('aria-selected', 'true')
    const launch = page.getByRole('tabpanel', { name: '사이드 프로젝트 정식 출시' })
    await expect(launch.getByRole('listitem').filter({ hasText: '베타 사용자' })).toContainText('22 / 30명')
    await expect(launch.getByRole('listitem').filter({ hasText: '유료 전환 사용자' })).toContainText('앞 단계 달성 후')
    await expect(launch.getByRole('img', { name: '단계 진행: 1단계 73%, 2단계 대기, 3단계 대기' })).toBeVisible()
    await expect(launch.getByText('달성도').first()).toBeVisible()
    await expect(launch.getByRole('textbox', { name: '출시 준비 오늘 할 일' })).toHaveValue('결제 실패 안내 문구 다듬기')
    await expect(launch.getByRole('textbox', { name: '베타 운영 오늘 할 일' })).toHaveAttribute('placeholder', '지난번: 베타 사용자 인터뷰 1명 섭외')
    // last Monday's work is still shown on Tuesday, on its own day
    await expect(launch.getByRole('group', { name: '출시 준비 최근 7일 실행' }).getByRole('button', { name: '12월 7일 월요일' })).toHaveAttribute('aria-pressed', 'true')

    const grass = page.getByRole('region', { name: '기록' })
    const total = grass.getByText(/최근 52주 · \d+개/)
    const before = Number((await total.textContent())!.match(/(\d+)개/)![1])
    // a forgotten Friday can still be checked on Tuesday
    await launch.getByRole('group', { name: '베타 운영 최근 7일 실행' }).getByRole('button', { name: '12월 4일 금요일' }).click()
    await expect(total).toHaveText(`최근 52주 · ${before + 1}개`)
  })

  test('잔디에서 날짜를 누르면 그날 기록이 펼쳐지고, 잔디 색을 바꿀 수 있다', async ({ page }) => {
    await page.goto('/goal-keeper')
    const grass = page.getByRole('region', { name: '기록' })
    const day = grass.getByRole('button', { name: /11월 30일 월요일 기록/ })
    await day.click()
    const list = grass.getByRole('list', { name: '11월 30일 기록' })
    await expect(list.getByText('점검 · 유지')).toBeVisible()
    await expect(list.getByText('사이드 프로젝트 정식 출시').first()).toBeVisible()
    const blue = await day.evaluate(el => getComputedStyle(el).backgroundColor)
    await grass.getByRole('radio', { name: '초록' }).check()
    await expect(day).not.toHaveCSS('background-color', blue)

    await page.getByRole('tab', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    await page.getByRole('tabpanel').getByRole('link', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    const own = page.getByRole('region', { name: '기록' })
    await expect(own.getByRole('button', { name: /기록 \d+개/ }).first()).toBeVisible()
    // the colour is set in one place only
    await expect(own.getByRole('radio', { name: '초록' })).toHaveCount(0)
  })

  test('상한을 넘겨 진행으로 올리려면 이유가 있어야 한다', async ({ page }) => {
    await page.goto('/goal-keeper/goals/new')
    await page.getByLabel('이루고 싶은 것').fill('사내 발표 영어로 하기')
    await page.getByRole('radio', { name: '진행' }).check()
    await page.getByRole('textbox', { name: 'Key Result', exact: true }).fill('영어 발표 횟수')
    await page.getByLabel('목표값').fill('4')
    await expect(page.getByText('지금 수치를 모르면 변화도 알 수 없어요. 시작값을 적을까요?')).toBeVisible()
    const save = page.getByRole('button', { name: 'Objective 저장' })
    await expect(save).toBeDisabled()
    await expect(page.getByText('저장하려면 적어 주세요: 진행으로 올리는 이유')).toBeVisible()
    await page.getByLabel(/그래도 올리는 이유/).fill('분기 평가에 들어가는 목표라 미룰 수 없다')
    await expect(save).toBeEnabled()
    await save.click()
    await expect(page.getByRole('heading', { name: '사내 발표 영어로 하기' })).toBeVisible()
    await page.getByRole('link', { name: '오늘' }).first().click()
    await expect(page.getByRole('heading', { name: /진행 중인 Objective 4 \/ 3/ })).toBeVisible()
  })

  test('Revise로 점검을 마치면 저장 안내, 기준 이력, 실행 체크, 주간 기록 표에 남는다', async ({ page }) => {
    await page.goto('/goal-keeper/review/blog')
    await expect(page.getByText('프로젝트는 실행해 왔는데 3주째 Key Result가 그대로예요. Pivot이 필요한지 보세요.')).toBeVisible()
    await page.getByLabel('구독자 새 값').fill('184')
    await page.getByRole('group', { name: '주간 글쓰기 최근 7일 실행' }).getByRole('button', { name: /12월 8일 화요일/ }).click()
    await page.getByRole('radio', { name: 'Revise' }).check()
    await page.getByRole('textbox', { name: 'Key Result', exact: true }).fill('글 하나당 재방문 독자')
    await page.getByLabel('목표값').fill('250')
    const finish = page.getByRole('button', { name: '점검 마치기' })
    await expect(finish).toBeDisabled()
    await expect(page.getByText('마치려면 적어 주세요: 이유')).toBeVisible()
    await page.getByLabel('이유', { exact: true }).fill('구독자 수는 글의 질과 상관이 약했다')
    await finish.click()
    await expect(page).toHaveURL('/goal-keeper')
    await expect(page.getByRole('status').filter({ hasText: '점검을 기록했어요' })).toContainText('블로그를 꾸준히 읽히는 곳으로 점검을 기록했어요 · Revise')
    await page.getByRole('tab', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    const blog = page.getByRole('tabpanel', { name: '블로그를 꾸준히 읽히는 곳으로' })
    await expect(blog.getByRole('group', { name: '주간 글쓰기 최근 7일 실행' }).getByRole('button', { name: /12월 8일 화요일/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(blog.getByRole('listitem').filter({ hasText: '글 하나당 재방문 독자' })).toContainText('184 / 250명')

    // preview data lives in memory, so move inside the app instead of reloading
    await page.getByRole('navigation', { name: '골. 키퍼 메뉴' }).getByRole('link', { name: '주간 기록' }).click()
    await expect(page.getByText('최근 8주 점검')).toBeVisible()
    const thisWeek = page.getByRole('button', { name: /블로그를 꾸준히 읽히는 곳으로, 12월 7일 주, 점검함/ })
    await expect(thisWeek).toContainText('↺')
    await expect(thisWeek).toContainText('실행 1/1')
    await expect(page.getByRole('button', { name: /사이드 프로젝트 정식 출시, 11월 16일 주, 점검 없음/ })).toBeVisible()
    await thisWeek.click()
    await expect(page.getByRole('region', { name: '블로그를 꾸준히 읽히는 곳으로' })).toContainText('구독자 수는 글의 질과 상관이 약했다')

    await page.getByRole('rowheader').getByRole('link', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    await page.getByText('기준 이력 2개').click()
    await expect(page.getByText(/고친 기준 · 120 → 250명.*구독자 수는 글의 질과 상관이 약했다/)).toBeVisible()
  })

  test('Pivot은 Objective가 바뀌어야 하고, 100%가 되면 달성으로 끝낼 수 있다', async ({ page }) => {
    await page.goto('/goal-keeper/review/onboarding')
    await page.getByRole('radio', { name: 'Pivot' }).check()
    await page.getByLabel('이유', { exact: true }).fill('문서보다 짝 온보딩이 낫다')
    await expect(page.getByText('마치려면 적어 주세요: 바뀐 Objective')).toBeVisible()
    await page.getByLabel('새 Objective').fill('신규 입사자가 첫 주에 짝과 함께 배포까지 해 보기')
    await expect(page.getByRole('button', { name: '점검 마치기' })).toBeEnabled()

    await page.goto('/goal-keeper/review/launch')
    await expect(page.getByRole('radio', { name: '달성' })).toHaveCount(0)
    await expect(page.getByText('앞 단계를 달성하면 열려요')).toHaveCount(2)
    await page.getByLabel('베타 사용자 새 값').fill('30')
    // reaching stage 1 opens stage 2 in the same review, and stage 2 opens stage 3
    await page.getByRole('checkbox', { name: '완성' }).check()
    await expect(page.getByRole('radio', { name: '달성' })).toHaveCount(0)
    await page.getByLabel('유료 전환 사용자 새 값').fill('10')
    await expect(page.getByText('모든 Key Result가 100%예요. 달성으로 끝낼 수 있어요.')).toBeVisible()
    await page.getByRole('radio', { name: '달성' }).check()
    await page.getByLabel('무엇으로 달성했나요').fill('정식 출시, 베타 30명')
    await page.getByRole('button', { name: '점검 마치기' }).click()
    await expect(page.getByRole('status').filter({ hasText: '점검을 기록했어요' })).toContainText('사이드 프로젝트 정식 출시 점검을 기록했어요 · 달성')
    await expect(page.getByText('대기 중인 Objective를 진행으로 올릴 수 있어요.')).toBeVisible()
    await expect(page.getByRole('heading', { name: /진행 중인 Objective 2 \/ 3/ })).toBeVisible()
  })

  test('서류철 탭으로 Objective를 바꾸고, 오늘 할 일과 표지 색이 저장된다', async ({ page }) => {
    await page.goto('/goal-keeper')
    await page.getByRole('tab', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    const blog = page.getByRole('tabpanel', { name: '블로그를 꾸준히 읽히는 곳으로' })
    await blog.getByText('오늘의 일과 원칙').click()
    await expect(blog.getByText('크기보다 이어가기. 10분이라도 손을 댔으면 그날 칸을 채운다.')).toBeVisible()
    const plan = blog.getByRole('textbox', { name: '주간 글쓰기 오늘 할 일' })
    await plan.fill('초안 개요 세 줄')
    await plan.press('Enter')
    await page.getByRole('tab', { name: '사이드 프로젝트 정식 출시' }).click()
    await page.getByRole('tab', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    await expect(page.getByRole('textbox', { name: '주간 글쓰기 오늘 할 일' })).toHaveValue('초안 개요 세 줄')

    await page.getByRole('tabpanel').getByRole('link', { name: '블로그를 꾸준히 읽히는 곳으로' }).click()
    await page.getByRole('radiogroup', { name: '표지 색' }).getByRole('radio', { name: '보라' }).check()
    // the open tab and the hard cover take the violet cover (#493287)
    await expect(page.locator('[aria-current="page"][title="블로그를 꾸준히 읽히는 곳으로"]')).toHaveCSS('background-color', 'rgb(73, 50, 135)')
    // other folders stay one click away through their tabs
    await expect(page.getByRole('link', { name: '사이드 프로젝트 정식 출시' })).toBeVisible()
    // Key Results stop at three stages
    await expect(page.getByRole('button', { name: 'KR2 단계 추가' })).toBeVisible()
  })

  test('회고: 단계마다 거울을 보며 문진을 마치면 #번호 탭의 문서로 남는다', async ({ page }) => {
    await page.goto('/goal-keeper')
    await page.getByRole('navigation', { name: '골. 키퍼 메뉴' }).getByRole('link', { name: '회고' }).click()
    // blog has run for weeks without a retrospective
    const blogRow = page.getByRole('listitem').filter({ hasText: '블로그를 꾸준히 읽히는 곳으로' })
    await expect(blogRow).toContainText('회고할 때예요 · 시작한 지 4주가 지났어요')
    await page.getByRole('listitem').filter({ hasText: '사이드 프로젝트 정식 출시' }).getByRole('link', { name: '회고 쓰기' }).click()
    await expect(page.getByRole('heading', { name: '사이드 프로젝트 정식 출시' })).toBeVisible()

    const next = page.getByRole('button', { name: '다음', exact: true })
    const answerAll = async (n: number) => {
      const groups = page.getByRole('main').getByRole('radiogroup')
      await groups.first().waitFor()
      for (const g of await groups.all()) await g.getByRole('radio', { name: new RegExp(`^${n} `) }).check()
    }
    await expect(next).toBeDisabled()
    await expect(page.getByText('남은 문항 4개')).toBeVisible()
    await answerAll(2)
    await page.getByLabel('잠을 충분히 자고 개운하게 일어나는 날이 많았다 메모').fill('평일 5시간')
    // the mirror reflects the answers, compared with the last retrospective
    await expect(page.getByRole('note', { name: '몸 · 건강 거울' })).toContainText('몸이 보내는 신호가 약하지 않아요')
    await expect(page.getByRole('note', { name: '몸 · 건강 거울' })).toContainText('지난 회고보다')
    await next.click()
    await answerAll(4); await next.click()
    await answerAll(2); await next.click()
    // part II opens through the weakest personal area
    await expect(page.getByText('Ⅱ. 목적 달성 점검')).toBeVisible()
    await expect(page.getByText(/지금 상태라면, 몸이 가장 지쳐 있어요/)).toBeVisible()
    for (let i = 0; i < 4; i++) { await answerAll(4); await next.click() }

    await expect(page.getByRole('note', { name: '제안' })).toContainText('제안 · 속도를 조절한다')
    await expect(page.getByRole('radio', { name: '속도를 조절한다 · 제안' })).toBeChecked()
    const saveButton = page.getByRole('button', { name: '회고 저장' })
    await expect(page.getByText('저장하려면 적어 주세요: 알게 된 것, 다음 한 걸음')).toBeVisible()
    await page.getByLabel('이번 회고에서 알게 된 것').fill('저녁에는 여유가 없다')
    await page.getByLabel('다음 4주 동안의 한 걸음').fill('화·목 아침 30분 인터뷰')
    await saveButton.click()

    await expect(page).toHaveURL('/goal-keeper/goals/launch/retros/3')
    await expect(page.getByRole('status').filter({ hasText: '회고 #3을 저장했어요' })).toBeVisible()
    const doc = page.getByRole('article', { name: '사이드 프로젝트 정식 출시' })
    await expect(doc).toContainText('회고 기록 #3')
    await expect(doc).toContainText('화·목 아침 30분 인터뷰')
    await expect(doc).toContainText('평일 5시간')
    // earlier retrospectives stay one tab away
    await page.getByRole('link', { name: '#1' }).click()
    await expect(page).toHaveURL('/goal-keeper/goals/launch/retros/1')
    await expect(page.getByRole('article')).toContainText('의지가 아니라 저녁 시간이 없어서 멈췄다')
    await page.getByRole('link', { name: 'Objective', exact: true }).click()
    const list = page.getByRole('region', { name: '회고 조회' })
    await expect(list.getByRole('link', { name: /#\d 회고/ })).toHaveCount(3)
  })

  test('400px에서도 점검을 마칠 수 있고 표는 가로로만 스크롤된다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await page.goto('/goal-keeper/review/launch')
    await expect(page.getByText('지난 점검 이후 프로젝트 2개 중 1개를 실행하지 않았어요.')).toBeVisible()
    const finish = page.getByRole('button', { name: '점검 마치기' })
    await finish.scrollIntoViewIfNeeded()
    const box = (await finish.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(400)
    await page.goto('/goal-keeper/weeks')
    await expect(page.getByRole('table')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
  })
})
