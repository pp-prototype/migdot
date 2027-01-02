// Runs the real ai-gateway function in Deno against the real migration (PGlite) and a stand-in for Anthropic.
// Nothing leaves this computer and no key is used. Needs Deno on PATH, or its path in DENO.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import console from 'node:console'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'
import { URL, fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { sampleAnswer, sampleWorkspace } from '../src/modules/stilla/samples.ts'

const file = path => new URL(`../${path}`, import.meta.url)
const OWNER = 'e8000000-0000-4000-8000-000000000001', MEMBER = 'e8000000-0000-4000-8000-000000000002'
const db = await PGlite.create()
for (const path of ['tests/bootstrap.sql', 'migrations/202611170001_common_auth_access.sql']) await db.exec((await readFile(file(`supabase/${path}`), 'utf8')).replace(/^\\.*$/gm, ''))
// Same body as in 202612130004_today_push.sql, without the push tables around it.
const push = await readFile(file('supabase/migrations/202612130004_today_push.sql'), 'utf8')
await db.exec(push.match(/create or replace function app_private\.user_can_access[\s\S]*?\$\$;/)[0])
for (const name of ['202612260001_ai_gateway', '202701020001_geukgi_ai_budget', '202611260002_stilla_workspace', '202612260002_stilla_penpal']) await db.exec(await readFile(file(`supabase/migrations/${name}.sql`), 'utf8'))
await db.exec(`insert into auth.users(id, email) values ('${OWNER}', 'o@example.invalid'), ('${MEMBER}', 'm@example.invalid');
  insert into public.app_members(user_id, role) values ('${OWNER}', 'owner'), ('${MEMBER}', 'member');`)

const readBody = async request => { let text = ''; for await (const part of request) text += part; return text ? JSON.parse(text) : {} }
const listen = async handler => {
  const server = createServer((request, response) => handler(request, response).catch(error => { response.statusCode = 500; response.end(JSON.stringify({ message: String(error), code: 'X' })) }))
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return { server, url: `http://127.0.0.1:${server.address().port}` }
}
const json = (response, status, body) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)) }

// Supabase: every database call the function makes is an RPC, run here as the role the key stands for.
const supabase = await listen(async (request, response) => {
  const name = request.url.match(/^\/rest\/v1\/rpc\/(\w+)/)[1], args = await readBody(request)
  const token = request.headers.authorization.replace('Bearer ', '')
  const role = token === 'service' ? 'service_role' : 'authenticated'
  const keys = Object.keys(args)
  try {
    const rows = await db.transaction(async tx => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [role === 'authenticated' ? token : ''])
      await tx.exec(`set local role ${role}`)
      const values = keys.map(key => args[key] !== null && typeof args[key] === 'object' ? JSON.stringify(args[key]) : args[key])
      return (await tx.query(`select * from public.${name}(${keys.map((key, index) => `${key} => $${index + 1}`).join(', ')})`, values)).rows
    })
    const scalar = !['claim_ai_queue', 'open_ai_queue', 'stilla_due'].includes(name)
    json(response, 200, scalar ? rows[0][name] || null : rows)
  } catch (error) { json(response, 400, { code: error.code, message: error.message }) }
})

let next = () => ({}), seen = [], batches = new Map()
const message = patch => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', stop_sequence: null,
  content: [{ type: 'text', text: '{"reply":"그게 없었다면요?"}' }], usage: { input_tokens: 1000, output_tokens: 100 }, ...patch })
const anthropic = await listen(async (request, response) => {
  const body = await readBody(request)
  // Deno's fetch resends by itself when a reused connection drops. Fresh ones show what our own code does.
  response.setHeader('connection', 'close')
  seen.push({ url: request.url, headers: request.headers, body })
  const batch = request.url.match(/^\/v1\/messages\/batches\/(\w+)(\/results)?/)
  if (batch?.[2]) { response.writeHead(200, { 'content-type': 'application/x-jsonl' }); return response.end(batches.get(batch[1]).results.map(row => JSON.stringify(row)).join('\n')) }
  if (batch) return json(response, 200, { id: batch[1], processing_status: batches.get(batch[1]).status, results_url: `${anthropic.url}/v1/messages/batches/${batch[1]}/results` })
  const { status = 200, drop, ...rest } = next(body)
  if (drop) return request.socket.destroy()
  json(response, status, status === 200 ? rest : { type: 'error', error: { type: 'overloaded_error', message: 'x' } })
})

const port = 20000 + process.pid % 20000
const deno = spawn(process.env.DENO ?? 'deno', ['run', '--check', '--allow-net', '--allow-env', '--config', fileURLToPath(file('supabase/functions/ai-gateway/deno.json')), fileURLToPath(file('supabase/functions/ai-gateway/index.ts'))], {
  stdio: ['ignore', 'ignore', 'pipe'],
  env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}`, SUPABASE_URL: supabase.url, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: anthropic.url, AI_CRON_SECRET: 'cron', STILLA_PREPARE_HOUR: '0' },
})
let log = '', exited = false
deno.stderr.on('data', part => { log += part })
deno.on('error', error => { log += error.message; exited = true })
deno.on('exit', () => { exited = true })

const post = async (headers, body) => {
  const response = await globalThis.fetch(`http://127.0.0.1:${port}`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) })
  return [response.status, await response.json()]
}
const as = user => ({ Authorization: `Bearer ${user}` })
const cron = { 'x-ai-cron-secret': 'cron' }
const ask = { job: 'voice-check', input: { voice: 'lunar-professor', line: '재미있었어요.' } }
const lastCall = async () => (await db.query('select status, model, cost_micros::int as cost from public.ai_calls order by created_at desc limit 1')).rows[0]

try {
  for (let tries = 0; ; tries++) {
    if (exited || tries > 240) throw new Error(`the function did not start:\n${log}`)
    try { await globalThis.fetch(`http://127.0.0.1:${port}`); break } catch { await sleep(250) }
  }

  // Who may ask
  assert.deepEqual(await post({}, ask), [401, { error: 'auth' }])
  assert.deepEqual(await post(as('not-a-user'), ask), [403, { error: 'no-grant' }])
  assert.deepEqual(await post(as(MEMBER), ask), [403, { error: 'no-grant' }])
  assert.deepEqual(await post({ 'x-ai-cron-secret': 'nope' }, {}), [401, { error: 'auth' }])
  for (const bad of ['{', { job: 'nope' }, { ...ask, input: {} }, 'x'.repeat(50_000)]) assert.deepEqual(await post(as(OWNER), bad), [400, { error: 'bad-request' }])
  assert.equal(seen.length, 0, 'nothing reached Anthropic yet')

  // A good answer, billed at its real cost
  next = () => message()
  assert.deepEqual(await post(as(OWNER), ask), [200, { answer: { reply: '그게 없었다면요?' } }])
  assert.deepEqual(await lastCall(), { status: 'done', model: 'claude-opus-5-6', cost: 6000 })
  assert.equal(seen[0].headers.authorization, 'Bearer test-key')
  assert.equal(seen[0].headers['anthropic-beta'], 'server-side-fallback-2026-07-01')
  assert.equal(seen[0].body.fallbacks, 'default')

  // Refused, cut short, overloaded, lost
  next = () => message({ stop_reason: 'refusal', content: [] })
  assert.deepEqual(await post(as(OWNER), ask), [422, { error: 'refused' }])
  next = () => message({ stop_reason: 'max_tokens' })
  assert.deepEqual(await post(as(OWNER), ask), [502, { error: 'unusable' }])
  assert.equal((await lastCall()).cost, 6000, 'an unusable answer is still paid for')
  next = () => ({ status: 529 })
  assert.deepEqual(await post(as(OWNER), ask), [502, { error: 'upstream' }])
  assert.deepEqual((await lastCall()).cost, 0, 'an error is free')
  const before = seen.length
  next = () => ({ drop: true })
  assert.deepEqual(await post(as(OWNER), ask), [502, { error: 'upstream' }])
  assert.ok((await lastCall()).cost > 6000, 'a lost call keeps its reservation')
  assert.equal(seen.length, before + 1, 'never retried by itself')

  // Overnight queue: send, wait, collect
  const queue = (day, input) => db.query(`select public.queue_ai_job($1, null, 'voice-check', $2, (now() at time zone 'Asia/Seoul')::date + $3::int) as id`, [OWNER, JSON.stringify(input), day]).then(result => result.rows[0].id)
  const ids = [await queue(0, ask.input), await queue(1, ask.input), await queue(2, ask.input)], broken = await queue(3, {})
  next = () => ({ id: 'batch1', processing_status: 'in_progress' })
  assert.deepEqual(await post(cron, {}), [200, { sent: 3, waiting: 0, done: 0, refused: 0, failed: 1, errors: 0 }])
  const sent = seen.at(-1).body.requests
  assert.deepEqual(sent.map(request => request.custom_id).sort(), [...ids].sort())
  assert.ok(sent.every(request => !('fallbacks' in request.params)), 'Batch does not take fallbacks')
  batches.set('batch1', { status: 'in_progress', results: [] })
  assert.equal((await post(cron, {}))[1].waiting, 3)
  // Results come in any order; the third never comes.
  batches.set('batch1', { status: 'ended', results: [{ custom_id: ids[1], result: { type: 'expired' } }, { custom_id: ids[0], result: { type: 'succeeded', message: message() } }] })
  assert.deepEqual(await post(cron, {}), [200, { sent: 0, waiting: 0, done: 1, refused: 0, failed: 2, errors: 0 }])
  assert.deepEqual((await post(cron, {}))[1], { sent: 0, waiting: 0, done: 0, refused: 0, failed: 0, errors: 0 })
  const rows = (await db.query('select q.id, q.status, q.reason, q.answer, c.cost_micros::int as cost from public.ai_queue q left join public.ai_calls c on c.id = q.call_id')).rows
  const row = id => rows.find(item => item.id === id)
  assert.deepEqual(row(ids[0]), { id: ids[0], status: 'done', reason: null, answer: { reply: '그게 없었다면요?' }, cost: 3000 })
  assert.deepEqual([row(ids[1]).reason, row(ids[1]).cost], ['expired', 0])
  assert.equal(row(ids[2]).reason, 'no-result')
  assert.equal(row(broken).reason, 'bad-request')

  // 스틸라: whoever read their last postcard finds today's already written, once
  await db.query('insert into public.stilla_workspaces(owner_id, revision, workspace) values ($1, gen_random_uuid(), $2)', [OWNER, JSON.stringify(sampleWorkspace('waiting', Date.now()))])
  next = () => ({ id: 'batch2', processing_status: 'in_progress' })
  assert.equal((await post(cron, {}))[1].sent, 1)
  const [postcard] = seen.at(-1).body.requests
  assert.ok(JSON.stringify(postcard.params.messages).includes('葉書') && JSON.stringify(postcard.params.system).includes('湊'), 'written from my words, by my friend')
  batches.set('batch2', { status: 'ended', results: [{ custom_id: postcard.custom_id, result: { type: 'succeeded', message: message({ content: [{ type: 'text', text: JSON.stringify(await sampleAnswer('stilla-postcard')) }] }) } }] })
  assert.deepEqual((await post(cron, {}))[1], { sent: 0, waiting: 0, done: 1, refused: 0, failed: 0, errors: 0 })
  const taken = await globalThis.fetch(`${supabase.url}/rest/v1/rpc/take_stilla_postcard`, { method: 'POST', headers: as(OWNER), body: JSON.stringify({ target_day: new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) }) }).then(response => response.json())
  assert.deepEqual(taken, await sampleAnswer('stilla-postcard'))
  assert.equal((await post(cron, {}))[1].sent, 0, 'one a day')

  await db.exec("insert into public.app_modules(module_id) values ('hangjeok') on conflict do nothing")
  const meal = { job: 'hangjeok-meal', input: { jpeg: globalThis.btoa('\xff\xd8\xff\xe0test\xff\xd9') } }
  const answer = { dishes: '달걀', veg: false, protein: true, carb: false }
  next = () => message({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: JSON.stringify(answer) }] })
  const beforeMeal = seen.length
  assert.deepEqual(await post(as(OWNER), meal), [200, { answer }])
  assert.deepEqual(await post(as(OWNER), meal), [200, { answer }])
  assert.deepEqual(await post(as(MEMBER), meal), [403, { error: 'no-grant' }])
  assert.equal(seen.length, beforeMeal + 1)
  const report = { job: 'hangjeok-report', input: { days: 7, meals: 16, planned: 21, reviewed: 2, protein: 2, veg: 1, carb: 2, activeDays: 3, minutes: 60, sets: 4, name: 'private-name' } }
  const coaching = { review: '이번 주에 3일 운동했어요.', next: '다음 식사 기록도 남겨 보세요.' }
  next = () => message({ model: 'claude-haiku-5-5', content: [{ type: 'text', text: JSON.stringify(coaching) }] })
  assert.deepEqual(await post(as(OWNER), report), [200, { answer: coaching }])
  assert.ok(!JSON.stringify(seen.at(-1).body).includes('private-name'))
  assert.deepEqual(await post(as(OWNER), report), [200, { answer: coaching }])
  assert.equal(seen.length, beforeMeal + 2)
  // The budget stops calls before they leave
  const calls = seen.length
  await db.exec('update public.ai_limits set monthly_micros = 0')
  assert.deepEqual(await post(as(OWNER), ask), [429, { error: 'monthly-limit' }])
  await db.exec('update public.ai_limits set monthly_micros = 5000000, daily_calls = 0')
  assert.deepEqual(await post(as(OWNER), ask), [429, { error: 'daily-limit' }])
  await db.exec('update public.ai_limits set enabled = false')
  assert.deepEqual(await post(as(OWNER), ask), [503, { error: 'off' }])
  assert.equal(seen.length, calls)
  assert.ok(!log.includes('재미있었어요') && !log.includes('test-key'), 'logs hold neither the text nor the key')
  console.log('PASS: ai-gateway access, answers, real costs, failures, overnight batch, 스틸라 postcards written ahead and budget stops')
} catch (error) {
  console.error('FAIL:', error.message, '\n--- function log ---\n', log)
  process.exitCode = 1
} finally {
  if (!exited) { const gone = new Promise(done => deno.once('exit', done)); deno.kill(); await gone }
  supabase.server.close(); anthropic.server.close(); supabase.server.closeAllConnections(); anthropic.server.closeAllConnections()
  await db.close()
}
