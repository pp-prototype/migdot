import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { noticeFor, type PushContext } from '../supabase/functions/_shared/today-push.ts'
import { addDays, type Design } from '../supabase/functions/_shared/plan.ts'
import { sampleProgram } from '../src/modules/meta-wallet/samples'

const TODAY = '2026-12-14' // Monday
const all = ['execution-tracker', 'goal-keeper', 'meta-wallet']
const context = (patch: Partial<PushContext> = {}): PushContext => ({ modules: all, openTasks: 0, routinesLeft: 0, keeper: null, wallet: null, ...patch })
const design = (id: string, patch: Partial<Design> = {}): Design => ({ id, createdAt: '2026-11-01', title: `목표 ${id}`, confirmedAt: '2026-11-01', due: addDays(TODAY, -1), ...patch })
const keeper = (...designs: Design[]) => ({ version: 1, goals: [], studio: { designs } })
const wallet = (stage: Parameters<typeof sampleProgram>[1]) => ({ journal: {}, plan: {}, program: sampleProgram(TODAY, stage) })

test.describe('알림 문구', () => {
  test('마감과 루틴은 남은 것이 있을 때만, 권한이 있을 때만', () => {
    expect(noticeFor('tasks', context({ openTasks: 3 }), TODAY)).toEqual({ app: 'execution-tracker', title: '익스큐셔너 · 봉인 전 마감', body: '봉인하지 않은 마감 3건. 봉인하거나 퇴근 판결을 받아라.', path: '/execution-tracker', tag: `tasks-${TODAY}` })
    expect(noticeFor('tasks', context(), TODAY)).toBeNull()
    expect(noticeFor('tasks', context({ openTasks: 3, modules: [] }), TODAY)).toBeNull()
    // Habit Ninja is retired: its routine notice stays silent.
    expect(noticeFor('routines', context({ routinesLeft: 2 }), TODAY)).toBeNull()
    expect(noticeFor('routines', context(), TODAY)).toBeNull()
  })

  test('설계도의 판정은 기한 다음 날 한 번만 묻는다', () => {
    const say = (ws: unknown, day = TODAY, modules = all) => noticeFor('goal-verdict', context({ keeper: ws, modules }), day)
    expect(say(keeper(design('a', { title: '단편 소설' })))).toEqual({ app: 'goal-keeper', title: '계획대로 됐습니까?', body: '‘단편 소설’의 기한이 어제 끝났습니다.', path: '/goal-keeper/a', tag: `goal-verdict-${TODAY}` })
    expect(say(keeper(design('a'), design('b')))!.body).toContain('기한이 끝난 설계도가 1장 더 있습니다.')
    // On the due day itself, two days later, once judged, or while still a draft: silence.
    for (const day of [addDays(TODAY, -1), addDays(TODAY, 1)]) expect(say(keeper(design('a')), day)).toBeNull()
    expect(say(keeper(design('a', { verdict: { result: 'done', why: '됐다', endedAt: TODAY, at: TODAY } })))).toBeNull()
    expect(say(keeper(design('a', { confirmedAt: undefined })))).toBeNull()
    expect(say(keeper(design('a')), TODAY, ['execution-tracker'])).toBeNull()
    // Old 골. 키퍼 records and broken ones say nothing.
    for (const ws of [null, { broken: true }, { version: 1, goals: [{ id: 'g', state: 'active' }] }]) expect(say(ws)).toBeNull()
  })

  test('메타 월렛은 보고일과 월급날에만, 새로 개통한 기록만 읽어 알린다', () => {
    expect(noticeFor('wallet-report', context({ wallet: wallet('due') }), TODAY)).toEqual({ app: 'meta-wallet', title: '보고하는 날입니다', body: '생활비 잔액을 찍고 긁으세요.', path: '/meta-wallet', tag: `wallet-report-${TODAY}` })
    expect(noticeFor('wallet-payday', context({ wallet: wallet('payday') }), TODAY)).toMatchObject({ title: '월급날입니다. 이체하세요', path: '/meta-wallet' })
    for (const kind of ['wallet-report', 'wallet-payday'] as const) {
      expect(noticeFor(kind, context({ wallet: wallet('rest') }), TODAY)).toBeNull()
      expect(noticeFor(kind, context({ wallet: wallet(kind === 'wallet-report' ? 'due' : 'payday'), modules: [] }), TODAY)).toBeNull()
      expect(noticeFor(kind, context({ wallet: { journal: {}, plan: { balance: 70_000 } } }), TODAY)).toBeNull()
    }
  })

  test('아침 요약은 권한 있는 앱 중 오늘 할 것이 있는 것만 모은다', () => {
    const full = context({ openTasks: 3, routinesLeft: 2, keeper: keeper(design('a')), wallet: wallet('rest') })
    expect(noticeFor('morning', full, TODAY)).toEqual({ app: 'mig-dot', title: 'MIG DOT · 오늘 할 일', body: '마감 3건 · 놀 돈 80,000원', path: '/', tag: `morning-${TODAY}` })
    // The studio asks in its own notice, not in the morning summary.
    expect(noticeFor('morning', { ...full, modules: ['goal-keeper'] }, TODAY)).toBeNull()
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
  const notice = { kind: 'notice', app: 'goal-keeper', title: '계획대로 됐습니까?', body: '‘건강’의 기한이 어제 끝났습니다.', path: '/goal-keeper/a', tag: 'goal-verdict-2026-12-14' }

  test('서버가 만든 문구를 앱 아이콘과 배지로 보여 주고 누르면 그 화면을 연다', async () => {
    const sw = await load()
    await sw.push(notice)
    expect(sw.shown).toEqual([{ title: notice.title, options: { body: notice.body, icon: '/icons/goal-keeper-192.png', badge: '/icons/goal-keeper-badge.png', data: { path: notice.path }, tag: notice.tag } }])
    await sw.push({ ...notice, app: 'mig-dot', path: '/' })
    expect(sw.shown[1].options).toMatchObject({ icon: '/pwa-icon-192.png', badge: '/icons/mig-dot-badge.png' })
    await sw.push({ ...notice, app: 'execution-tracker', path: '/execution-tracker' })
    expect(sw.shown[2].options).toMatchObject({ icon: '/executioner/icon-192.png', badge: '/icons/execution-tracker-badge.png' })
    await sw.click(sw.shown[0].options.data)
    expect(sw.opened).toEqual(['https://example.invalid/goal-keeper/a'])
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
