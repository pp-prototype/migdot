import { createClient } from 'npm:@supabase/supabase-js@2.119.0'
import webPush from 'npm:web-push@3.6.7'
import { timingSafeEqual } from 'node:crypto'
import { noticeFor, shiftNotice, type PushContext, type PushKind, type ShiftCall, type Stall } from '../_shared/today-push.ts'

/** One device and one daily notice, claimed by claim_push_batch (202612130004_today_push.sql). */
type Delivery = {
  subscription_id: string
  owner_id: string
  endpoint: string
  p256dh: string
  auth_key: string
  kind: PushKind
  day: string
  modules: string[]
}
type ContextRow = { owner_id: string; open_tasks: number | string; routines_left: number | string; keeper: unknown; wallet: unknown }

type Target = Pick<Delivery, 'subscription_id' | 'owner_id' | 'endpoint' | 'p256dh' | 'auth_key'>
type Overrun = {
  owner_id: string
  task_id: string
  kind: 'overrun' | 'auto_stopped'
  title: string
  minutes: number | null
  elapsed_ms: number | string
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const EXECUTION_PUSH_CRON_SECRET = Deno.env.get('EXECUTION_PUSH_CRON_SECRET')
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT')
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')
const encoder = new TextEncoder()

function authorized(request: Request) {
  if (!EXECUTION_PUSH_CRON_SECRET) return false
  const supplied = encoder.encode(request.headers.get('x-execution-push-secret') ?? '')
  const expected = encoder.encode(EXECUTION_PUSH_CRON_SECRET)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

function isPushEndpoint(endpoint: string) {
  const url = new URL(endpoint)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && (
    url.hostname === 'fcm.googleapis.com' ||
    url.hostname === 'updates.push.services.mozilla.com' ||
    url.hostname === 'push.apple.com' || url.hostname.endsWith('.push.apple.com')
  )
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  if (!authorized(request)) return new Response(null, { status: 401 })
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !VAPID_SUBJECT || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return Response.json({ error: 'Push sender configuration incomplete' }, { status: 503 })
  }
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY }
  try { webPush.setVapidDetails(vapidDetails.subject, vapidDetails.publicKey, vapidDetails.privateKey) }
  catch { return Response.json({ error: 'Invalid VAPID configuration' }, { status: 503 }) }
  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const results = { sent: 0, expired: 0, failed: 0, skipped: 0 }
  const overrunResults = { sent: 0, expired: 0, failed: 0 }

  async function send(target: Target, message: Record<string, unknown>, topic: string) {
    try {
      if (!isPushEndpoint(target.endpoint)) return 'failed'
      const outgoing = webPush.generateRequestDetails({
        endpoint: target.endpoint,
        keys: { p256dh: target.p256dh, auth: target.auth_key },
      }, JSON.stringify(message), {
        vapidDetails,
        TTL: 1800,
        topic,
      })
      const headers = new Headers()
      for (const [name, value] of Object.entries(outgoing.headers)) headers.set(name, String(value))
      // fetch sets Content-Length itself in the Edge runtime.
      headers.delete('Content-Length')
      const response = await fetch(outgoing.endpoint, {
        method: 'POST',
        headers,
        body: outgoing.body,
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      })
      await response.body?.cancel()
      if (response.status === 404 || response.status === 410) {
        const { error } = await db.from('execution_push_subscriptions').delete()
          .eq('id', target.subscription_id).eq('owner_id', target.owner_id)
        if (error) console.error('Expired subscription cleanup failed', error.code)
        return error ? 'failed' : 'expired'
      }
      if (!response.ok) console.error('Push provider rejected delivery', response.status)
      return response.ok ? 'sent' : 'failed'
    } catch {
      console.error('Push delivery failed')
      return 'failed'
    }
  }
  async function sendAll(jobs: (() => Promise<'sent' | 'expired' | 'failed'>)[], tally: Record<'sent' | 'expired' | 'failed', number>) {
    for (let start = 0; start < jobs.length; start += 20) {
      const batch = await Promise.all(jobs.slice(start, start + 20).map(job => job()))
      for (const result of batch) tally[result]++
    }
  }

  // Daily notices at each user's chosen times. A failure here must not block the overrun check.
  let remindersFailed = false
  const reminders = await db.rpc('claim_push_batch')
  if (reminders.error) { console.error('Reminder claim failed', reminders.error.code); remindersFailed = true }
  else if ((reminders.data as Delivery[]).length) {
    const deliveries = reminders.data as Delivery[]
    const contexts = new Map<string, ContextRow>()
    // Claims share one day; group by day anyway in case a batch straddles midnight.
    for (const day of new Set(deliveries.map(delivery => delivery.day))) {
      const owners = [...new Set(deliveries.filter(delivery => delivery.day === day).map(delivery => delivery.owner_id))]
      const { data, error } = await db.rpc('push_context', { owner_ids: owners, target_day: day })
      if (error) { console.error('Reminder context failed', error.code); remindersFailed = true; continue }
      for (const row of data as ContextRow[]) contexts.set(`${day}:${row.owner_id}`, row)
    }
    // Stalled Post-it Learner topics: claiming marks them told, so read them only for owners with that notice due.
    const stalls = new Map<string, Stall[]>()
    for (const day of new Set(deliveries.filter(delivery => delivery.kind === 'postit-stall').map(delivery => delivery.day))) {
      const owners = [...new Set(deliveries.filter(delivery => delivery.kind === 'postit-stall' && delivery.day === day).map(delivery => delivery.owner_id))]
      const { data, error } = await db.rpc('claim_learning_stalls', { owner_ids: owners, target_day: day })
      if (error) { console.error('Stall claim failed', error.code); remindersFailed = true; continue }
      for (const row of data as (Stall & { owner_id: string })[]) {
        const key = `${day}:${row.owner_id}`
        stalls.set(key, [...(stalls.get(key) ?? []), { topic_id: row.topic_id, name: row.name, last_heading: row.last_heading, last_day: row.last_day }])
      }
    }
    // 1일 1극기: the training record, read only for owners with one of its notices due.
    const drills = new Map<string, unknown>()
    const drillOwners = [...new Set(deliveries.filter(delivery => delivery.kind === 'drill-evening' || delivery.kind === 'drill-return').map(delivery => delivery.owner_id))]
    if (drillOwners.length) {
      const { data, error } = await db.rpc('drill_context', { owner_ids: drillOwners })
      if (error) { console.error('Drill context failed', error.code); remindersFailed = true }
      else for (const row of data as { owner_id: string; training: unknown }[]) drills.set(row.owner_id, row.training)
    }
    await sendAll(deliveries.flatMap(delivery => {
      const row = contexts.get(`${delivery.day}:${delivery.owner_id}`)
      if (!row) return []
      const context: PushContext = { modules: delivery.modules, openTasks: Number(row.open_tasks), routinesLeft: Number(row.routines_left), keeper: row.keeper, wallet: row.wallet, stalls: stalls.get(`${delivery.day}:${delivery.owner_id}`), training: drills.get(delivery.owner_id) }
      const notice = noticeFor(delivery.kind, context, delivery.day)
      if (!notice) { results.skipped++; return [] }
      return [() => send(
        { subscription_id: delivery.subscription_id, owner_id: delivery.owner_id, endpoint: delivery.endpoint, p256dh: delivery.p256dh, auth_key: delivery.auth_key },
        { kind: 'notice', ...notice },
        `today-${delivery.kind}`,
      )]
    }), results)
  }

  // Forgotten timers: the claim already changed task state, so it runs even for users without a device.
  const overruns = await db.rpc('claim_execution_overrun_batch')
  let overrunFailed = !!overruns.error
  if (overruns.error) console.error('Overrun claim failed', overruns.error.code)
  else if ((overruns.data as Overrun[]).length) {
    const rows = overruns.data as Overrun[]
    const { data: subscriptions, error } = await db.from('execution_push_subscriptions')
      .select('id, owner_id, endpoint, p256dh, auth_key').in('owner_id', [...new Set(rows.map(row => row.owner_id))])
    if (error) { console.error('Overrun subscription lookup failed', error.code); overrunFailed = true }
    else await sendAll(rows.flatMap(row => (subscriptions as { id: string; owner_id: string; endpoint: string; p256dh: string; auth_key: string }[])
      .filter(subscription => subscription.owner_id === row.owner_id)
      .map(subscription => () => send(
        { subscription_id: subscription.id, owner_id: subscription.owner_id, endpoint: subscription.endpoint, p256dh: subscription.p256dh, auth_key: subscription.auth_key },
        row.kind === 'overrun'
          ? { kind: row.kind, task_id: row.task_id, title: row.title, minutes: row.minutes }
          : { kind: row.kind, task_id: row.task_id, title: row.title, elapsed_ms: Number(row.elapsed_ms) },
        `overrun-${row.task_id.slice(0, 24)}`,
      ))), overrunResults)
  }

  // Parking that ran out, sittings that are over and deadlines never started. The claim records each call before it is sent.
  const shiftResults = { sent: 0, expired: 0, failed: 0 }
  const calls = await db.rpc('claim_execution_shift_batch')
  let shiftFailed = !!calls.error
  if (calls.error) console.error('Shift claim failed', calls.error.code)
  else if ((calls.data as ShiftCall[]).length) {
    const rows = calls.data as ShiftCall[]
    const { data: subscriptions, error } = await db.from('execution_push_subscriptions')
      .select('id, owner_id, endpoint, p256dh, auth_key').in('owner_id', [...new Set(rows.map(row => row.owner_id))])
    if (error) { console.error('Shift subscription lookup failed', error.code); shiftFailed = true }
    else await sendAll(rows.flatMap(row => (subscriptions as { id: string; owner_id: string; endpoint: string; p256dh: string; auth_key: string }[])
      .filter(subscription => subscription.owner_id === row.owner_id)
      .map(subscription => () => send(
        { subscription_id: subscription.id, owner_id: subscription.owner_id, endpoint: subscription.endpoint, p256dh: subscription.p256dh, auth_key: subscription.auth_key },
        { kind: 'notice', ...shiftNotice(row) },
        // Undelivered calls about the same absence collapse into the latest one.
        `${row.kind}-${row.ref.slice(0, 23)}`,
      ))), shiftResults)
  }

  const failed = remindersFailed || overrunFailed || shiftFailed
  return Response.json({ ...results, overrun: overrunResults, shift: shiftResults },
    { status: failed ? 500 : results.failed || overrunResults.failed || shiftResults.failed ? 502 : 200 })
})
