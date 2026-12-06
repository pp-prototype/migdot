import { addDays, emptyWorkspace, weekStart, type Day, type Goal, type Measure, type ProgressEntry, type Retro, type Review, type Workspace } from './model'
import { retroSections } from './retro'

/**
 * Preview data built relative to today, so the preview always shows the same situation:
 * one goal whose review was skipped earlier this week, one stalled although its project kept moving,
 * one behind schedule after a change of direction, one waiting and one achieved.
 */
export function sampleWorkspace(today: Day): Workspace {
  const monday = (week: number) => addDays(weekStart(today), 7 * week)
  const on = (week: number, weekday: number) => addDays(monday(week), weekday - 1)

  const goals: Goal[] = [
    { id: 'launch', areaId: 'work', title: '사이드 프로젝트 정식 출시', why: '베타로 머문 지 반년, 실제 사용자를 받아 보고 싶다', start: monday(-7), end: monday(6), state: 'active', reviewDay: 1, activatedAt: on(-7, 3), overLimitReason: null, directions: [], closed: null, color: 'blue' },
    { id: 'blog', areaId: 'life', title: '블로그를 꾸준히 읽히는 곳으로', why: '정리한 글이 다른 사람에게도 쓸모 있었으면', start: monday(-7), end: null, state: 'active', reviewDay: 2, activatedAt: on(-7, 3), overLimitReason: null, directions: [], closed: null, color: 'green' },
    { id: 'onboarding', areaId: 'work', title: '신규 입사자가 혼자 첫 주를 보낼 수 있는 문서', why: '온보딩 질문이 매번 같은 사람에게 몰린다', start: monday(-8), end: monday(2), state: 'active', reviewDay: 4, activatedAt: monday(-4), overLimitReason: null, directions: [{ at: on(-2, 4), previousTitle: '온보딩 가이드 영상 만들기', reason: '영상은 고치기 어려워 금방 낡는다. 문서로 방향을 바꾼다' }], closed: null, color: 'orange' },
    { id: 'half', areaId: 'life', title: '하프 마라톤 완주', why: '', start: today, end: null, state: 'waiting', reviewDay: null, activatedAt: null, overLimitReason: null, directions: [], closed: null, color: 'violet' },
    { id: 'portfolio', areaId: 'work', title: '포트폴리오 사이트 개편', why: '', start: monday(-10), end: monday(-5), state: 'achieved', reviewDay: null, activatedAt: monday(-10), overLimitReason: null, directions: [], closed: { at: on(-6, 3), reason: '새 사이트 공개, 지인 다섯 명에게 피드백 받음' }, color: 'gray' },
  ]

  const measures: Measure[] = [
    { id: 'launch-users', goalId: 'launch', kind: 'number', versions: [
      { at: monday(-7), reason: null, title: '베타 사용자', due: monday(6), start: 0, target: 50, unit: '명' },
      { at: monday(-4), reason: '모집 채널이 하나뿐이라 50명은 기간 안에 어렵다. 30명으로 조정', title: '베타 사용자', due: monday(6), start: 0, target: 30, unit: '명' },
    ] },
    { id: 'launch-release', goalId: 'launch', kind: 'deliverable', versions: [{ at: monday(-7), reason: null, title: '정식 버전 배포', due: monday(6), doneWhen: '결제와 가입이 되는 버전이 공개 주소에 올라가 있음' }] },
    { id: 'launch-paid', goalId: 'launch', kind: 'number', versions: [{ at: monday(-7), reason: null, title: '유료 전환 사용자', due: monday(6), start: 0, target: 10, unit: '명' }] },
    { id: 'blog-readers', goalId: 'blog', kind: 'number', versions: [{ at: monday(-7), reason: null, title: '구독자', due: null, start: 120, target: 300, unit: '명' }] },
    { id: 'onboarding-docs', goalId: 'onboarding', kind: 'number', versions: [{ at: on(-2, 4), reason: null, title: '혼자 읽고 끝낼 수 있는 첫 주 문서', due: monday(2), start: 0, target: 10, unit: '편' }] },
    { id: 'half-finish', goalId: 'half', kind: 'deliverable', versions: [{ at: today, reason: null, title: '하프 대회 완주 기록', due: null, doneWhen: '공식 기록증' }] },
    { id: 'portfolio-live', goalId: 'portfolio', kind: 'deliverable', versions: [{ at: monday(-10), reason: null, title: '새 포트폴리오 공개', due: monday(-5), doneWhen: '대표 작업 5개가 정리된 사이트 공개' }] },
  ]

  let n = 0
  const entry = (measureId: string, at: Day, value: number | boolean, evidence = ''): ProgressEntry =>
    typeof value === 'boolean' ? { id: `p${++n}`, measureId, at, done: value, evidence, note: '' } : { id: `p${++n}`, measureId, at, value, evidence, note: '' }
  const progress: ProgressEntry[] = [
    entry('launch-users', on(-7, 1), 0), entry('launch-users', on(-6, 1), 5), entry('launch-users', on(-5, 1), 9, '가입 관리 화면'),
    entry('launch-users', on(-4, 1), 14), entry('launch-users', on(-2, 1), 19), entry('launch-users', on(-1, 1), 22, '가입 관리 화면'),
    entry('launch-release', on(-1, 1), false),
    entry('blog-readers', on(-7, 2), 120), entry('blog-readers', on(-6, 2), 150), entry('blog-readers', on(-5, 2), 172),
    entry('blog-readers', on(-4, 2), 180), entry('blog-readers', on(-3, 2), 180), entry('blog-readers', on(-2, 2), 180), entry('blog-readers', on(-1, 2), 180, '뉴스레터 관리 화면'),
    entry('onboarding-docs', on(-2, 4), 1), entry('onboarding-docs', on(-1, 4), 2),
    entry('portfolio-live', on(-6, 3), true, '공개 주소'),
  ]

  const reviews: Review[] = []
  const add = (goalId: string, week: number, weekday: number, review: Partial<Review> = {}) => {
    reviews.push({ id: `${goalId}${week}`, goalId, at: on(week, weekday), facts: [], moved: '', stillValid: '', decision: 'keep', reason: '', ...review })
  }

  add('launch', -6, 1); add('launch', -5, 1)
  add('launch', -4, 1, { decision: 'revise', reason: '모집 채널이 하나뿐이라 50명은 기간 안에 어렵다. 30명으로 조정' })
  add('launch', -2, 1, { facts: ['마지막 점검 후 14일이 지났어요.'] }); add('launch', -1, 1)
  for (const week of [-6, -5, -4, -3, -2, -1]) add('blog', week, 2)
  add('onboarding', -3, 4)
  add('onboarding', -2, 4, { decision: 'redirect', reason: '영상은 고치기 어려워 금방 낡는다. 문서로 방향을 바꾼다' })
  add('onboarding', -1, 4)
  add('portfolio', -7, 3); add('portfolio', -6, 3)

  /* Days each project was actually worked on. The blog kept writing while readers stalled; launch's beta work stopped last week. */
  const days = (...list: [number, number][]) => list.map(([week, weekday]) => on(week, weekday)).filter(day => day <= today)
  const checks = {
    beta: days([-7, 2], [-6, 2], [-6, 4], [-5, 3], [-4, 2], [-4, 5], [-3, 3], [-2, 2], [-2, 4]),
    release: days([-3, 4], [-2, 4], [-2, 5], [-1, 3], [-1, 5], [0, 1]),
    writing: days([-7, 4], [-6, 4], [-6, 6], [-5, 4], [-4, 4], [-4, 6], [-3, 4], [-2, 4], [-1, 4], [-1, 6]),
    docs: days([-3, 5], [-2, 3], [-2, 5], [-1, 5]),
    site: days([-10, 2], [-9, 3], [-8, 3], [-7, 4], [-6, 2]),
  }

  /** Same score for a whole section, with a few questions nudged so the document is not flat. */
  const scores = (bySection: Record<string, number>, nudge: Record<string, number> = {}) =>
    Object.fromEntries(retroSections.flatMap(sec => sec.questions.map(q => [q.id, nudge[q.id] ?? bySection[sec.id]])))
  const retros: Retro[] = [
    {
      id: 'retro-launch-1', goalId: 'launch', at: on(-5, 3), set: 1,
      scores: scores({ body: 3, mind: 4, capacity: 2, feasibility: 3, impact: 3, design: 4, direction: 4 }, { 'body.sleep': 2, 'capacity.after': 1, 'impact.outcome': 2 }),
      notes: { 'capacity.after': '퇴근하면 아무것도 못 하겠다', 'body.sleep': '평일 5~6시간' },
      reflections: { capacity: '회사 분기 마감', feasibility: '결제 연동을 혼자 못 끝내는 것', impact: '랜딩 문구 고친 날 가입이 늘었다. 로고 고친 건 효과 없음' },
      insight: '의지가 아니라 저녁 시간이 없어서 멈췄다',
      nextStep: '화·목 아침 30분만 베타 인터뷰에 쓴다',
      stance: 'slow',
    },
    {
      id: 'retro-launch-2', goalId: 'launch', at: on(-1, 3), set: 1,
      scores: scores({ body: 4, mind: 4, capacity: 3, feasibility: 3, impact: 4, design: 4, direction: 4 }, { 'feasibility.pace': 2, 'mind.kind': 3 }),
      notes: { 'feasibility.pace': '정식 배포가 한 달은 밀릴 듯' },
      reflections: { body: '아침 시간이 생기니 덜 지친다', feasibility: '결제 심사가 늦어지는 것', direction: '베타 22명 중 8명이 매주 쓴다' },
      insight: '아침 30분이 저녁 2시간보다 꾸준했다',
      nextStep: '결제 심사 서류를 이번 주 금요일까지 낸다',
      stance: 'keep',
    },
  ]

  return {
    ...emptyWorkspace(),
    areas: [{ id: 'work', name: '업무' }, { id: 'life', name: '개인' }],
    goals,
    measures,
    progress,
    projects: [
      { id: 'beta', goalId: 'launch', areaId: 'work', title: '베타 운영', state: 'active', due: null, checks: checks.beta, plan: { day: addDays(today, -1), text: '베타 사용자 인터뷰 1명 섭외' } },
      { id: 'release', goalId: 'launch', areaId: 'work', title: '출시 준비', state: 'active', due: monday(5), checks: checks.release, plan: { day: today, text: '결제 실패 안내 문구 다듬기' } },
      { id: 'writing', goalId: 'blog', areaId: 'life', title: '주간 글쓰기', state: 'active', due: null, checks: checks.writing },
      { id: 'docs', goalId: 'onboarding', areaId: 'work', title: '첫 주 문서 묶음', state: 'active', due: monday(2), checks: checks.docs },
      { id: 'site', goalId: 'portfolio', areaId: 'work', title: '사이트 제작', state: 'done', due: monday(-5), checks: checks.site },
    ],
    tasks: [],
    reviews,
    retros,
  }
}
