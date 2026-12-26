import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { STYLES, UsageMeter, fromPlayRecData, parseArgs, toOverlay } from './core.mjs'
import { startServer } from './server.mjs'
import { LayoutSync, applyLayout, layoutDiffers } from './obs-layout.mjs'
import { LiveClock, obsAuth, readObsPassword, watchObs } from './obs-watch.mjs'
import { createHash } from 'node:crypto'
import { DRAWINGS, PALETTES, png } from './state-art.mjs'
import { CANVAS, PRESETS, overlaySettings, transform } from './studio/layout.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(check, timeout = 3000) {
  const end = Date.now() + timeout
  while (Date.now() < end) { if (await check()) return; await wait(20) }
  throw new Error('timed out')
}

describe('core', () => {
  test('converts a database row to overlay values and clamps unexpected input', () => {
    assert.deepEqual(toOverlay({ style: 'mmo', mode: 'retro', broadcast: 'AFK', game: 'g'.repeat(50), goal: 'goal', run: '3', best: '10 F', logo: false, sprite: 'pipa-girl', current: 2, total: 5, notes: 'n' }), {
      style: 'mmo', mode: 'retro', broadcast: 'AFK', game: 'g'.repeat(40), goal: 'goal', run: '3', best: '10 F', logo: 'off', sprite: 'pipa-girl', current: 2, total: 5, notes: 'n', milestones: [], milestoneCount: 0, finale_at: '',
    })
    assert.equal(toOverlay({}).sprite, '', 'no sprite until one is chosen')
    assert.equal(toOverlay({ sprite: '../x' }).sprite, '', 'only catalog-shaped ids')
    assert.equal(toOverlay({ sprite: true }).sprite, '')
    assert.equal(toOverlay({ mode: 'x', broadcast: 'LIVE', current: -1 }).mode, 'wide')
    assert.equal(toOverlay({ broadcast: 'LIVE' }).broadcast, 'PLAYING')
    assert.equal(toOverlay({ current: -1 }).current, '')
    assert.equal(toOverlay(null).game, '')
    assert.equal(toOverlay({ style: 'neon' }).style, 'journal')
  })

  test('passes the latest well-formed milestones to the overlay', () => {
    const at = '2026-12-24T12:00:00Z'
    const many = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, text: `마일스톤 ${i}`, at }))
    const kept = toOverlay({ milestones: many }).milestones
    assert.equal(kept.length, 20, 'only the latest twenty go on air')
    assert.equal(kept.at(-1).text, '마일스톤 24')
    assert.equal(toOverlay({ milestones: many }).milestoneCount, 25, 'the finale counts them all')
    assert.equal(toOverlay({ finale_at: '2026-12-24T13:00:00+00:00' }).finale_at, '2026-12-24T13:00:00+00:00')
    assert.equal(toOverlay({ finale_at: 'soon' }).finale_at, '')
    assert.deepEqual(toOverlay({ milestones: [{ id: 'a', text: '  보스 클리어  ', at }, { id: 'b', text: '   ', at }, { text: 'no id', at }, 'x'] }).milestones,
      [{ id: 'a', text: '보스 클리어', at }])
    assert.deepEqual(toOverlay({ milestones: 'nope' }).milestones, [])
    assert.deepEqual(toOverlay({}).milestones, [])
  })

  test('style list matches the style folders and the database check', async () => {
    const root = new URL('../../public/_rec-obs/styles/', import.meta.url)
    assert.deepEqual((await readdir(root)).sort(), [...STYLES].sort())
    for (const style of STYLES) {
      const files = await readdir(new URL(`${style}/`, root))
      for (const name of ['overlay.html', 'style.css', 'chat.css']) assert.ok(files.includes(name), `${style}/${name}`)
      // The runtime compares this id with /data to reload when the chosen style changes.
      assert.ok((await readFile(new URL(`${style}/overlay.html`, root), 'utf8')).includes(`data-style="${style}"`), `${style} must declare its id`)
    }
    // The newest migration that touches the style check must list exactly STYLES.
    const dir = new URL('../../supabase/migrations/', import.meta.url)
    const latest = (await readdir(dir)).filter(name => /rec_obs.*styles.sql$/.test(name)).sort().at(-1)
    const migration = await readFile(new URL(latest, dir), 'utf8')
    assert.ok(migration.includes(`style in (${STYLES.map(id => `'${id}'`).join(', ')})`), `${latest} must list the same styles as STYLES`)
  })

  test('every style shows the state badge and the BREAK/AFK art made by state-art.mjs', async () => {
    const root = new URL('../../public/_rec-obs/', import.meta.url)
    for (const style of STYLES) {
      const html = await readFile(new URL(`styles/${style}/overlay.html`, root), 'utf8')
      assert.match(html, /class="(?:[\w-]+ )*state-badge"><i><\/i><\w+ data-field="broadcast"/, `${style} needs a state badge`)
      for (const state of Object.keys(DRAWINGS)) {
        assert.ok(html.includes(`class="state-art" data-art="${state}" src="/_rec-obs/state/${style}-${state}.png"`), `${style} needs ${state} art`)
        // The committed PNG must be what the generator draws now; rerun npm run rec-obs:art after changing it.
        const file = await readFile(new URL(`state/${style}-${state}.png`, root))
        assert.deepEqual(file, png(DRAWINGS[state](), PALETTES[style]), `${style}-${state}.png is stale`)
      }
    }
  })

  test('reads PlayREC Studio data.json', () => {
    const data = fromPlayRecData({ mode: 'wide', logo: 'off', game: '거상', current: '196', total: '200' })
    assert.equal(data.logo, 'off')
    assert.equal(data.current, 196)
    assert.equal(data.total, 200)
  })

  test('projects measured traffic to a 4-hour broadcast and a month', () => {
    const meter = new UsageMeter({ startedAt: new Date('2026-12-04T00:00:00Z'), intervalSeconds: 5 })
    meter.record({ ok: true, changed: true, sentBytes: 300, receivedBytes: 1000 })
    meter.record({ ok: true, sentBytes: 300, receivedBytes: 500 })
    meter.record({ ok: false, sentBytes: 300 })
    const snapshot = meter.snapshot(new Date('2026-12-04T00:00:15Z'))
    assert.equal(snapshot.durationSeconds, 15)
    assert.deepEqual([snapshot.requests, snapshot.changed, snapshot.unchanged, snapshot.failures], [3, 1, 1, 1])
    assert.equal(snapshot.projection.broadcastRequests, 2880)
    assert.equal(snapshot.projection.broadcastReceivedBytes, 2880 * 500)
    assert.equal(snapshot.projection.monthReceivedBytes, 2880 * 500 * 30)
  })

  test('parses arguments', () => {
    assert.deepEqual(parseArgs(['--demo', '--port', '9000', '--interval=3']), { demo: true, port: '9000', interval: '3' })
  })
})

describe('studio layout', () => {
  const inside = ([x, y, w, h], [bx, by, bw, bh]) => x >= bx && y >= by && x + w <= bx + bw && y + h <= by + bh
  test('keeps the game area at its ratio and every rect on the canvas', () => {
    assert.equal(PRESETS.retro.game[2] / PRESETS.retro.game[3], 4 / 3)
    assert.ok(Math.abs(PRESETS.wide.game[2] / PRESETS.wide.game[3] - 16 / 9) < 0.01)
    for (const preset of Object.values(PRESETS)) {
      for (const key of ['game', 'chat', 'log', 'chatBox', 'head', 'foot']) assert.ok(inside(preset[key], [0, 0, CANVAS.width, CANVAS.height]), key)
      assert.ok(inside(preset.chat, preset.chatBox), 'chat must sit inside its panel')
    }
  })
  test('builds OBS transforms and overlay settings', () => {
    assert.deepEqual(transform([24, 72, 1248, 936]), { positionX: 24, positionY: 72, rotation: 0, alignment: 5, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0, boundsWidth: 1248, boundsHeight: 936, scaleX: 1, scaleY: 1, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0 })
    assert.equal(overlaySettings('http://127.0.0.1:8765', 'retro', true).url, 'http://127.0.0.1:8765/overlay?mode=retro&chat')
    assert.equal(overlaySettings('http://127.0.0.1:8765', 'wide', false).url, 'http://127.0.0.1:8765/overlay?mode=wide')
  })
})

describe('local server with a fake Supabase', () => {
  let supabase, supabaseUrl, home, calls = [], reply
  before(async () => {
    home = await mkdtemp(join(tmpdir(), 'rec-obs-test-'))
    supabase = createServer((request, response) => {
      let body = ''
      request.on('data', chunk => { body += chunk })
      request.on('end', () => {
        calls.push({ path: request.url, apikey: request.headers.apikey, body: JSON.parse(body) })
        const [status, value] = reply(calls.at(-1))
        response.writeHead(status, { 'content-type': 'application/json' })
        response.end(JSON.stringify(value))
      })
    })
    await new Promise(resolve => supabase.listen(0, '127.0.0.1', resolve))
    supabaseUrl = `http://127.0.0.1:${supabase.address().port}`
  })
  after(async () => {
    supabase.close()
    await rm(home, { recursive: true, force: true })
  })

  const row = { mode: 'retro', broadcast: 'PLAYING', game: '천하제일상 거상', goal: '레벨 200', run: '13', best: '기린 전직', logo: true, current: 196, total: 200, notes: '- 메모' }
  const config = () => ({ supabaseUrl, publishableKey: 'sb_publishable_test', deviceKey: 'recobs_test' })

  test('pulls once, then sends known_updated_at and counts unchanged polls', async () => {
    calls = []
    reply = ({ body }) => body.known_updated_at === '2026-12-04T01:00:00+00:00'
      ? [200, { updated_at: '2026-12-04T01:00:00+00:00', changed: false }]
      : [200, { updated_at: '2026-12-04T01:00:00+00:00', changed: true, overlay: row }]
    const server = await startServer({ port: 0, intervalSeconds: 0.05, home, config: config(), log: () => {} })
    try {
      await until(() => calls.length >= 3)
      assert.equal(calls[0].path, '/rest/v1/rpc/rec_obs_pull')
      assert.equal(calls[0].apikey, 'sb_publishable_test')
      assert.deepEqual(calls[0].body, { device_key: 'recobs_test', known_updated_at: null })
      assert.equal(calls[1].body.known_updated_at, '2026-12-04T01:00:00+00:00')

      const data = await (await fetch(`http://127.0.0.1:${server.port}/data`)).json()
      assert.equal(data.game, '천하제일상 거상')
      assert.equal(data.mode, 'retro')
      assert.equal(data.logo, 'on')

      const status = await (await fetch(`http://127.0.0.1:${server.port}/status`)).json()
      assert.equal(status.app, 'rec-obs')
      assert.equal(status.usage.changed, 1)
      assert.ok(status.usage.unchanged >= 1)
      assert.ok(status.usage.receivedBytes > 0 && status.usage.sentBytes > 0)
    } finally {
      const snapshot = await server.stop()
      const saved = JSON.parse(await readFile(server.usageFile, 'utf8'))
      assert.equal(saved.requests, snapshot.requests)
    }
  })

  test('keeps the last overlay when Supabase fails, and restores it from cache on the next run', async () => {
    calls = []
    reply = () => [503, { message: 'unavailable' }]
    const server = await startServer({ port: 0, intervalSeconds: 0.05, home, config: config(), log: () => {} })
    try {
      await until(() => server.meter.failures >= 2)
      const data = await (await fetch(`http://127.0.0.1:${server.port}/data`)).json()
      assert.equal(data.game, '천하제일상 거상', 'cached overlay must stay on air')
      assert.equal(server.state.source, 'cache')
      assert.match(server.state.lastError, /503/)
    } finally { await server.stop() }
  })

  test('reports an unlinked computer when the key is revoked', async () => {
    reply = () => [200, null]
    const server = await startServer({ port: 0, intervalSeconds: 0.05, home, config: config(), log: () => {} })
    try {
      await until(() => server.state.linked === false)
    } finally { await server.stop() }
  })

  test('serves only overlay assets and refuses writes', async () => {
    const server = await startServer({ port: 0, intervalSeconds: 10, home, demo: true, log: () => {} })
    const base = `http://127.0.0.1:${server.port}`
    try {
      const overlay = await fetch(`${base}/overlay?mode=wide&chat`)
      assert.equal(overlay.status, 200)
      assert.match(await overlay.text(), /data-style="journal"/)
      assert.equal((await fetch(`${base}/_rec-obs/styles/journal/style.css`)).status, 200)
      assert.equal((await fetch(`${base}/_rec-obs/runtime.js`)).headers.get('content-type'), 'text/javascript; charset=utf-8')
      assert.equal((await fetch(`${base}/_rec-obs/state/journal-break.png`)).headers.get('content-type'), 'image/png')
      assert.equal((await fetch(`${base}/_rec-obs/fonts/galmuri/Galmuri11-Bold.woff2`)).headers.get('content-type'), 'font/woff2')
      assert.equal((await fetch(`${base}/_rec-obs/fonts/paperlogy/Paperlogy-8ExtraBold.ttf`)).headers.get('content-type'), 'font/ttf')
      assert.match(await (await fetch(`${base}/chat.css`)).text(), /yt-live-chat/)
      assert.equal((await fetch(`${base}/_rec-obs/..%2F..%2Flocal%2Frec-obs%2Fserver.mjs`)).status, 404)
      assert.equal((await fetch(`${base}/_rec-obs/styles/%2E%2E/%2E%2E/%2E%2E/local/rec-obs/server.mjs`)).status, 404)
      assert.equal((await fetch(`${base}/_rec-obs/styles/.hidden`)).status, 404)
      assert.equal((await fetch(`${base}/_rec-obs/styles`)).status, 404, 'folders are not served')
      assert.equal((await fetch(`${base}/data`, { method: 'POST', body: '{}' })).status, 405)
      assert.match(await (await fetch(`${base}/studio`)).text(), /OBS 자동 배치 Studio/)
      assert.equal((await fetch(`${base}/studio/studio.mjs`)).headers.get('content-type'), 'text/javascript; charset=utf-8')
      assert.equal((await fetch(`${base}/studio/layout.mjs`)).status, 200)
      assert.equal((await fetch(`${base}/studio/..%2Fserver.mjs`)).status, 404)
      const data = await (await fetch(`${base}/data`)).json()
      assert.equal(data.game, 'REC-OBS 체험')
      assert.ok(Date.parse(data.liveSince) <= Date.now(), 'liveSince is the server start time')
    } finally { await server.stop() }
  })

  test('serves the overlay and chat CSS of the chosen style on the same URLs', async () => {
    const server = await startServer({ port: 0, intervalSeconds: 10, home, demo: true, style: 'tape', log: () => {} })
    const base = `http://127.0.0.1:${server.port}`
    try {
      assert.equal((await (await fetch(`${base}/data`)).json()).style, 'tape')
      assert.match(await (await fetch(`${base}/overlay?mode=retro&chat`)).text(), /data-style="tape"/)
      assert.match(await (await fetch(`${base}/chat.css`)).text(), /REC-OBS tape/)
    } finally { await server.stop() }
  })
})

/** A stand-in for OBS: answers Hello/Identify and the two status requests, and can send output events. */
function fakeObs({ password = '', stream = { outputActive: false }, record = { outputActive: false } } = {}) {
  const sockets = []
  class FakeSocket {
    constructor(url, protocol) {
      this.url = url; this.protocol = protocol; this.sent = []
      sockets.push(this)
      setTimeout(() => this.receive(0, password ? { rpcVersion: 1, authentication: { salt: 'salt', challenge: 'challenge' } } : { rpcVersion: 1 }))
    }
    receive(op, d) { this.onmessage?.({ data: JSON.stringify({ op, d }) }) }
    send(text) {
      const { op, d } = JSON.parse(text)
      this.sent.push({ op, d })
      if (op === 1) {
        if (password && d.authentication !== obsAuth(password, 'salt', 'challenge')) return setTimeout(() => this.close(4009))
        setTimeout(() => this.receive(2, { negotiatedRpcVersion: 1 }))
      }
      if (op === 6) setTimeout(() => this.receive(7, { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: true, code: 100 }, responseData: d.requestId === 'stream' ? stream : record }))
    }
    event(eventType, outputState) { this.receive(5, { eventType, eventData: { outputActive: outputState.endsWith('STARTED'), outputState } }) }
    close(code = 1000) { this.onclose?.({ code }) }
  }
  return { FakeSocket, sockets }
}

describe('broadcast clock from OBS', () => {
  test('authenticates the obs-websocket v5 way', () => {
    const sha = text => createHash('sha256').update(text).digest('base64')
    assert.equal(obsAuth('pw', 'salt', 'challenge'), sha(sha('pwsalt') + 'challenge'))
  })

  test('starts when the first output starts, keeps it while either runs, starts over after both stop', () => {
    const clock = new LiveClock()
    const t = Date.parse('2026-12-24T12:00:00Z')
    assert.equal(clock.update('record', true, t), true)
    assert.equal(clock.since, '2026-12-24T12:00:00.000Z')
    assert.equal(clock.update('stream', true, t + 60_000), false, 'streaming after recording keeps the start')
    assert.equal(clock.update('record', false, t + 90_000), false)
    assert.equal(clock.since, '2026-12-24T12:00:00.000Z')
    assert.equal(clock.update('stream', false, t + 120_000), true, 'both stopped')
    assert.equal(clock.update('stream', true, t + 600_000), true, 'a new broadcast')
    assert.equal(clock.since, '2026-12-24T12:10:00.000Z')
    const late = new LiveClock()
    late.update('stream', true, t, 42 * 60_000)
    assert.equal(late.since, '2026-12-24T11:18:00.000Z', 'joining a running stream uses its duration')
  })

  test('follows OBS: a running stream, a new stream without restarting, and a wrong password', async () => {
    const changes = []
    const obs = fakeObs({ password: 'secret', stream: { outputActive: true, outputDuration: 5 * 60_000 } })
    const watcher = watchObs({ password: 'secret', WebSocketImpl: obs.FakeSocket, onChange: change => changes.push(change), retryMs: 10 })
    try {
      await until(() => changes.length === 1)
      assert.equal(watcher.status(), 'connected')
      assert.equal(obs.sockets[0].url, 'ws://127.0.0.1:4455')
      assert.equal(obs.sockets[0].sent[0].d.eventSubscriptions, 64, 'subscribes to output events')
      assert.ok(Math.abs(Date.parse(changes[0].since) - (Date.now() - 5 * 60_000)) < 2000, 'uses the stream duration')

      obs.sockets[0].event('StreamStateChanged', 'OBS_WEBSOCKET_OUTPUT_STOPPED')
      assert.deepEqual(changes.at(-1).live, false)
      obs.sockets[0].event('StreamStateChanged', 'OBS_WEBSOCKET_OUTPUT_STARTING')
      assert.equal(changes.length, 2, 'in-between states are ignored')
      obs.sockets[0].event('StreamStateChanged', 'OBS_WEBSOCKET_OUTPUT_STARTED')
      assert.equal(changes.at(-1).live, true)
      assert.ok(Date.now() - Date.parse(changes.at(-1).since) < 2000, 'a new stream in the same CMD window starts the clock over')

      obs.sockets[0].close(1006)
      assert.equal(changes.at(-1).live, false, 'OBS closing ends the broadcast')
      await until(() => obs.sockets.length === 2 && watcher.status() === 'connected')
    } finally { watcher.stop() }

    const wrong = fakeObs({ password: 'secret' })
    const refused = []
    const failing = watchObs({ password: 'nope', WebSocketImpl: wrong.FakeSocket, onChange: change => refused.push(change), retryMs: 10, log: () => {} })
    try {
      await until(() => failing.status() === 'auth-failed')
      await new Promise(resolve => setTimeout(resolve, 50))
      assert.equal(wrong.sockets.length, 1, 'a wrong password is not retried')
      assert.deepEqual(refused, [{ live: false, since: null }], 'and the last broadcast is not left open')
    } finally { failing.stop() }
  })

  test('reports an idle or missing OBS once, so a broadcast left open by a closed CMD window ends', async () => {
    const changes = []
    const idle = fakeObs()
    const watcher = watchObs({ WebSocketImpl: idle.FakeSocket, onChange: change => changes.push(change), retryMs: 10 })
    try {
      await until(() => changes.length === 1)
      assert.deepEqual(changes[0], { live: false, since: null })
      idle.sockets[0].close(1006)
      await until(() => idle.sockets.length === 2 && watcher.status() === 'connected')
      await new Promise(resolve => setTimeout(resolve, 30))
      assert.equal(changes.length, 1, 'reconnecting to an idle OBS reports nothing new')
    } finally { watcher.stop() }

    const recording = []
    const busy = fakeObs({ record: { outputActive: true, outputDuration: 60_000 } })
    const joined = watchObs({ WebSocketImpl: busy.FakeSocket, onChange: change => recording.push(change), retryMs: 10 })
    try {
      await until(() => recording.length === 1)
      await new Promise(resolve => setTimeout(resolve, 30))
      assert.deepEqual(recording.map(change => change.live), [true], 'a running recording is never reported as ended first')
    } finally { joined.stop() }

    const missing = []
    let tries = 0
    class NoObs { constructor() { tries++; setTimeout(() => this.onclose?.({ code: 1006 })) } send() {} close() {} }
    const waiting = watchObs({ WebSocketImpl: NoObs, onChange: change => missing.push(change), retryMs: 5 })
    try {
      await until(() => tries >= 3)
      assert.deepEqual(missing, [{ live: false, since: null }], 'OBS not running is reported once, not on every retry')
    } finally { waiting.stop() }
  })

  test('the server clock moves to the OBS start, is reported, and the restart marker stays put', async () => {
    let fire
    const calls = []
    const supabase = createServer((request, response) => {
      let body = ''
      request.on('data', chunk => { body += chunk })
      request.on('end', () => {
        calls.push({ path: request.url, body: JSON.parse(body) })
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(request.url.endsWith('rec_obs_pull') ? JSON.stringify({ updated_at: null, overlay: null }) : 'true')
      })
    })
    await new Promise(resolve => supabase.listen(0, '127.0.0.1', resolve))
    const home = await mkdtemp(join(tmpdir(), 'rec-obs-clock-'))
    const server = await startServer({
      port: 0, intervalSeconds: 10, home, log: () => {},
      config: { supabaseUrl: `http://127.0.0.1:${supabase.address().port}`, publishableKey: 'sb_publishable_test', deviceKey: 'recobs_test' },
      obs: { port: 4455, password: '' },
      watchObs: ({ onChange }) => { fire = onChange; return { status: () => 'connected', stop() {} } },
    })
    const base = `http://127.0.0.1:${server.port}`
    try {
      const first = await (await fetch(`${base}/data`)).json()
      assert.equal(first.liveSince, first.serverSince, 'before OBS goes live the clock starts with the server')
      const since = new Date(Date.now() - 42 * 60_000).toISOString()
      fire({ live: true, since })
      const second = await (await fetch(`${base}/data`)).json()
      assert.equal(second.liveSince, since)
      assert.equal(second.serverSince, first.serverSince, 'no reload for a new broadcast')
      await until(() => calls.some(call => call.path.endsWith('rec_obs_report_live')))
      assert.deepEqual(calls.find(call => call.path.endsWith('rec_obs_report_live')).body, { device_key: 'recobs_test', since, active: true })
      fire({ live: false, since })
      await until(() => calls.filter(call => call.path.endsWith('rec_obs_report_live')).length === 2)
      assert.deepEqual(calls.filter(call => call.path.endsWith('rec_obs_report_live')).at(-1).body, { device_key: 'recobs_test', since: null, active: false })
      assert.equal((await (await fetch(`${base}/status`)).json()).clock, 'obs')
    } finally {
      await server.stop()
      supabase.close()
      await rm(home, { recursive: true, force: true })
    }
  })
})

/** An OBS with one live scene: a letterboxed game, the overlay, the chat, a webcam, and a scene without the overlay. */
function sceneObs({ gameBox = {}, gameKind = 'window_capture', current = 'Live', fail } = {}) {
  const calls = []
  const item = (sceneItemId, sourceName, sceneItemTransform) => ({ sceneItemId, sourceName, sceneItemEnabled: true, sceneItemTransform: { boundsType: 'OBS_BOUNDS_NONE', boundsWidth: 0, boundsHeight: 0, cropTop: 0, ...sceneItemTransform } })
  const scenes = {
    Live: [
      item(1, 'Game', { positionX: 210, positionY: 128, width: 1116, height: 837, cropTop: 31, ...gameBox }),
      item(2, 'Cam', { positionX: 1200, positionY: 700, width: 300, height: 200 }),
      item(3, 'Overlay', { positionX: 0, positionY: 0, width: 1920, height: 1080 }),
      item(4, 'Chat', { positionX: 1558, positionY: 694, width: 316, height: 350 }),
    ],
    Second: [
      item(6, 'Game', { positionX: 24, positionY: 128, width: 1488, height: 837 }),
      item(7, 'Overlay 2', { positionX: 0, positionY: 0, width: 1920, height: 1080 }),
    ],
    Other: [item(5, 'Game', { positionX: 0, positionY: 0, width: 1920, height: 1080 })],
  }
  const answers = {
    GetVideoSettings: () => ({ baseWidth: 1920, baseHeight: 1080 }),
    GetInputList: () => ({ inputs: [['Game', gameKind], ['Cam', 'dshow_input'], ['Overlay', 'browser_source'], ['Overlay 2', 'browser_source'], ['Chat', 'browser_source']].map(([inputName, inputKind]) => ({ inputName, inputKind, unversionedInputKind: inputKind })) }),
    GetInputSettings: ({ inputName }) => ({ inputSettings: inputName.startsWith('Overlay') ? { url: 'http://127.0.0.1:8765/overlay?mode=wide&chat' } : { url: 'https://www.youtube.com/live_chat?v=x', width: 316, height: 350 } }),
    GetSceneList: () => ({ currentProgramSceneName: current, scenes: Object.keys(scenes).map(sceneName => ({ sceneName })) }),
    GetSceneItemList: ({ sceneName }) => ({ sceneItems: scenes[sceneName] }),
  }
  const request = async (type, data) => {
    if (answers[type]) return answers[type](data)
    calls.push([type, data])
    if (fail?.(type, data, calls)) throw new Error('refused')
    return {}
  }
  return { request, calls }
}

describe('ratio change moves OBS', () => {
  test('moves the game, chat and overlay of the scenes showing the overlay, and nothing else', async () => {
    const { request, calls } = sceneObs()
    assert.deepEqual(await applyLayout(request, 'retro', 8765), ['Live'])
    const moved = calls.filter(([type]) => type === 'SetSceneItemTransform').map(([, data]) => data)
    assert.deepEqual(moved.map(data => [data.sceneName, data.sceneItemId]), [['Live', 1], ['Live', 4]], 'not the webcam or the other scene')
    const { positionX, positionY, boundsWidth, boundsHeight } = moved[0].sceneItemTransform
    assert.deepEqual([positionX, positionY, boundsWidth, boundsHeight], PRESETS.retro.game)
    assert.ok(!('cropTop' in moved[0].sceneItemTransform), 'a crop the player set stays')
    const settings = calls.filter(([type]) => type === 'SetInputSettings').map(([, data]) => data)
    assert.deepEqual(settings[0].inputSettings, { width: PRESETS.retro.chat[2], height: PRESETS.retro.chat[3] })
    const url = new URL(settings[1].inputSettings.url)
    assert.equal(url.searchParams.get('mode'), 'retro')
    assert.ok(url.searchParams.has('chat'))
  })

  test('cuts the black bars out of a monitor capture in 4:3 and brings the full width back in 16:9', async () => {
    const monitor = { positionX: 24, positionY: 128, width: 1488, height: 837, sourceWidth: 1920, sourceHeight: 1080, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 }
    const cropOf = async (gameBox, mode) => {
      const { request, calls } = sceneObs({ gameKind: 'monitor_capture', gameBox })
      await applyLayout(request, mode, 8765)
      const { cropLeft, cropRight } = calls.find(([type, data]) => type === 'SetSceneItemTransform' && data.sceneItemId === 1)[1].sceneItemTransform
      return [cropLeft, cropRight]
    }
    assert.deepEqual(await cropOf(monitor, 'retro'), [240, 240], '1440x1080 is left, which fills the 4:3 slot')
    assert.deepEqual(await cropOf({ ...monitor, cropLeft: 238, cropRight: 241 }, 'retro'), [undefined, undefined], "the player's own crop stays")
    assert.deepEqual(await cropOf({ ...monitor, cropLeft: 240, cropRight: 240 }, 'wide'), [0, 0])
    assert.deepEqual(await cropOf({ ...monitor, sourceWidth: 800, sourceHeight: 600 }, 'retro'), [undefined, undefined], 'a 4:3 window needs none')
  })

  test('leaves a scene with its own overlay alone, and moves them all when none is on air', async () => {
    assert.deepEqual(await applyLayout(sceneObs({ current: 'Second' }).request, 'retro', 8765), ['Second'])
    assert.deepEqual(await applyLayout(sceneObs({ current: 'Other' }).request, 'retro', 8765), ['Live', 'Second'])
  })

  test('changes nothing when the game cannot be told apart, and puts back a half-done change', async () => {
    const unsure = sceneObs({ gameBox: { positionX: 0, positionY: 0, width: 800, height: 600 } })
    await assert.rejects(applyLayout(unsure.request, 'retro', 8765), /Live.*Studio/)
    assert.equal(unsure.calls.length, 0)
    await assert.rejects(applyLayout(sceneObs().request, 'retro', 9999), /오버레이 브라우저 소스/)

    const broken = sceneObs({ fail: (type, data) => data.inputName === 'Overlay' })
    await assert.rejects(applyLayout(broken.request, 'retro', 8765), /되돌렸습니다/)
    const last = broken.calls.filter(([type, data]) => type === 'SetSceneItemTransform' && data.sceneItemId === 1).at(-1)[1].sceneItemTransform
    assert.deepEqual([last.positionX, last.positionY, last.boundsType], [210, 128, 'OBS_BOUNDS_NONE'])
    assert.ok(!('boundsWidth' in last), 'OBS refuses a zero bounds size')
  })

  test('waits for OBS, applies once, and leaves an unchanged ratio alone', async () => {
    const { request, calls } = sceneObs()
    let obs = 'waiting'
    const kept = []
    const sync = new LayoutSync({ port: () => 8765, request, obsStatus: () => obs, onHandled: mode => { kept.push(mode) } })
    await sync.want('wide')
    assert.equal(sync.state.status, 'idle')
    await sync.want('retro')
    assert.equal(sync.state.status, 'waiting')
    assert.equal(calls.length, 0)
    obs = 'connected'
    await sync.connected()
    assert.equal(sync.state.status, 'applied')
    assert.deepEqual(kept, ['retro'])
    const count = calls.length
    await sync.want('retro')
    await sync.connected()
    assert.equal(calls.length, count, 'a layout moved by hand afterwards is not pulled back')
    obs = 'auth-failed'
    await sync.want('wide')
    assert.equal(sync.state.status, 'failed')
    assert.match(sync.state.message, /자동으로 다시 연결/)
  })

  test('after a restart, moves OBS again only when the scene does not show the kept ratio', async () => {
    const bars = { positionX: 24, positionY: 72, boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsWidth: 1248, boundsHeight: 936, width: 1920, height: 1080, sourceWidth: 1920, sourceHeight: 1080, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 }
    const stale = sceneObs({ gameKind: 'monitor_capture', gameBox: bars })
    assert.equal(await layoutDiffers(stale.request, 'retro', 8765), true)
    assert.ok(stale.calls.every(([type]) => type.startsWith('Get')), 'looking changes nothing')
    const make = (obs, extra) => new LayoutSync({ port: () => 8765, request: obs.request, obsStatus: () => 'connected', ...extra })
    const again = make(stale, { handled: 'retro', verify: true })
    await again.connected()
    assert.equal(again.state.status, 'idle', 'waits for the ratio from MIG DOT')
    await again.want('retro')
    assert.equal(again.state.status, 'applied')

    const done = sceneObs({ gameKind: 'monitor_capture', gameBox: { ...bars, cropLeft: 240, cropRight: 240 } })
    const request = async (type, data) => {
      const result = await done.request(type, data)
      return type === 'GetInputSettings' && data.inputName === 'Overlay' ? { inputSettings: { ...result.inputSettings, url: 'http://127.0.0.1:8765/overlay?mode=retro' } } : result
    }
    const kept = make({ request }, { handled: 'retro', verify: true })
    await kept.want('retro')
    assert.equal(kept.state.status, 'idle')
  })

  test('reads the password OBS uses, falls back to the saved one, and reconnects when it changes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rec-obs-'))
    try {
      const file = join(dir, 'config.json')
      assert.equal(await readObsPassword(file), null)
      await writeFile(file, JSON.stringify({ server_password: 'fresh' }))
      assert.equal(await readObsPassword(file), 'fresh')
    } finally { await rm(dir, { recursive: true, force: true }) }
    let list = ['old', 'secret']
    const fallback = watchObs({ WebSocketImpl: fakeObs({ password: 'secret' }).FakeSocket, retryMs: 20, passwords: async () => list })
    try { await until(() => fallback.status() === 'connected') } finally { fallback.stop() }
    list = ['old']
    const later = watchObs({ WebSocketImpl: fakeObs({ password: 'secret' }).FakeSocket, retryMs: 20, passwords: async () => list })
    try {
      await until(() => later.status() === 'auth-failed')
      list = ['secret']
      await until(() => later.status() === 'connected')
    } finally { later.stop() }
  })

  test('sends requests over the OBS connection it already keeps', async () => {
    const obs = fakeObs()
    const watcher = watchObs({ WebSocketImpl: obs.FakeSocket, retryMs: 1000 })
    try {
      await assert.rejects(watcher.request('GetVideoSettings'))
      await until(() => watcher.status() === 'connected')
      assert.ok(await watcher.request('GetVideoSettings'))
      const lost = watcher.request('GetSceneList')
      obs.sockets[0].close(1006)
      await assert.rejects(lost, /끊겼습니다/)
    } finally { watcher.stop() }
  })
})
