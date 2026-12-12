import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { PGlite } from '@electric-sql/pglite'
import { isOverrun, overrunAt } from '../src/modules/execution-tracker/overrun'
import { parseWorkspace } from '../src/modules/execution-tracker/workspace'

const uid = '33333333-3333-4333-8333-333333333333'
const MIN = 60_000
const MIGRATIONS = ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220001_execution_routine_goals.sql', 'supabase/migrations/202611220002_execution_habit_coaching.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611270002_habit_ninja_day_independence.sql', 'supabase/migrations/202611270003_execution_task_sessions.sql', 'supabase/migrations/202612040004_execution_overrun_guard.sql', 'supabase/migrations/202612120002_execution_workspace_restore.sql', 'supabase/migrations/202612120003_execution_overrun_fixes.sql']

type Row = { owner_id: string; task_id: string; kind: string; title: string; minutes: number; elapsed_ms: string | number }
type Task = { id: string; running_since: string | null; step_started_at: string | null; elapsed_ms: string | number; checked_at: string | null; overrun_warned_at: string | null; auto_stopped_at: string | null; steps: { id: string; elapsed_ms: number }[] }

async function freshDb() {
  const db = await PGlite.create()
  for (const file of MIGRATIONS) await db.exec(await readFile(file, 'utf8'))
  await db.exec(`insert into auth.users(id,email) values('${uid}','overrun@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const revision = async () => Number((await db.query<{ data: { revision: number } }>('select public.get_execution_workspace() as data')).rows[0].data.revision)
  const command = async (name: string, payload: Record<string, unknown> = {}) =>
    db.query('select public.change_execution_workspace($1,$2,$3::jsonb)', [await revision(), name, JSON.stringify(payload)])
  const task = async (title: string) => (await db.query<Task>('select * from public.execution_tasks where title=$1', [title])).rows[0]
  const create = async (title: string, target?: number) => {
    await command('create_task', target ? { title, target_minutes: target } : { title })
    return (await task(title)).id
  }
  /** Start the task, then pretend it started at `at`. */
  const startAt = async (id: string, at: number) => {
    await command('start_task', { id })
    await db.query('update public.execution_tasks set running_since=$2, first_started_at=$2 where id=$1', [id, new Date(at).toISOString()])
  }
  const claim = async (at: number) => (await db.query<Row>('select * from public.claim_execution_overrun_batch($1)', [new Date(at).toISOString()])).rows
  const activeId = async () => (await db.query<{ active_id: string | null }>('select active_id from public.execution_workspaces where owner_id=$1', [uid])).rows[0].active_id
  return { db, command, task, create, startAt, claim, revision, activeId }
}

test.describe('방치 타이머 SQL', () => {
  test('90분이 지나면 한 번만 경고한다', async () => {
    const s = await freshDb()
    const now = Date.now()
    const id = await s.create('보고서 쓰기')
    await s.startAt(id, now - 91 * MIN)
    const before = await s.revision()
    const rows = await s.claim(now)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ owner_id: uid, task_id: id, kind: 'overrun', title: '보고서 쓰기', minutes: 91 })
    expect(await s.claim(now)).toHaveLength(0)
    expect(await s.revision()).toBe(before)
    expect((await s.task('보고서 쓰기')).overrun_warned_at).not.toBeNull()
  })

  test('목표 시간이 있으면 1.5배에 경고한다', async () => {
    const s = await freshDb()
    const now = Date.now()
    const id = await s.create('짧은 일', 20)
    await s.startAt(id, now - 29 * MIN)
    expect(await s.claim(now)).toHaveLength(0)
    expect(await s.claim(now + 2 * MIN)).toHaveLength(1)
  })

  test('confirm_then_rewarn', async () => {
    const s = await freshDb()
    const now = Date.now()
    const id = await s.create('계속할 일')
    await s.startAt(id, now - 91 * MIN)
    expect(await s.claim(now)).toHaveLength(1)
    await s.command('confirm_running', { id })
    const confirmed = await s.task('계속할 일')
    expect(confirmed.checked_at).not.toBeNull()
    expect(confirmed.overrun_warned_at).toBeNull()
    expect(await s.claim(now + 89 * MIN)).toHaveLength(0)
    expect(await s.claim(now + 91 * MIN)).toMatchObject([{ kind: 'overrun' }])
  })

  test('경고 30분 뒤 경고 시각까지만 기록하고 멈춘다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 3 * 60 * MIN
    const id = await s.create('긴 집행')
    await s.command('add_step', { id, title: '초안' })
    const step = (await s.task('긴 집행')).steps[0].id
    await s.command('start_step', { id, step_id: step })
    await s.db.query('update public.execution_tasks set running_since=$2, first_started_at=$2, step_started_at=$3 where id=$1',
      [id, new Date(t0).toISOString(), new Date(t0 + 10 * MIN).toISOString()])
    expect(await s.claim(t0 + 91 * MIN)).toMatchObject([{ kind: 'overrun' }])
    expect(await s.claim(t0 + 120 * MIN)).toHaveLength(0)
    const before = await s.revision()
    const rows = await s.claim(t0 + 121 * MIN)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ task_id: id, kind: 'auto_stopped', title: '긴 집행' })
    expect(Number(rows[0].elapsed_ms)).toBe(90 * MIN)
    const stopped = await s.task('긴 집행')
    expect(stopped.running_since).toBeNull()
    expect(stopped.step_started_at).toBeNull()
    expect(Number(stopped.elapsed_ms)).toBe(90 * MIN)
    expect(Number(stopped.steps[0].elapsed_ms)).toBe(80 * MIN)
    expect(new Date(stopped.auto_stopped_at!).getTime()).toBe(t0 + 121 * MIN)
    expect(await s.activeId()).toBeNull()
    expect(await s.revision()).toBe(before + 1)
    const events = await s.db.query("select 1 from public.execution_task_events where task_id=$1 and action='auto_stop'", [id])
    expect(events.rows).toHaveLength(1)
    expect(await s.claim(t0 + 150 * MIN)).toHaveLength(0)
  })

  test('late_cron_records_to_deadline', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 5 * 60 * MIN
    const id = await s.create('잊은 일')
    await s.startAt(id, t0)
    expect(await s.claim(t0 + 180 * MIN)).toMatchObject([{ kind: 'overrun', minutes: 180 }])
    expect(await s.claim(t0 + 209 * MIN)).toHaveLength(0)
    const rows = await s.claim(t0 + 210 * MIN)
    expect(rows).toMatchObject([{ kind: 'auto_stopped' }])
    expect(Number(rows[0].elapsed_ms)).toBe(90 * MIN)
  })

  test('step_start_resets_warning', async () => {
    const s = await freshDb()
    const now = Date.now()
    const id = await s.create('단위 일')
    await s.command('add_step', { id, title: '하나' })
    await s.command('add_step', { id, title: '둘' })
    const [first, second] = (await s.task('단위 일')).steps
    await s.command('start_step', { id, step_id: first.id })
    await s.db.query('update public.execution_tasks set running_since=$2, step_started_at=$2 where id=$1', [id, new Date(now - 91 * MIN).toISOString()])
    expect(await s.claim(now)).toHaveLength(1)
    await s.command('start_step', { id, step_id: second.id })
    const reset = await s.task('단위 일')
    expect(reset.overrun_warned_at).toBeNull()
    expect(reset.checked_at).not.toBeNull()
    expect(await s.claim(now + 31 * MIN)).toHaveLength(0)
    expect((await s.task('단위 일')).running_since).not.toBeNull()
  })

  test('다른 과업을 시작하거나 하루를 마감하면 대상이 아니다', async () => {
    const s = await freshDb()
    const now = Date.now()
    const a = await s.create('첫 과업')
    const b = await s.create('둘째 과업')
    await s.startAt(a, now - 91 * MIN)
    expect(await s.claim(now)).toHaveLength(1)
    await s.command('start_task', { id: b })
    expect(await s.claim(now + 31 * MIN)).toHaveLength(0)
    expect((await s.task('첫 과업')).auto_stopped_at).toBeNull()
    await s.db.query('update public.execution_tasks set running_since=$2 where id=$1', [b, new Date(now - 91 * MIN).toISOString()])
    await s.command('close_day', {})
    expect(await s.claim(now + 60 * MIN)).toHaveLength(0)
  })

  test('no_subscription_still_stops', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 3 * 60 * MIN
    const id = await s.create('구독 없음')
    await s.startAt(id, t0)
    expect((await s.db.query('select 1 from public.execution_push_subscriptions')).rows).toHaveLength(0)
    await s.claim(t0 + 91 * MIN)
    expect(await s.claim(t0 + 121 * MIN)).toMatchObject([{ kind: 'auto_stopped' }])
    expect((await s.task('구독 없음')).auto_stopped_at).not.toBeNull()
  })

  test('dismiss_auto_stop은 안내만 지우고 닫힌 날에도 된다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 3 * 60 * MIN
    const id = await s.create('닫은 날')
    await s.startAt(id, t0)
    await s.claim(t0 + 91 * MIN)
    await s.claim(t0 + 121 * MIN)
    await s.command('close_day', {})
    await s.command('dismiss_auto_stop', { id })
    const task = await s.task('닫은 날')
    expect(task.auto_stopped_at).toBeNull()
    expect(Number(task.elapsed_ms)).toBe(90 * MIN)
  })

  test('자동 정지된 과업을 취소하면 안내도 사라진다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 3 * 60 * MIN
    const id = await s.create('취소할 일')
    await s.startAt(id, t0)
    await s.claim(t0 + 91 * MIN)
    await s.claim(t0 + 121 * MIN)
    expect((await s.task('취소할 일')).auto_stopped_at).not.toBeNull()
    await s.command('cancel_task', { id })
    expect((await s.task('취소할 일')).auto_stopped_at).toBeNull()
  })

  test('경고 뒤 목표 시간을 늘리면 경고가 풀리고 자동 정지되지 않는다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 3 * 60 * MIN
    const id = await s.create('늘린 일')
    await s.startAt(id, t0)
    expect(await s.claim(t0 + 91 * MIN)).toMatchObject([{ kind: 'overrun' }])
    await s.command('edit_task', { id, title: '늘린 일', target_minutes: 600 })
    expect((await s.task('늘린 일')).overrun_warned_at).toBeNull()
    expect(await s.claim(t0 + 121 * MIN)).toHaveLength(0)
    expect((await s.task('늘린 일')).running_since).not.toBeNull()
  })

  test('경고 뒤 마감 시각이 늦어져도 경고 시각을 넘겨 기록하지 않는다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 20 * 60 * MIN
    const id = await s.create('바뀐 목표')
    await s.startAt(id, t0)
    await s.claim(t0 + 95 * MIN)
    // Change the target without the reset trigger, as a cron racing an edit would see it.
    await s.db.exec('alter table public.execution_tasks disable trigger reset_execution_overrun')
    await s.db.query('update public.execution_tasks set target_minutes=600 where id=$1', [id])
    await s.db.exec('alter table public.execution_tasks enable trigger reset_execution_overrun')
    const rows = await s.claim(t0 + 125 * MIN)
    expect(rows).toMatchObject([{ kind: 'auto_stopped' }])
    expect(Number(rows[0].elapsed_ms)).toBe(95 * MIN)
  })

  test('권한을 잃은 사용자는 경고·자동 정지 대상이 아니다', async () => {
    for (const revoke of [
      `update public.app_members set active=false where user_id='${uid}'`,
      "update public.app_modules set enabled=false where module_id='execution-tracker'",
      `update public.app_members set role='member' where user_id='${uid}'`,
    ]) {
      const s = await freshDb()
      const t0 = Date.now() - 3 * 60 * MIN
      const warned = await s.create('경고된 일')
      await s.startAt(warned, t0)
      expect(await s.claim(t0 + 91 * MIN)).toHaveLength(1)
      await s.db.exec(revoke)
      expect(await s.claim(t0 + 121 * MIN), revoke).toHaveLength(0)
      expect((await s.task('경고된 일')).running_since, revoke).not.toBeNull()
      await s.db.query('update public.execution_tasks set overrun_warned_at=null where id=$1', [warned])
      expect(await s.claim(t0 + 122 * MIN), revoke).toHaveLength(0)
    }
  })

  test('confirm_running은 집행 중이 아닌 과업을 거부한다', async () => {
    const s = await freshDb()
    const id = await s.create('대기 중')
    await expect(s.command('confirm_running', { id })).rejects.toMatchObject({ code: '22023' })
  })

  test('일반 사용자는 claim 함수를 실행할 수 없다', async () => {
    const s = await freshDb()
    const { rows } = await s.db.query<{ allowed: boolean }>("select has_function_privilege('authenticated', 'public.claim_execution_overrun_batch(timestamptz)', 'execute') as allowed")
    expect(rows[0].allowed).toBe(false)
  })
})

test.describe('방치 타이머 클라이언트', () => {
  const at = (ms: number) => new Date(ms).toISOString()
  const t0 = Date.parse('2026-12-04T01:00:00Z')

  test('집행 중이 아니면 경고 시각이 없다', () => {
    expect(overrunAt({ running_since: null })).toBeNull()
    expect(overrunAt({})).toBeNull()
  })

  test('기본 90분, 목표가 있으면 1.5배, 확인 시각이 우선', () => {
    expect(overrunAt({ running_since: at(t0) })).toBe(t0 + 90 * MIN)
    expect(overrunAt({ running_since: at(t0), target_minutes: 20 })).toBe(t0 + 30 * MIN)
    expect(overrunAt({ running_since: at(t0), target_minutes: 25 })).toBe(t0 + 38 * MIN)
    expect(overrunAt({ running_since: at(t0), checked_at: at(t0 + 60 * MIN) })).toBe(t0 + 150 * MIN)
  })

  test('경고 시각 경계', () => {
    const session = { running_since: at(t0) }
    expect(isOverrun(session, t0 + 90 * MIN - 1)).toBe(false)
    expect(isOverrun(session, t0 + 90 * MIN)).toBe(true)
    expect(isOverrun({ running_since: null }, t0 + 999 * MIN)).toBe(false)
  })

  test('클라이언트 형식은 새 열이 있든 없든 받아들이고 잘못된 값은 거부한다', () => {
    const owner = 'owner-1'
    const task = { id: 't1', owner_id: owner, title: 'x', next_action: '', original_date: '2026-12-04', scheduled_date: '2026-12-04', status: 'open', completed_at: null, created_at: at(t0) }
    const workspace = (tasks: unknown[]) => ({ today: '2026-12-04', revision: 1, active_id: null, tasks, events: [], routines: [], checks: [], days: [] })
    expect(() => parseWorkspace(workspace([task]), owner)).not.toThrow()
    expect(() => parseWorkspace(workspace([{ ...task, checked_at: null, overrun_warned_at: at(t0), auto_stopped_at: at(t0) }]), owner)).not.toThrow()
    expect(() => parseWorkspace(workspace([{ ...task, auto_stopped_at: 'yesterday' }]), owner)).toThrow()
  })
})

test.describe('방치 타이머 서비스 워커', () => {
  type Shown = { title: string; options: { body: string; tag: string; data: { kind: string } } }
  /** Runs public/execution-reminders-sw.js against a fake service worker scope and returns what it showed. */
  async function push(data: unknown) {
    const listeners: Record<string, (event: unknown) => void> = {}
    const shown: Shown[] = []
    const waits: Promise<unknown>[] = []
    const self = {
      addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener },
      registration: { showNotification: (title: string, options: Shown['options']) => { shown.push({ title, options }); return Promise.resolve() } },
      location: { origin: 'https://example.invalid' },
    }
    runInNewContext(await readFile('public/execution-reminders-sw.js', 'utf8'), { self, URL })
    listeners.push({ data: { json: () => data }, waitUntil: (promise: Promise<unknown>) => waits.push(promise) })
    await Promise.all(waits)
    return shown
  }
  const id = '7b0c2f5e-1111-4222-8333-444455556666'

  test('서비스 워커: 방치 경고 알림', async () => {
    const [shown] = await push({ kind: 'overrun', task_id: id, title: '보고서 쓰기', minutes: 90 })
    expect(shown.title).toBe('익스큐셔너 · 아직 집행 중인가?')
    expect(shown.options.body).toBe('‘보고서 쓰기’를 1시간 30분째 집행 중이에요. 계속하려면 앱에서 확인하세요. 30분 뒤 자동으로 멈춥니다.')
    expect(shown.options.tag).toBe(`execution-overrun-${id}`)
    expect(shown.options.data.kind).toBe('tasks')
    expect((await push({ kind: 'overrun', task_id: id, title: '짧은 일', minutes: 45 }))[0].options.body).toContain('‘짧은 일’을 45분째')
    expect((await push({ kind: 'overrun', task_id: id, title: '긴 일', minutes: 120 }))[0].options.body).toContain('‘긴 일’을 2시간째')
  })

  test('서비스 워커: 자동 정지 알림', async () => {
    const [shown] = await push({ kind: 'auto_stopped', task_id: id, title: '보고서 쓰기', elapsed_ms: 5_412_000 })
    expect(shown.title).toBe('익스큐셔너 · 타이머를 멈췄어요')
    expect(shown.options.body).toBe('‘보고서 쓰기’를 반응이 없어 멈췄어요. 기록된 시간 1:30:12')
    expect(shown.options.tag).toBe(`execution-overrun-${id}`)
  })

  test('서비스 워커: 잘못된 방치 알림은 무시한다', async () => {
    for (const bad of [
      { kind: 'overrun', task_id: id, title: 'x'.repeat(101), minutes: 90 },
      { kind: 'overrun', task_id: id, title: '', minutes: 90 },
      { kind: 'overrun', task_id: id, title: '일', minutes: 0 },
      { kind: 'overrun', title: '일', minutes: 90 },
      { kind: 'auto_stopped', task_id: id, title: '일', elapsed_ms: -1 },
      { kind: 'auto_stopped', task_id: id, title: '일', elapsed_ms: 1.5 },
    ]) expect(await push(bad)).toHaveLength(0)
  })

  test('서비스 워커: 기존 미완료 알림은 그대로', async () => {
    const [shown] = await push({ kind: 'tasks', day: '2026-12-04', count: 2 })
    expect(shown.title).toBe('익스큐셔너 · 미완료 과업')
    expect(shown.options.body).toBe('아직 마치지 않은 과업이 2개 있어요.')
  })
})
