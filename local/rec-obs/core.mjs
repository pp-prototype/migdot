// REC-OBS local runtime: shared pure helpers. Node 22 built-ins only, no npm packages.
import { homedir } from 'node:os'
import { join } from 'node:path'

export const VERSION = '0.1.0'
export const DEFAULT_PORT = 8765
export const DEFAULT_INTERVAL_SECONDS = 5
/** Overlay styles; each has public/_rec-obs/styles/<id>/{overlay.html,style.css,chat.css}. Keep in sync with the DB check. */
export const STYLES = Object.freeze(['journal', 'tape', 'mmo', 'lab', 'rts', 'dot', 'fancy', 'yokai'])

/** Settings, cached overlay and usage logs live outside the repository. */
export function homeDir(env = process.env) {
  if (env.REC_OBS_HOME) return env.REC_OBS_HOME
  return join(env.APPDATA || join(homedir(), '.config'), 'rec-obs')
}

/** Overlay values in the shape overlay.html renders (kept from PlayREC Studio). */
export const EMPTY_OVERLAY = Object.freeze({
  style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: 'on', sprite: '', current: '', total: 0, notes: '',
  milestones: [], milestoneCount: 0, finale_at: '',
})

/** How many of the latest milestones reach the overlay; the whole series stays in MIG DOT. */
export const MILESTONES_ON_AIR = 20

/** Keeps well-formed milestones ({ id, text, at }), oldest first, the latest MILESTONES_ON_AIR only. */
export function toMilestones(value, limit = MILESTONES_ON_AIR) {
  if (!Array.isArray(value)) return []
  return value
    .filter(item => item && typeof item.id === 'string' && typeof item.text === 'string' && item.text.trim() && typeof item.at === 'string')
    .map(item => ({ id: item.id.slice(0, 64), text: item.text.trim().slice(0, 40), at: item.at.slice(0, 40) }))
    .slice(-limit)
}

const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : ''
const count = value => Number.isInteger(value) && value >= 0 ? value : null

/** Converts a rec_obs_overlays row (from rec_obs_pull) to overlay values. */
export function toOverlay(row) {
  if (!row || typeof row !== 'object') return { ...EMPTY_OVERLAY }
  return {
    style: STYLES.includes(row.style) ? row.style : 'journal',
    mode: row.mode === 'retro' ? 'retro' : 'wide',
    broadcast: ['PLAYING', 'BREAK', 'AFK'].includes(row.broadcast) ? row.broadcast : 'PLAYING',
    game: text(row.game, 40), goal: text(row.goal, 65), run: text(row.run, 12), best: text(row.best, 60),
    logo: row.logo === false ? 'off' : 'on',
    sprite: typeof row.sprite === 'string' && /^[a-z0-9-]{1,40}$/.test(row.sprite) ? row.sprite : '',
    current: count(row.current) ?? '', total: count(row.total) ?? 0,
    notes: text(row.notes, 100),
    milestones: toMilestones(row.milestones),
    // The finale's recap counts every milestone, not only the ones sent on air.
    milestoneCount: toMilestones(row.milestones, 300).length,
    finale_at: typeof row.finale_at === 'string' && !Number.isNaN(Date.parse(row.finale_at)) ? row.finale_at.slice(0, 40) : '',
  }
}

/** Accepts a PlayREC Studio data.json object for demo mode. */
export function fromPlayRecData(data) {
  if (!data || typeof data !== 'object') return { ...EMPTY_OVERLAY }
  const number = value => { const parsed = Number(value); return Number.isInteger(parsed) && parsed >= 0 ? parsed : null }
  return toOverlay({ ...data, logo: data.logo !== 'off', current: number(data.current), total: number(data.total) })
}

/** Approximate HTTP/1.1 header size; TLS and TCP overhead are not included. */
export function headerBytes(headers) {
  let bytes = 0
  for (const [name, value] of headers) bytes += Buffer.byteLength(`${name}: ${value}\r\n`)
  return bytes + 2
}

const HOURS_PER_BROADCAST = 4
const BROADCASTS_PER_MONTH = 30

/** Counts Supabase traffic for one server run and projects it to a broadcast and a month. */
export class UsageMeter {
  constructor({ sessionId, startedAt = new Date(), intervalSeconds = DEFAULT_INTERVAL_SECONDS } = {}) {
    this.sessionId = sessionId ?? startedAt.toISOString().replace(/[:.]/g, '-')
    this.startedAt = startedAt
    this.intervalSeconds = intervalSeconds
    this.requests = 0
    this.failures = 0
    this.changed = 0
    this.unchanged = 0
    this.sentBytes = 0
    this.receivedBytes = 0
    this.latencyMs = 0
  }

  record({ ok, changed = false, sentBytes = 0, receivedBytes = 0, ms = 0 }) {
    this.requests += 1
    if (!ok) this.failures += 1
    else if (changed) this.changed += 1
    else this.unchanged += 1
    this.sentBytes += sentBytes
    this.receivedBytes += receivedBytes
    this.latencyMs += ms
  }

  snapshot(now = new Date()) {
    const durationSeconds = Math.max(0, Math.round((now - this.startedAt) / 1000))
    const perRequestReceived = this.requests ? this.receivedBytes / this.requests : 0
    const perRequestSent = this.requests ? this.sentBytes / this.requests : 0
    const broadcastRequests = Math.round(HOURS_PER_BROADCAST * 3600 / this.intervalSeconds)
    return {
      app: 'rec-obs', version: VERSION, sessionId: this.sessionId,
      startedAt: this.startedAt.toISOString(), updatedAt: now.toISOString(), durationSeconds,
      intervalSeconds: this.intervalSeconds,
      requests: this.requests, failures: this.failures, changed: this.changed, unchanged: this.unchanged,
      sentBytes: this.sentBytes, receivedBytes: this.receivedBytes,
      averageLatencyMs: this.requests ? Math.round(this.latencyMs / this.requests) : 0,
      // Based on the measured average response, so it only means something after a few requests.
      projection: {
        hoursPerBroadcast: HOURS_PER_BROADCAST, broadcastsPerMonth: BROADCASTS_PER_MONTH,
        broadcastRequests,
        broadcastReceivedBytes: Math.round(broadcastRequests * perRequestReceived),
        broadcastSentBytes: Math.round(broadcastRequests * perRequestSent),
        monthReceivedBytes: Math.round(broadcastRequests * perRequestReceived * BROADCASTS_PER_MONTH),
      },
    }
  }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

export function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60
  return h ? `${h}시간 ${m}분` : m ? `${m}분 ${s}초` : `${s}초`
}

/** Parses --name value / --flag arguments. */
export function parseArgs(argv) {
  const options = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const [name, inline] = arg.slice(2).split('=', 2)
    if (inline !== undefined) options[name] = inline
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) options[name] = argv[++i]
    else options[name] = true
  }
  return options
}
