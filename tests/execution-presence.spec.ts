import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { clockMove, STALE_AFTER_MS } from '../src/modules/execution-tracker/presence'

const uid = '44444444-4444-4444-8444-444444444444'
const MIN = 60_000
const MIGRATIONS = ['supabase/tests/bootstrap.sql', 'supabase/migrations/202611170001_common_auth_access.sql', 'supabase/migrations/202611170002_executioner_workspace.sql', 'supabase/migrations/202611220001_execution_routine_goals.sql', 'supabase/migrations/202611220002_execution_habit_coaching.sql', 'supabase/migrations/202611220003_execution_push.sql', 'supabase/migrations/202611270002_habit_ninja_day_independence.sql', 'supabase/migrations/202611270003_execution_task_sessions.sql', 'supabase/migrations/202612040004_execution_overrun_guard.sql', 'supabase/migrations/202612120002_execution_workspace_restore.sql', 'supabase/migrations/202612120003_execution_overrun_fixes.sql', 'supabase/migrations/202612130001_execution_presence.sql']

type Task = { id: string; running_since: string | null; active_step_id: string | null; step_started_at: string | null; held_step_id: string | null; last_seen_at: string | null; elapsed_ms: string | number; steps: { id: string; elapsed_ms: number; completed: boolean }[] }

async function freshDb() {
  const db = await PGlite.create()
  for (const file of MIGRATIONS) await db.exec(await readFile(file, 'utf8'))
  await db.exec(`insert into auth.users(id,email) values('${uid}','presence@example.invalid'); insert into public.app_members(user_id,role) values('${uid}','owner'); select set_config('request.jwt.claim.sub','${uid}',false);`)
  const revision = async () => Number((await db.query<{ data: { revision: number } }>('select public.get_execution_workspace() as data')).rows[0].data.revision)
  const command = async (name: string, payload: Record<string, unknown> = {}) =>
    db.query('select public.change_execution_workspace($1,$2,$3::jsonb)', [await revision(), name, JSON.stringify(payload)])
  const task = async (id: string) => (await db.query<Task>('select * from public.execution_tasks where id=$1', [id])).rows[0]
  const create = async (title: string) => {
    await command('create_task', { title })
    return (await db.query<{ id: string }>('select id from public.execution_tasks where title=$1', [title])).rows[0].id
  }
  const mark = async (id: string, present: boolean, since?: number) =>
    db.query('select public.mark_execution_presence($1,$2,$3)', [id, present, since === undefined ? null : new Date(since).toISOString()])
  const backdate = async (id: string, at: number) =>
    db.query('update public.execution_tasks set running_since=$2, step_started_at=case when step_started_at is null then null else $2::timestamptz end where id=$1', [id, new Date(at).toISOString()])
  const events = async (id: string, action: string) => (await db.query('select 1 from public.execution_task_events where task_id=$1 and action=$2', [id, action])).rows.length
  return { db, command, task, create, mark, backdate, revision, events }
}

test.describe('자리 비움 SQL', () => {
  test('자리를 비운 시각까지만 기록하고 과업은 집중 대상으로 남는다', async () => {
    const s = await freshDb()
    const id = await s.create('보고서')
    await s.command('start_task', { id })
    const now = Date.now()
    await s.backdate(id, now - 20 * MIN)
    const before = await s.revision()
    await s.mark(id, false, now - 5 * MIN)
    const held = await s.task(id)
    expect(held.running_since).toBeNull()
    expect(Number(held.elapsed_ms)).toBeGreaterThanOrEqual(15 * MIN - 1000)
    expect(Number(held.elapsed_ms)).toBeLessThanOrEqual(15 * MIN + 1000)
    const ws = (await s.db.query<{ active_id: string }>('select active_id from public.execution_workspaces')).rows[0]
    expect(ws.active_id).toBe(id)
    expect(await s.revision()).toBe(before)
    expect(await s.events(id, 'hold_clock')).toBe(1)
  })

  test('멈춘 시각은 실행 구간 안으로 자른다', async () => {
    const s = await freshDb()
    const id = await s.create('짧은 일')
    await s.command('start_task', { id })
    await s.backdate(id, Date.now() - 2 * MIN)
    await s.mark(id, false, Date.now() - 60 * MIN)
    expect(Number((await s.task(id)).elapsed_ms)).toBe(0)
  })

  test('돌아오면 다시 흐르고 실행 단위도 이어진다', async () => {
    const s = await freshDb()
    const id = await s.create('단위 있는 일')
    await s.command('add_step', { id, title: '초안' })
    const step = (await s.task(id)).steps[0].id
    await s.command('start_step', { id, step_id: step })
    await s.backdate(id, Date.now() - 10 * MIN)
    await s.mark(id, false)
    const held = await s.task(id)
    expect(held.held_step_id).toBe(step)
    expect(held.active_step_id).toBeNull()
    expect(held.steps[0].elapsed_ms).toBeGreaterThanOrEqual(10 * MIN - 1000)
    await s.mark(id, true)
    const resumed = await s.task(id)
    expect(resumed.running_since).not.toBeNull()
    expect(resumed.active_step_id).toBe(step)
    expect(resumed.step_started_at).not.toBeNull()
    expect(resumed.held_step_id).toBeNull()
    expect(resumed.last_seen_at).not.toBeNull()
    expect(await s.events(id, 'resume_clock')).toBe(1)
  })

  test('멈춘 사이 끝낸 실행 단위는 이어지지 않는다', async () => {
    const s = await freshDb()
    const id = await s.create('끝낸 단위')
    await s.command('add_step', { id, title: '하나' })
    const step = (await s.task(id)).steps[0].id
    await s.command('start_step', { id, step_id: step })
    await s.mark(id, false)
    await s.command('complete_step', { id, step_id: step })
    await s.mark(id, true)
    const resumed = await s.task(id)
    expect(resumed.running_since).not.toBeNull()
    expect(resumed.active_step_id).toBeNull()
  })

  test('실행 중에 present를 보내면 하트비트만 남긴다', async () => {
    const s = await freshDb()
    const id = await s.create('하트비트')
    await s.command('start_task', { id })
    const started = (await s.task(id)).running_since
    await s.mark(id, true)
    const touched = await s.task(id)
    expect(touched.running_since).toEqual(started)
    expect(touched.last_seen_at).not.toBeNull()
    expect(await s.events(id, 'resume_clock')).toBe(0)
  })

  test('다시 시작하면 이전 하트비트를 지운다', async () => {
    const s = await freshDb()
    const id = await s.create('다시 시작')
    await s.command('start_task', { id })
    await s.mark(id, true)
    expect((await s.task(id)).last_seen_at).not.toBeNull()
    await s.command('start_task', { id })
    await s.command('start_task', { id })
    expect((await s.task(id)).last_seen_at).toBeNull()
  })

  test('집중 대상이 아니거나 하루를 마감했으면 아무것도 바꾸지 않는다', async () => {
    const s = await freshDb()
    const a = await s.create('첫째')
    const b = await s.create('둘째')
    await s.command('start_task', { id: a })
    await s.mark(b, true)
    expect((await s.task(b)).running_since).toBeNull()
    await s.command('close_day', {})
    await s.mark(a, true)
    expect((await s.task(a)).running_since).toBeNull()
  })

  test('하트비트가 끊긴 세션은 자동 정지 때 마지막 하트비트까지만 기록한다', async () => {
    const s = await freshDb()
    const t0 = Date.now() - 4 * 60 * MIN
    const id = await s.create('꺼진 창')
    await s.command('start_task', { id })
    await s.db.query('update public.execution_tasks set running_since=$2, first_started_at=$2, last_seen_at=$3 where id=$1',
      [id, new Date(t0).toISOString(), new Date(t0 + 20 * MIN).toISOString()])
    await s.db.query('select * from public.claim_execution_overrun_batch($1)', [new Date(t0 + 91 * MIN).toISOString()])
    const rows = (await s.db.query<{ elapsed_ms: string }>('select * from public.claim_execution_overrun_batch($1)', [new Date(t0 + 121 * MIN).toISOString()])).rows
    expect(Number(rows[0].elapsed_ms)).toBe(20 * MIN + 150_000)
  })
})

test.describe('시계 판단', () => {
  const base = { active: true, running: true, lastSeen: 0 }
  const now = 10 * MIN

  test('창이 열려 있고 자리에 있으면 그대로', () => {
    expect(clockMove({ ...base, lastSeen: now }, { watching: true, away: false, closedHere: false, awaySince: null, now })).toBeNull()
  })
  test('자리를 비우면 비운 시각으로 멈춘다', () => {
    expect(clockMove(base, { watching: true, away: true, closedHere: false, awaySince: now - 3 * MIN, now })).toEqual({ kind: 'hold', at: now - 3 * MIN })
  })
  test('이 탭의 창을 닫으면 지금 멈춘다', () => {
    expect(clockMove({ ...base, lastSeen: now }, { watching: false, away: false, closedHere: true, awaySince: null, now })).toEqual({ kind: 'hold', at: now })
  })
  test('다른 곳에서 보는 중이면 두고, 소식이 끊기면 마지막 하트비트로 멈춘다', () => {
    const input = { watching: false, away: false, closedHere: false, awaySince: null }
    expect(clockMove({ ...base, lastSeen: now - STALE_AFTER_MS + 1 }, { ...input, now })).toBeNull()
    expect(clockMove({ ...base, lastSeen: now - STALE_AFTER_MS - 1 }, { ...input, now })).toEqual({ kind: 'hold', at: now - STALE_AFTER_MS - 1 })
  })
  test('멈춘 과업은 창이 열리고 자리에 있을 때만 다시 흐른다', () => {
    const held = { ...base, running: false }
    expect(clockMove(held, { watching: true, away: false, closedHere: false, awaySince: null, now })).toEqual({ kind: 'resume' })
    expect(clockMove(held, { watching: true, away: true, closedHere: false, awaySince: now, now })).toBeNull()
    expect(clockMove(held, { watching: false, away: false, closedHere: true, awaySince: null, now })).toBeNull()
  })
  test('집중 대상이 없으면 아무것도 하지 않는다', () => {
    expect(clockMove({ ...base, active: false }, { watching: false, away: false, closedHere: true, awaySince: null, now })).toBeNull()
  })
})
