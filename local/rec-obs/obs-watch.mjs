// REC-OBS local runtime: watches OBS through obs-websocket v5 so the broadcast clock starts when OBS goes live,
// not when this server starts. Node 22 built-ins only (global WebSocket, node:crypto).
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const OBS_DEFAULT_PORT = 4455
const OUTPUT_EVENTS = 1 << 6 // EventSubscription.Outputs: StreamStateChanged, RecordStateChanged
const STARTED = 'OBS_WEBSOCKET_OUTPUT_STARTED'
const STOPPED = 'OBS_WEBSOCKET_OUTPUT_STOPPED'

const sha = text => createHash('sha256').update(text).digest('base64')
/** obs-websocket v5 authentication string. */
export function obsAuth(password, salt, challenge) {
  return sha(sha(password + salt) + challenge)
}

/** Where OBS keeps its own WebSocket settings on this computer. */
export function obsSettingsFile(env = process.env, platform = process.platform) {
  const base = platform === 'win32' ? env.APPDATA ?? join(homedir(), 'AppData', 'Roaming')
    : platform === 'darwin' ? join(homedir(), 'Library', 'Application Support') : join(homedir(), '.config')
  return join(base, 'obs-studio', 'plugin_config', 'obs-websocket', 'config.json')
}

/** The password OBS uses now, so the player never types it; null when it cannot be read. It only answers OBS on 127.0.0.1. */
export async function readObsPassword(file = obsSettingsFile()) {
  try {
    const { server_password: password } = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
    return typeof password === 'string' ? password : null
  } catch { return null }
}

/**
 * The broadcast clock: it starts when the first of the stream and the recording starts, keeps its start while either
 * runs, and starts over only after both have stopped. update() returns true when the live state or start changed.
 */
export class LiveClock {
  constructor() {
    this.active = { stream: false, record: false }
    this.since = null
  }

  get live() { return this.active.stream || this.active.record }

  /** durationMs: how long the output has already run (from a status request); 0 for a fresh start event. */
  update(output, active, now = Date.now(), durationMs = 0) {
    const wasLive = this.live
    this.active[output] = Boolean(active)
    if (!this.live) return wasLive
    const start = new Date(now - Math.max(0, Number(durationMs) || 0)).toISOString()
    if (!wasLive || (active && durationMs > 0 && start < this.since)) {
      this.since = start
      return true
    }
    return false
  }

  /** OBS went away: whatever was running has ended. */
  reset() {
    const wasLive = this.live
    this.active = { stream: false, record: false }
    return wasLive
  }
}

/**
 * Connects to OBS and keeps reconnecting (OBS may start after this server). Options: port, password,
 * passwords() (async, the passwords to try in order; replaces password), onChange({ live, since }), onConnected(),
 * log(line), WebSocketImpl, retryMs. When every password is wrong it waits until passwords() returns something else.
 * Returns { stop(), status(), request(type, data) } where status is 'connecting' | 'connected' | 'waiting' | 'auth-failed' | 'stopped'.
 */
export function watchObs({ port = OBS_DEFAULT_PORT, password = '', passwords = async () => [password], onChange = () => {}, onConnected = () => {}, log = () => {}, WebSocketImpl = globalThis.WebSocket, retryMs = 10_000, now = () => Date.now() } = {}) {
  const clock = new LiveClock()
  const pending = new Map()
  let requests = 0
  let candidates = [], attempt = 0
  let socket = null, timer = null, state = 'connecting', stopped = false, everConnected = false
  // The first known state is always reported, even "not live": the window may have been closed mid-broadcast last time,
  // and MIG DOT would keep showing that broadcast as running.
  let reported = false
  const changed = () => { reported = true; onChange({ live: clock.live, since: clock.since }) }

  /** Sends one request to the connected OBS; resolves with its response data. */
  function request(requestType, requestData = {}) {
    return new Promise((resolve, reject) => {
      if (state !== 'connected' || !socket) return reject(new Error('OBS에 연결되어 있지 않습니다.'))
      const requestId = `request-${++requests}`
      const timeout = setTimeout(() => { pending.delete(requestId); reject(new Error(`${requestType} 응답이 없습니다.`)) }, 6000)
      pending.set(requestId, { resolve, reject, timeout })
      socket.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }))
    })
  }
  function dropPending() {
    for (const { reject, timeout } of pending.values()) { clearTimeout(timeout); reject(new Error('OBS 연결이 끊겼습니다.')) }
    pending.clear()
  }

  function schedule() {
    if (stopped) return
    state = 'waiting'
    timer = setTimeout(connect, retryMs)
  }

  /** Every password was refused: asking OBS again only helps once they change. */
  async function awaitPassword() {
    const next = await passwords()
    if (stopped) return
    if (JSON.stringify(next) !== JSON.stringify(candidates)) void connect()
    else timer = setTimeout(awaitPassword, retryMs)
  }

  async function connect() {
    if (stopped) return
    state = 'connecting'
    candidates = await passwords()
    attempt = 0
    if (!stopped) open()
  }

  function open() {
    let sock
    try { sock = new WebSocketImpl(`ws://127.0.0.1:${port}`, 'obswebsocket.json') } catch { schedule(); return }
    socket = sock
    const waiting = new Set(['stream', 'record'])
    const send = (op, d) => sock.send(JSON.stringify({ op, d }))
    sock.onmessage = event => {
      let message
      try { message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)) } catch { return }
      const { op, d = {} } = message
      if (op === 0) {
        const identify = { rpcVersion: 1, eventSubscriptions: OUTPUT_EVENTS }
        if (d.authentication) identify.authentication = obsAuth(candidates[attempt] ?? '', d.authentication.salt, d.authentication.challenge)
        send(1, identify)
      } else if (op === 2) {
        state = 'connected'
        if (!everConnected) log('[OBS] 연결했습니다. 송출이나 녹화를 시작하면 방송 시계가 0부터 셉니다.')
        everConnected = true
        send(6, { requestType: 'GetStreamStatus', requestId: 'stream' })
        send(6, { requestType: 'GetRecordStatus', requestId: 'record' })
        onConnected()
      } else if (op === 7 && pending.has(d.requestId)) {
        const { resolve, reject, timeout } = pending.get(d.requestId)
        pending.delete(d.requestId)
        clearTimeout(timeout)
        if (d.requestStatus?.result) resolve(d.responseData ?? {})
        else reject(new Error(`${d.requestType}: ${d.requestStatus?.comment || d.requestStatus?.code}`))
      } else if (op === 7 && (d.requestId === 'stream' || d.requestId === 'record')) {
        waiting.delete(d.requestId)
        const data = d.requestStatus?.result ? d.responseData ?? {} : null
        if (data && clock.update(d.requestId, data.outputActive, now(), data.outputActive ? data.outputDuration : 0)) changed()
        else if (!waiting.size && !reported) changed()
      } else if (op === 5 && (d.eventType === 'StreamStateChanged' || d.eventType === 'RecordStateChanged')) {
        const state = d.eventData?.outputState
        if (state !== STARTED && state !== STOPPED) return
        const output = d.eventType === 'StreamStateChanged' ? 'stream' : 'record'
        if (clock.update(output, state === STARTED, now())) {
          if (clock.live) log(`[OBS] ${output === 'stream' ? '송출' : '녹화'} 시작 — 방송 시계를 0부터 셉니다.`)
          changed()
        }
      }
    }
    sock.onclose = event => {
      if (socket !== sock) return
      socket = null
      dropPending()
      if (event?.code === 4009 && !stopped) {
        if (++attempt < candidates.length) return open()
        state = 'auth-failed'
        if (clock.reset() || !reported) changed()
        log('[OBS] 비밀번호가 맞지 않아 OBS와 연결하지 못했습니다. OBS의 도구 → WebSocket 서버 설정에서 비밀번호를 새로 만들고 적용하면 자동으로 다시 연결합니다.')
        timer = setTimeout(awaitPassword, retryMs)
        return
      }
      if (clock.reset() || (!reported && !stopped)) changed()
      schedule()
    }
    sock.onerror = () => {}
  }

  void connect()
  return {
    status: () => state,
    clock,
    request,
    stop() {
      stopped = true
      state = 'stopped'
      clearTimeout(timer)
      dropPending()
      try { socket?.close() } catch { /* already closed */ }
      socket = null
    },
  }
}
