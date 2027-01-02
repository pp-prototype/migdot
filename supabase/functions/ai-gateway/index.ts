// The only place that holds the Anthropic key. Two callers:
//   a signed-in browser: { job, input } → { answer }
//   the scheduler (x-ai-cron-secret): sends the overnight queue as a Batch and collects finished ones
// config.toml turns the platform's JWT check off because the scheduler has no JWT; get_app_access checks the browser's.
import Anthropic from '@anthropic-ai/sdk'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0'
import { createHash, timingSafeEqual } from 'node:crypto'
import { billOf, buildParams, canFallBack, outcomeOf, worstCase, type Bill, type Reply } from '../_shared/ai/core.ts'
import { findJob } from '../_shared/ai/jobs.ts'
import { POSTCARD_JOB } from '../_shared/ai/stilla.ts'
import { seoulDay, writingInput, type PenpalWorkspace } from '../_shared/penpal.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY')
const AI_CRON_SECRET = Deno.env.get('AI_CRON_SECRET')
/** The hour in Seoul from which today's postcards are written ahead. */
const PREPARE_HOUR = Number(Deno.env.get('STILLA_PREPARE_HOUR') ?? 3)
const MAX_BODY = 40_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors })

function fromScheduler(request: Request) {
  const encoder = new TextEncoder()
  const supplied = encoder.encode(request.headers.get('x-ai-cron-secret') ?? '')
  const expected = encoder.encode(AI_CRON_SECRET ?? '')
  return expected.length > 0 && supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

// No automatic retries: a call that timed out may already be billed, and a second one would exceed what was reserved.
// (Deno's own fetch may still resend once when a reused connection drops; the Console spend limit covers that.)
const claude = () => new Anthropic({ apiKey: ANTHROPIC_API_KEY, timeout: 100_000, maxRetries: 0 })
/** Anthropic answered with an error, so nothing was billed. A timeout or a lost connection tells us nothing. */
const notBilled = (error: unknown) => error instanceof Anthropic.APIError && typeof error.status === 'number'
const logFailure = (what: string, error: unknown) =>
  console.error(what, error instanceof Anthropic.APIError ? `${error.status ?? 'no response'} ${error.type ?? ''}` : (error as { code?: string })?.code ?? 'unknown')

async function call<T>(db: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw error
  return data as T
}
const claim = (db: SupabaseClient, owner: string, module: string | null, job: string, model: string, reserve: number) =>
  call<{ id?: string; blocked?: string }>(db, 'claim_ai_call', { target_owner: owner, target_module: module, call_job: job, call_model: model, reserve_micros: reserve })
const finish = (db: SupabaseClient, id: string, status: string, model: string | null, bill: Bill | null, free = false) =>
  call(db, 'finish_ai_call', {
    target_call: id, new_status: status, served_model: model, real_micros: bill ? bill.micros : free ? 0 : null,
    tokens_in: bill?.input ?? null, tokens_out: bill?.output ?? null, tokens_read: bill?.read ?? null, tokens_write: bill?.write ?? null,
  }).catch(error => logFailure('AI ledger update failed', error))

const BLOCKED: Record<string, number> = { pending: 409, off: 503, 'no-grant': 403, 'daily-limit': 429, 'monthly-limit': 429 }

async function answerNow(request: Request, db: SupabaseClient) {
  const authorization = request.headers.get('Authorization')
  if (!authorization) return reply(401, { error: 'auth' })
  const asUser = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } })
  const { data: access, error } = await asUser.rpc('get_app_access')
  if (error || !access?.approved) return reply(403, { error: 'no-grant' })

  const text = await request.text()
  let body: { job?: unknown; input?: unknown } | null = null
  try { if (text.length <= MAX_BODY) body = JSON.parse(text) } catch { /* answered below */ }
  const job = findJob(body?.job)
  const input = job?.read(body?.input)
  if (!job || !input) return reply(400, { error: 'bad-request' })

  const params = buildParams(job, input)
  const geukgi = job.module === 'hangjeok'
  const claimed = geukgi
    ? await call<{ id?: string; blocked?: string; answer?: unknown }>(db, 'claim_geukgi_ai', {
      target_owner: access.user_id, call_job: body!.job, call_model: params.model, reserve_micros: worstCase(params),
      input_digest: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
    })
    : await claim(db, access.user_id, job.module, body!.job as string, params.model, worstCase(params))
  if ('answer' in claimed && claimed.answer) return reply(200, { answer: claimed.answer })
  if (!claimed.id) return reply(BLOCKED[claimed.blocked ?? ''] ?? 503, { error: claimed.blocked ?? 'off' })

  let message: Reply
  try {
    message = canFallBack(params.model)
      ? await claude().beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await claude().messages.create(params)
  } catch (failure) {
    logFailure('Anthropic call failed', failure)
    await finish(db, claimed.id, 'failed', null, null, notBilled(failure))
    return reply(502, { error: 'upstream' })
  }
  const outcome = outcomeOf(job, message)
  if (geukgi && outcome.status === 'done') {
    await call(db, 'cache_geukgi_ai', { target_call: claimed.id, result: outcome.answer })
      .catch(error => logFailure('AI cache update failed', error))
  }
  await finish(db, claimed.id, outcome.status, message.model, billOf(message))
  if (outcome.status === 'done') return reply(200, { answer: outcome.answer })
  console.error('AI answer unusable', body!.job, outcome.reason)
  return outcome.status === 'refused' ? reply(422, { error: 'refused' }) : reply(502, { error: 'unusable' })
}

type Queued = { id: string; owner_id: string; module_id: string | null; job: string; input: unknown }
type Open = { id: string; call_id: string; batch_id: string; job: string }
const mark = (db: SupabaseClient, item: string, status: string, more: { new_call?: string; new_batch?: string; new_answer?: unknown; new_reason?: string } = {}) =>
  call(db, 'mark_ai_queue', { target_item: item, new_status: status, ...more })

async function collect(db: SupabaseClient, tally: Record<string, number>) {
  const open = await call<Open[]>(db, 'open_ai_queue')
  for (const batch of new Set(open.map(item => item.batch_id))) {
    const waiting = new Map(open.filter(item => item.batch_id === batch).map(item => [item.id, item]))
    try {
      if ((await claude().messages.batches.retrieve(batch)).processing_status !== 'ended') { tally.waiting += waiting.size; continue }
      for await (const { custom_id, result } of await claude().messages.batches.results(batch)) {
        const item = waiting.get(custom_id)
        if (!item) continue
        waiting.delete(custom_id)
        const job = findJob(item.job)
        if (result.type !== 'succeeded') {
          await finish(db, item.call_id, 'failed', null, null, true)
          await mark(db, item.id, 'failed', { new_reason: result.type })
          tally.failed++
          continue
        }
        const outcome = job ? outcomeOf(job, result.message) : { status: 'failed' as const, reason: 'unknown-job' }
        await finish(db, item.call_id, outcome.status, result.message.model, billOf(result.message, true))
        await mark(db, item.id, outcome.status, outcome.status === 'done' ? { new_answer: outcome.answer } : { new_reason: outcome.reason })
        tally[outcome.status]++
      }
      // Ended, yet no result for these: close them, or they would be asked about forever.
      for (const item of waiting.values()) { await mark(db, item.id, 'failed', { new_reason: 'no-result' }); tally.failed++ }
    } catch (failure) { logFailure('Batch collection failed', failure); tally.errors++ }
  }
}

/** Before the morning: today's postcard for everyone who has read their last one. Whoever opens the app first gets one written on the spot. */
async function prepare(db: SupabaseClient, now: number, tally: Record<string, number>) {
  if (new Date(now + 9 * 3_600_000).getUTCHours() < PREPARE_HOUR) return
  try {
    const day = seoulDay(now)
    for (const { owner_id, workspace } of await call<{ owner_id: string; workspace: PenpalWorkspace }[]>(db, 'stilla_due', { target_day: day })) {
      const input = writingInput(workspace, now)
      if (input) await call(db, 'queue_ai_job', { target_owner: owner_id, target_module: 'stilla', queue_job: POSTCARD_JOB, queue_input: input, target_day: day })
    }
  } catch (failure) { logFailure('Preparing postcards failed', failure); tally.errors++ }
}

async function send(db: SupabaseClient, tally: Record<string, number>) {
  const requests: { item: Queued; callId: string; params: ReturnType<typeof buildParams> }[] = []
  for (const item of await call<Queued[]>(db, 'claim_ai_queue')) {
    const job = findJob(item.job)
    const input = job?.read(item.input)
    if (!job || !input || job.module === 'hangjeok' || job.module !== item.module_id) { await mark(db, item.id, 'failed', { new_reason: 'bad-request' }); tally.failed++; continue }
    const params = buildParams(job, input)
    const claimed = await claim(db, item.owner_id, job.module, item.job, params.model, worstCase(params, true))
    if (!claimed.id) { await mark(db, item.id, 'failed', { new_reason: claimed.blocked }); tally.failed++; continue }
    requests.push({ item, callId: claimed.id, params })
  }
  if (!requests.length) return
  try {
    const batch = await claude().messages.batches.create({ requests: requests.map(({ item, params }) => ({ custom_id: item.id, params })) })
    for (const { item, callId } of requests) await mark(db, item.id, 'sent', { new_call: callId, new_batch: batch.id })
    tally.sent += requests.length
  } catch (failure) {
    logFailure('Batch send failed', failure)
    tally.errors++
    // Refused outright: close them for free. Otherwise the batch may exist; claim_ai_queue gives these up after an hour.
    if (notBilled(failure)) for (const { item, callId } of requests) {
      await finish(db, callId, 'failed', null, null, true)
      await mark(db, item.id, 'failed', { new_reason: 'upstream' })
    }
  }
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'POST') return reply(405, { error: 'method' })
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY || !ANTHROPIC_API_KEY) return reply(503, { error: 'not-configured' })
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    if (!request.headers.has('x-ai-cron-secret')) return await answerNow(request, db)
    if (!fromScheduler(request)) return reply(401, { error: 'auth' })
    const tally = { sent: 0, waiting: 0, done: 0, refused: 0, failed: 0, errors: 0 }
    await collect(db, tally)
    await prepare(db, Date.now(), tally)
    await send(db, tally)
    return reply(tally.errors ? 500 : 200, tally)
  } catch (failure) {
    logFailure('AI gateway failed', failure)
    return reply(500, { error: 'server' })
  }
})
