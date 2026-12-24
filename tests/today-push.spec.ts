import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { dueReviews, noticeFor, walletDaily, walletSpent, type PushContext } from '../supabase/functions/_shared/today-push.ts'
import { addDays, emptyWorkspace, type Goal, type Workspace as KeeperWorkspace } from '../src/modules/goal-keeper/model'
import { todayReviews } from '../src/modules/goal-keeper/rules'
import { sampleWorkspace } from '../src/modules/goal-keeper/samples'
import { project, type Plan } from '../src/modules/meta-wallet/forecast'
import { dayTotal, normalizeJournal } from '../src/modules/meta-wallet/journal'

const TODAY = '2026-12-14' // Monday
const all = ['execution-tracker', 'goal-keeper', 'meta-wallet']
const context = (patch: Partial<PushContext> = {}): PushContext => ({ modules: all, openTasks: 0, routinesLeft: 0, keeper: null, wallet: null, ...patch })
function goal(id: string, patch: Partial<Goal> = {}): Goal {
  return { id, areaId: null, title: `목표 ${id}`, why: '', start: '2026-11-01', end: null, state: 'active', reviewDay: 1, activatedAt: '2026-11-01', overLimitReason: null, directions: [], closed: null, ...patch }
}
const keeper = (goals: Goal[], reviews: { goalId: string; at: string }[] = []): KeeperWorkspace =>
  ({ ...emptyWorkspace(), goals, reviews: reviews.map((review, index) => ({ id: `r${index}`, facts: [], moved: '', stillValid: '', decision: 'keep', reason: '', ...review })) })
const plan = (patch: Partial<Plan>): Plan => ({ balance: 300_000, confirmed: '', horizon: '2026-12-24', events: [], ...patch })

test.describe('알림 문구 · 앱 계산과 같은 결과', () => {
  test('골키퍼 점검 대상은 앱의 todayReviews와 같다', () => {
    for (let offset = -10; offset <= 14; offset++) {
      const day = addDays(TODAY, offset)
      const ws = sampleWorkspace(TODAY)
      expect(dueReviews(ws, day), day).toEqual(todayReviews(ws, day).map(({ id, title }) => ({ id, title })))
    }
    const cases: KeeperWorkspace[] = [
      keeper([goal('due'), goal('done'), goal('waiting', { state: 'waiting' }), goal('no-day', { reviewDay: null })], [{ goalId: 'done', at: TODAY }]),
      keeper([goal('late', { reviewDay: 3 }), goal('stale', { reviewDay: 5, activatedAt: '2026-11-20' }), goal('today')], [{ goalId: 'late', at: '2026-12-01' }]),
      keeper([goal('fresh', { activatedAt: TODAY, reviewDay: 5 })]),
    ]
    for (const ws of cases) expect(dueReviews(ws, TODAY)).toEqual(todayReviews(ws, TODAY).map(({ id, title }) => ({ id, title })))
    // Never reviewed for 14+ days ranks first, then a skipped turn.
    expect(dueReviews(cases[1], TODAY).map(item => item.id)).toEqual(['stale', 'today', 'late'])
  })

  test('메타 월렛 생활비와 오늘 기록은 앱의 project·dayTotal과 같다', () => {
    const plans = [
      plan({}),
      plan({ balance: null }),
      plan({ horizon: '' }),
      plan({ horizon: TODAY }),
      plan({ events: [
        { id: 'rent', date: '2026-12-10', title: '월세', category: '고정비', amount: 500_000 },
        { id: 'pay', date: '2026-12-20', title: '월급', category: '수입', amount: 2_000_000 },
        { id: 'card', date: '2026-12-20', title: '카드', category: '상환', amount: 400_000 },
        { id: 'old', date: '2026-12-01', title: '지난 일', category: '여가', amount: 99_000 },
        { id: 'paid', date: '2026-12-15', title: '낸 것', category: '고정비', amount: 50_000, settledOn: '2026-12-13' },
      ] }),
      plan({ balance: 100_000, events: [{ id: 'big', date: '2026-12-16', title: '큰 지출', category: '특수비', amount: 300_000 }] }),
    ]
    for (const item of plans) expect(walletDaily({ journal: {}, plan: item }, TODAY)).toBe(project(item, TODAY).daily)
    const journal = {
      [TODAY]: { items: [{ id: 'a', amount: 4_500, approximate: false, note: '커피' }, { id: 'b', amount: null, approximate: false, note: '기억 안 남' }, { id: 'c', amount: 12_000, approximate: true, note: '점심' }] },
      '2026-12-13': { amount: 8_000, approximate: false, note: '예전 형식' },
    }
    for (const day of [TODAY, '2026-12-13']) {
      const app = dayTotal(normalizeJournal(journal)[day])
      expect(walletSpent({ journal, plan: plan({}) }, day)).toEqual({ count: app.counted, amount: app.amount })
    }
    expect(walletSpent({ journal: {}, plan: plan({}) }, TODAY)).toEqual({ count: 0, amount: 0 })
  })
})

test.describe('알림 문구', () => {
  test('마감과 루틴은 남은 것이 있을 때만, 권한이 있을 때만', () => {
    expect(noticeFor('tasks', context({ openTasks: 3 }), TODAY)).toEqual({ app: 'execution-tracker', title: '익스큐셔너 · 봉인 전 마감', body: '봉인하지 않은 마감 3건. 봉인하거나 퇴근 판결을 받아라.', path: '/execution-tracker', tag: `tasks-${TODAY}` })
    expect(noticeFor('tasks', context(), TODAY)).toBeNull()
    expect(noticeFor('tasks', context({ openTasks: 3, modules: [] }), TODAY)).toBeNull()
    // Habit Ninja is retired: its routine notice stays silent.
    expect(noticeFor('routines', context({ routinesLeft: 2 }), TODAY)).toBeNull()
    expect(noticeFor('routines', context(), TODAY)).toBeNull()
  })

  test('점심 점검은 가장 급한 Objective로 바로 연결한다', () => {
    const ws = keeper([goal('a', { title: '건강' }), goal('b', { title: '첫 고객 열 명' })])
    expect(noticeFor('goal-review', context({ keeper: ws }), TODAY)).toMatchObject({
      app: 'goal-keeper', title: '골. 키퍼 · 오늘 점검', body: '‘건강’을 점검할 차례예요. 점검할 Objective가 1개 더 있어요.', path: '/goal-keeper/review/a',
    })
    expect(noticeFor('goal-review', context({ keeper: keeper([goal('a', { title: '출시' })]) }), TODAY)!.body).toBe('‘출시’를 점검할 차례예요.')
    expect(noticeFor('goal-review', context({ keeper: keeper([goal('a', { title: '운동하기' })]) }), TODAY)!.body).toBe('‘운동하기’를 점검할 차례예요.')
    expect(noticeFor('goal-review', context({ keeper: keeper([goal('a', { title: '책 한 권' })]) }), TODAY)!.body).toBe('‘책 한 권’을 점검할 차례예요.')
    expect(noticeFor('goal-review', context({ keeper: ws, modules: ['execution-tracker'] }), TODAY)).toBeNull()
    expect(noticeFor('goal-review', context({ keeper: keeper([goal('a', { reviewDay: 3, activatedAt: TODAY })]) }), TODAY)).toBeNull()
    expect(noticeFor('goal-review', context({ keeper: null }), TODAY)).toBeNull()
    expect(noticeFor('goal-review', context({ keeper: { broken: true } }), TODAY)).toBeNull()
  })

  test('저녁 기록은 오늘 기록과 남은 생활비를 함께 알린다', () => {
    const wallet = (items: { amount: number | null }[], balance: number | null = 300_000) =>
      ({ journal: items.length ? { [TODAY]: { items: items.map((item, index) => ({ id: `s${index}`, approximate: false, note: '', ...item })) } } : {}, plan: plan({ balance }) })
    expect(noticeFor('wallet-evening', context({ wallet: wallet([]) }), TODAY)).toMatchObject({ app: 'meta-wallet', title: '메타 월렛 · 오늘 지출 기록', body: '아직 기록 전 · 30,000원 남았어요', path: '/meta-wallet?go=add' })
    expect(noticeFor('wallet-evening', context({ wallet: wallet([{ amount: 12_000 }, { amount: 3_000 }]) }), TODAY)!.body).toBe('오늘 2건 기록 · 15,000원 남았어요')
    expect(noticeFor('wallet-evening', context({ wallet: wallet([{ amount: 45_000 }]) }), TODAY)!.body).toBe('오늘 1건 기록 · 15,000원 넘었어요')
    expect(noticeFor('wallet-evening', context({ wallet: wallet([], null) }), TODAY)!.body).toBe('오늘 쓴 돈을 기록해 두세요.')
    expect(noticeFor('wallet-evening', context({ wallet: wallet([{ amount: 1_000 }], null) }), TODAY)).toBeNull()
    expect(noticeFor('wallet-evening', context({ wallet: null }), TODAY)!.body).toBe('오늘 쓴 돈을 기록해 두세요.')
    expect(noticeFor('wallet-evening', context({ wallet: wallet([]), modules: [] }), TODAY)).toBeNull()
  })

  test('아침 요약은 권한 있는 앱 중 오늘 할 것이 있는 것만 모은다', () => {
    const full = context({ openTasks: 3, routinesLeft: 2, keeper: keeper([goal('a', { title: '건강' }), goal('b')]), wallet: { journal: {}, plan: plan({}) } })
    expect(noticeFor('morning', full, TODAY)).toEqual({ app: 'mig-dot', title: 'MIG DOT · 오늘 할 일', body: '마감 3건 · 점검 ‘건강’ 외 1개 · 생활비 30,000원', path: '/', tag: `morning-${TODAY}` })
    expect(noticeFor('morning', { ...full, modules: ['goal-keeper'] }, TODAY)!.body).toBe('점검 ‘건강’ 외 1개')
    expect(noticeFor('morning', context({ routinesLeft: 1 }), TODAY)).toBeNull()
    expect(noticeFor('morning', context(), TODAY)).toBeNull()
    expect(noticeFor('morning', { ...full, modules: [] }, TODAY)).toBeNull()
  })
})

test.describe('알림 서비스 워커', () => {
  type Shown = { title: string; options: { body: string; tag: string; icon: string; badge?: string; data: { path?: string; kind?: string } } }
  async function load() {
    const listeners: Record<string, (event: unknown) => void> = {}
    const shown: Shown[] = []
    const opened: string[] = []
    const self = {
      addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener },
      registration: { showNotification: (title: string, options: Shown['options']) => { shown.push({ title, options }); return Promise.resolve() } },
      location: { origin: 'https://example.invalid' },
      clients: { matchAll: async () => [], openWindow: async (url: string) => { opened.push(url) } },
    }
    runInNewContext(await readFile('public/execution-reminders-sw.js', 'utf8'), { self, URL })
    async function fire(type: string, event: Record<string, unknown>) {
      const waits: Promise<unknown>[] = []
      listeners[type]({ ...event, waitUntil: (promise: Promise<unknown>) => waits.push(promise) })
      await Promise.all(waits)
    }
    return { shown, opened, push: (data: unknown) => fire('push', { data: { json: () => data } }),
      click: (data: unknown) => fire('notificationclick', { notification: { data, close() {} } }) }
  }
  const notice = { kind: 'notice', app: 'goal-keeper', title: '골. 키퍼 · 오늘 점검', body: '‘건강’을 점검할 차례예요.', path: '/goal-keeper/review/a', tag: 'goal-review-2026-12-14' }

  test('서버가 만든 문구를 앱 아이콘과 배지로 보여 주고 누르면 그 화면을 연다', async () => {
    const sw = await load()
    await sw.push(notice)
    expect(sw.shown).toEqual([{ title: notice.title, options: { body: notice.body, icon: '/icons/goal-keeper-192.png', badge: '/icons/goal-keeper-badge.png', data: { path: notice.path }, tag: notice.tag } }])
    await sw.push({ ...notice, app: 'mig-dot', path: '/' })
    expect(sw.shown[1].options).toMatchObject({ icon: '/pwa-icon-192.png', badge: '/icons/mig-dot-badge.png' })
    await sw.push({ ...notice, app: 'execution-tracker', path: '/execution-tracker' })
    expect(sw.shown[2].options).toMatchObject({ icon: '/executioner/icon-192.png', badge: '/icons/execution-tracker-badge.png' })
    await sw.click(sw.shown[0].options.data)
    expect(sw.opened).toEqual(['https://example.invalid/goal-keeper/review/a'])
  })

  test('멈춘 보드 알림을 보여 주고 누르면 그 보드를 연다', async () => {
    const made = noticeFor('postit-stall', context({ stalls: [{ topic_id: 'pkr', name: '포케로그', last_heading: '회복 아이템 남겨 두기', last_day: '2026-11-28' }] }), TODAY)!
    const sw = await load()
    await sw.push({ kind: 'notice', ...made })
    expect(sw.shown).toHaveLength(1)
    expect(sw.shown[0]).toMatchObject({ title: '포스트잇 러너 · 멈춘 보드', options: { icon: '/icons/post-it-learner-192.png', badge: '/icons/post-it-learner-badge.png' } })
    await sw.click(sw.shown[0].options.data)
    expect(sw.opened).toEqual(['https://example.invalid/post-it-learner/topics/pkr'])
  })

  test('다른 사이트 경로나 모르는 앱은 띄우지 않는다', async () => {
    const sw = await load()
    for (const bad of [
      { ...notice, path: 'https://evil.example/' }, { ...notice, path: '//evil.example/x' }, { ...notice, path: '/\\evil.example' },
      { ...notice, app: 'unknown' }, { ...notice, title: '' }, { ...notice, body: 'x'.repeat(201) }, { ...notice, tag: undefined },
    ]) await sw.push(bad)
    expect(sw.shown).toHaveLength(0)
  })

  test('예전 형식 알림도 계속 보여 주고 새 아이콘을 쓴다', async () => {
    const sw = await load()
    await sw.push({ kind: 'routines', day: '2026-12-14', count: 2 })
    expect(sw.shown[0]).toMatchObject({ title: 'Habit Ninja · 루틴 실천', options: { icon: '/icons/habit-ninja-192.png', badge: '/icons/habit-ninja-badge.png', data: { kind: 'routines' } } })
    await sw.click(sw.shown[0].options.data)
    expect(sw.opened).toEqual(['https://example.invalid/habit-ninja'])
  })
})

test('포스트잇 러너 멈춘 보드 알림은 마지막 장면을 보여 준다', () => {
  expect(noticeFor('postit-stall', context(), TODAY)).toBeNull()
  expect(noticeFor('postit-stall', context({ stalls: [] }), TODAY)).toBeNull()
  const stalls = [
    { topic_id: 'old', name: '스타듀밸리', last_heading: '', last_day: '2026-11-20' },
    { topic_id: 'pkr', name: '포케로그', last_heading: '보스 전에 회복 아이템 남겨 두기', last_day: '2026-12-02' },
  ]
  expect(noticeFor('postit-stall', context({ stalls }), TODAY)).toEqual({
    app: 'post-it-learner', title: '포스트잇 러너 · 멈춘 보드',
    body: '『포케로그』 마지막 포스트잇은 12일 전이에요. ‘보스 전에 회복 아이템 남겨 두기’ 멈춘 보드가 1개 더 있어요.',
    path: '/post-it-learner/topics/pkr', tag: `postit-stall-${TODAY}`,
  })
  expect(noticeFor('postit-stall', context({ stalls: [stalls[0]] }), TODAY)?.body).toBe('『스타듀밸리』 보드는 24일째 비어 있어요.')
})
