// REC-OBS local server. Started by Launch (rec-obs:// link) in a CMD window; closing the window stops it.
// Serves the overlay to OBS on 127.0.0.1 and is the only place that polls Supabase.
import { spawn } from 'node:child_process'
import { mkdir, readFile, readdir, stat, writeFile, rename } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  DEFAULT_INTERVAL_SECONDS, DEFAULT_PORT, EMPTY_OVERLAY, STYLES, UsageMeter, VERSION, fromPlayRecData, headerBytes, homeDir, parseArgs, toOverlay,
} from './core.mjs'
import { LAYOUT_VERSION, LayoutSync } from './obs-layout.mjs'
import { OBS_DEFAULT_PORT, readObsPassword, watchObs } from './obs-watch.mjs'

const ASSETS = fileURLToPath(new URL('../../public/_rec-obs/', import.meta.url))
const STUDIO = fileURLToPath(new URL('./studio/', import.meta.url))
const TYPES = { '.mjs': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' }

async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  await writeFile(temp, JSON.stringify(value, null, 2), 'utf8')
  await rename(temp, file)
}

async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')) } catch { return null }
}

/** Returns the running REC-OBS status on this port, or null. */
async function probe(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1000) })
    const status = await response.json()
    return status?.app === 'rec-obs' ? status : null
  } catch { return null }
}

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]
  try { spawn(command, args, { detached: true, stdio: 'ignore' }).unref() } catch { /* opening the page is optional */ }
}

/**
 * Starts the server. Options: port, intervalSeconds, home, demo (boolean), dataFile, config ({ supabaseUrl, publishableKey, deviceKey }),
 * style (demo only), log (function), obs ({ port, password } to follow OBS for the broadcast clock, or null),
 * watchObs (replaces the OBS watcher in tests).
 */
export async function startServer(options = {}) {
  const port = options.port ?? DEFAULT_PORT
  const intervalSeconds = options.intervalSeconds ?? DEFAULT_INTERVAL_SECONDS
  const home = options.home ?? homeDir()
  const log = options.log ?? (line => console.log(line))
  const demo = Boolean(options.demo)
  const config = options.config
  const layoutFile = join(home, 'layout.json')
  const cacheFile = join(home, 'last-overlay.json')
  const meter = new UsageMeter({ intervalSeconds })
  const usageFile = join(home, 'usage', `${meter.sessionId}.json`)
  // serverSince changes only when this server restarts (the overlay reloads then to pick up new files).
  // The broadcast clock (liveSince) starts here and moves to the moment OBS starts streaming or recording.
  const serverSince = new Date().toISOString()
  // Demo mode can force a style so every style can be tried without the database.
  const demoStyle = demo && STYLES.includes(options.style) ? options.style : null
  const styled = data => demoStyle ? { ...data, style: demoStyle } : data

  const state = {
    mode: demo ? 'demo' : 'supabase', data: { ...EMPTY_OVERLAY }, source: 'default', updatedAt: null,
    lastPullAt: null, lastError: '', linked: demo ? null : true,
    liveSince: serverSince, live: false, clock: 'server',
  }
  const cached = demo ? null : await readJson(cacheFile)
  if (cached?.data) Object.assign(state, { data: toOverlay(cached.row ?? null), source: 'cache', updatedAt: cached.updatedAt ?? null })

  /** Tells MIG DOT when the broadcast started, for its clock and the YouTube chapters. Best effort. */
  async function reportLive() {
    if (demo || !config) return
    const body = JSON.stringify({ device_key: config.deviceKey, since: state.live ? state.liveSince : null, active: state.live })
    const headers = { apikey: config.publishableKey, 'content-type': 'application/json' }
    const started = performance.now()
    try {
      const response = await fetch(`${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/rec_obs_report_live`, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) })
      const raw = Buffer.from(await response.arrayBuffer())
      meter.record({ ok: response.ok, sentBytes: Buffer.byteLength(body), receivedBytes: raw.length, ms: performance.now() - started })
    } catch { meter.record({ ok: false, sentBytes: Buffer.byteLength(body), ms: performance.now() - started }) }
  }
  // The ratio OBS was last moved to outlives this window, so a change made while it was closed is still applied.
  // An older version number means that move was made with older rules: it is done once more.
  const lastLayout = demo ? null : await readJson(layoutFile)
  const lastMode = lastLayout?.mode === 'retro' && lastLayout.version === LAYOUT_VERSION ? 'retro' : 'wide'
  const layout = new LayoutSync({
    handled: lastMode, verify: Boolean(lastLayout), log,
    port: () => server.address().port,
    obsStatus: () => obsWatch?.status() ?? 'off',
    request: (type, data) => obsWatch.request(type, data),
    onHandled: mode => demo ? undefined : writeJson(layoutFile, { mode, version: LAYOUT_VERSION }).catch(() => {}),
  })
  const obsWatch = options.obs ? (options.watchObs ?? watchObs)({
    ...options.obs, log,
    onConnected() { void layout.connected() },
    onChange({ live, since }) {
      state.live = live
      if (live && since) Object.assign(state, { liveSince: since, clock: 'obs' })
      void reportLive()
    },
  }) : null

  function status() {
    return { app: 'rec-obs', version: VERSION, port, ...state, obs: obsWatch?.status() ?? 'off', layout: layout.state, usage: meter.snapshot() }
  }

  async function pullSupabase() {
    const body = JSON.stringify({ device_key: config.deviceKey, known_updated_at: state.updatedAt })
    const headers = { apikey: config.publishableKey, 'content-type': 'application/json', accept: 'application/json' }
    const url = `${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/rec_obs_pull`
    const sentBytes = Buffer.byteLength(body) + headerBytes(Object.entries({ ...headers, host: new URL(url).host, 'content-length': body.length })) + Buffer.byteLength(`POST ${new URL(url).pathname} HTTP/1.1\r\n`)
    const started = performance.now()
    let receivedBytes = 0
    try {
      const response = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) })
      const raw = Buffer.from(await response.arrayBuffer())
      receivedBytes = raw.length + headerBytes(response.headers) + 17
      if (!response.ok) throw new Error(`Supabase 응답 ${response.status}`)
      const result = JSON.parse(raw.toString('utf8') || 'null')
      state.lastPullAt = new Date().toISOString()
      state.lastError = ''
      if (result === null) {
        if (state.linked !== false) log('[연결] 이 컴퓨터의 연결이 해제되었거나 REC-OBS 권한이 없습니다. MIG DOT에서 다시 연결하세요.')
        state.linked = false
        meter.record({ ok: true, sentBytes, receivedBytes, ms: performance.now() - started })
        return
      }
      state.linked = true
      const changed = result.changed !== false
      if (changed) {
        state.data = toOverlay(result.overlay ?? null)
        state.updatedAt = result.updated_at ?? null
        state.source = 'supabase'
        await writeJson(cacheFile, { updatedAt: state.updatedAt, row: result.overlay ?? null, data: state.data })
        log(`[반영] ${state.data.game || '(게임명 없음)'} · ${state.data.broadcast} · 회차 ${state.data.run || '-'}`)
      }
      meter.record({ ok: true, changed, sentBytes, receivedBytes, ms: performance.now() - started })
    } catch (error) {
      if (state.lastError !== error.message) log(`[오류] ${error.message} — 마지막 내용을 계속 보여 줍니다.`)
      state.lastError = error.message
      meter.record({ ok: false, sentBytes, receivedBytes, ms: performance.now() - started })
    }
  }

  let demoMtime = 0
  async function pullDemo() {
    state.lastPullAt = new Date().toISOString()
    if (!options.dataFile) {
      if (state.source === 'default') Object.assign(state, { source: 'demo', data: styled(fromPlayRecData({ game: 'REC-OBS 체험', goal: '오버레이 표시 확인', run: '1', best: '첫 방송', current: 1, total: 4, notes: '- 체험 모드: Supabase를 쓰지 않습니다' })) })
      return
    }
    try {
      const { mtimeMs } = await stat(options.dataFile)
      if (mtimeMs === demoMtime) return
      demoMtime = mtimeMs
      state.data = styled(fromPlayRecData(JSON.parse(await readFile(options.dataFile, 'utf8'))))
      state.source = 'demo'
      state.lastError = ''
      log(`[반영] ${options.dataFile}`)
    } catch (error) {
      state.lastError = `체험 데이터 파일을 읽지 못했습니다: ${error.message}`
    }
  }

  /** Resolves a path under public/_rec-obs; names may not start with a dot, so '..' cannot escape. */
  async function asset(relative) {
    const parts = relative.split('/')
    if (!parts.every(part => /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(part))) return null
    const file = join(ASSETS, ...parts)
    try { return (await stat(file)).isFile() ? file : null } catch { return null }
  }
  const styleFile = name => `styles/${STYLES.includes(state.data.style) ? state.data.style : 'journal'}/${name}`
  const studioNames = new Set(await readdir(STUDIO))
  const server = createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      response.end(body)
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'Method not allowed')
    const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
    try {
      if (path === '/data') return send(200, TYPES['.json'], JSON.stringify({ ...state.data, liveSince: state.liveSince, serverSince }))
      if (path === '/status') return send(200, TYPES['.json'], JSON.stringify(status()))
      if (path === '/') return send(200, TYPES['.html'], statusPage(server.address().port))
      // /overlay and /chat.css follow the style chosen in MIG DOT; OBS keeps the same URLs.
      const relative = path === '/overlay' ? styleFile('overlay.html') : path === '/chat.css' ? styleFile('chat.css')
        : path.startsWith('/_rec-obs/') ? path.slice('/_rec-obs/'.length) : null
      if (path === '/studio') return send(200, TYPES['.html'], await readFile(join(STUDIO, 'studio.html')))
      if (path.startsWith('/studio/') && studioNames.has(basename(path))) return send(200, TYPES[extname(path)] ?? 'application/octet-stream', await readFile(join(STUDIO, basename(path))))
      const file = relative && await asset(relative)
      if (file) return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file))
      send(404, 'text/plain; charset=utf-8', 'Not found')
    } catch { send(500, 'text/plain; charset=utf-8', 'Server error') }
  })

  await new Promise((resolve, reject) => {
    server.once('error', error => { obsWatch?.stop(); reject(error) })
    server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve() })
  })
  const actualPort = server.address().port

  let timer = null, stopped = false
  const pull = demo ? pullDemo : pullSupabase
  async function loop() {
    await pull()
    // Only a ratio that came from MIG DOT (or the trial file) moves OBS, never the built-in default.
    if (state.source === 'supabase' || state.source === 'demo') void layout.want(state.data.mode)
    if (!stopped) timer = setTimeout(loop, intervalSeconds * 1000)
  }
  // Usage is kept in a file for npm run rec-obs:usage; the CMD window stays quiet about it (R3).
  const usageTimer = setInterval(() => {
    if (!demo) void writeJson(usageFile, meter.snapshot()).catch(() => {})
  }, 60_000)
  await loop()

  return {
    port: actualPort, state, meter, usageFile,
    async stop() {
      if (stopped) return
      stopped = true
      clearTimeout(timer)
      clearInterval(usageTimer)
      obsWatch?.stop()
      const snapshot = meter.snapshot()
      if (!demo) await writeJson(usageFile, snapshot).catch(() => {})
      server.closeAllConnections()
      await new Promise(resolve => server.close(() => resolve()))
      return snapshot
    },
  }
}

function statusPage(port) {
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>REC-OBS 로컬 서버</title>
<style>body{margin:0;background:#1f2330;color:#f1dfbc;font:15px/1.6 'Malgun Gothic',sans-serif}main{max-width:860px;margin:auto;padding:28px}h1{margin:0 0 4px;font-size:24px}h2{font-size:16px;margin:0 0 10px;color:#85b8a3}section{background:#2a3142;border:2px solid #5b3925;padding:18px 20px;margin-top:16px}dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 18px;margin:0}dt{color:#bc8951}dd{margin:0;overflow-wrap:anywhere}code{background:#15171f;padding:2px 6px}a{color:#85b8a3}.warn{color:#f45140}.cta{display:inline-block;margin-top:12px;background:#427f73;color:#fff;font-weight:700;padding:10px 18px;text-decoration:none}.frame{position:relative;overflow:hidden;aspect-ratio:16/9;background:#15171f}.frame iframe{position:absolute;inset:0 auto auto 0;width:1920px;height:1080px;border:0;transform-origin:0 0;pointer-events:none}</style>
<main><h1>REC-OBS 로컬 서버</h1><p>이 창의 CMD를 닫으면 서버가 종료됩니다. OBS 브라우저 소스는 아래 주소를 그대로 사용합니다.</p>
<section><h2>OBS 자동 배치</h2><p>OBS WebSocket으로 게임·오버레이·채팅 소스의 위치와 크기를 한 번에 맞춥니다. 처음 한 번만 쓰면 되고, 그다음 화면 비율은 MIG DOT에서 바꾸면 OBS도 따라옵니다.</p><a class="cta" href="/studio">Studio 열기 (OBS WebSocket 연결)</a></section>
<section><h2>OBS 브라우저 소스 (1920 × 1080)</h2><dl><dt>16:9</dt><dd><code>http://127.0.0.1:${port}/overlay?mode=wide&amp;chat</code></dd><dt>4:3</dt><dd><code>http://127.0.0.1:${port}/overlay?mode=retro&amp;chat</code></dd><dt>채팅 CSS</dt><dd><a href="/chat.css">/chat.css</a></dd></dl></section>
<section><h2>상태</h2><dl id="state"></dl></section>
<section><h2>Supabase 사용량 (이번 실행)</h2><dl id="usage"></dl><p>받은·보낸 바이트는 HTTP 본문과 헤더 기준의 근사치입니다. 세션 기록은 실행 중 1분마다, 종료 시 한 번 저장됩니다.</p></section>
<section><h2>미리보기</h2><div class="frame"><iframe src="/overlay" title="오버레이 미리보기"></iframe></div></section></main>
<script>
const bytes=b=>b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB';
const row=(k,v,warn)=>'<dt>'+k+'</dt><dd'+(warn?' class="warn"':'')+'>'+String(v).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c])+'</dd>';
async function tick(){try{const s=await (await fetch('/status',{cache:'no-store'})).json();
const src={default:'기본값',cache:'마지막 저장 내용',supabase:'MIG DOT',demo:'체험 데이터'}[s.source];
document.getElementById('state').innerHTML=row('모드',s.mode==='demo'?'체험 (Supabase 사용 안 함)':'MIG DOT 연결')+row('스타일',{journal:'Pixel Journal',tape:'Tape REC',mmo:'고전 MMO',lab:'관측 기록지',rts:'사이버 RTS',dot:'도트 해피니스',fancy:'팬시 유니버스',yokai:'월하 요괴담'}[s.data.style]||s.data.style)+row('표시 중',s.data.game||'(게임명 없음)')+row('내용 출처',src)+row('방송 시계',s.clock==='obs'?(s.live?'OBS 송출·녹화를 시작한 때부터':'마지막 OBS 송출·녹화를 시작한 때부터'):'이 창을 켠 때부터'+({connected:' (OBS 연결됨 · 송출을 기다리는 중)','auth-failed':' (OBS 비밀번호가 틀림)',waiting:' (OBS를 기다리는 중)',connecting:' (OBS 연결 중)'}[s.obs]||''))+(s.layout.status==='idle'?'':row('OBS 배치',{applied:'바꿈 · ',waiting:'',failed:'바꾸지 못함 · '}[s.layout.status]+s.layout.message,s.layout.status==='failed'))+row('마지막 확인',s.lastPullAt?new Date(s.lastPullAt).toLocaleTimeString():'-')+(s.linked===false?row('연결','해제됨 · MIG DOT에서 다시 연결하세요',true):'')+(s.lastError?row('오류',s.lastError,true):'');
if(s.mode==='demo'){document.getElementById('usage').innerHTML=row('측정','체험 모드는 Supabase를 쓰지 않아 측정하지 않습니다.');return}const u=s.usage;document.getElementById('usage').innerHTML=row('실행 시간',Math.floor(u.durationSeconds/60)+'분 '+u.durationSeconds%60+'초')+row('확인 간격',u.intervalSeconds+'초')+row('요청',u.requests+'건 (변경 '+u.changed+' · 그대로 '+u.unchanged+' · 실패 '+u.failures+')')+row('받음 / 보냄',bytes(u.receivedBytes)+' / '+bytes(u.sentBytes))+row('평균 응답',u.averageLatencyMs+' ms')}catch{}}
const frame=document.querySelector('.frame');new ResizeObserver(([e])=>frame.firstChild.style.transform='scale('+e.contentRect.width/1920+')').observe(frame);
tick();setInterval(tick,2000);
</script></html>`
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const port = Number(args.port ?? DEFAULT_PORT)
  const intervalSeconds = Number(args.interval ?? DEFAULT_INTERVAL_SECONDS)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port 값을 확인하세요.')
  if (!(intervalSeconds >= 1 && intervalSeconds <= 600)) throw new Error('--interval은 1~600초 사이여야 합니다.')
  const home = args.home ?? homeDir()
  const demo = Boolean(args.demo)
  let config
  if (!demo) {
    config = await readJson(join(home, 'config.json'))
    if (!config?.supabaseUrl || !config?.publishableKey || !config?.deviceKey) {
      console.log('이 컴퓨터가 아직 연결되지 않았습니다.\nMIG DOT REC-OBS 화면에서 "이 컴퓨터 연결"을 누르고 안내된 설치 명령을 실행하세요.\n체험만 하려면: npm run rec-obs -- --demo')
      process.exitCode = 1
      return
    }
  }

  const running = await probe(port)
  if (running) {
    console.log(`REC-OBS가 이미 실행 중입니다 (포트 ${port}). 기록은 MIG DOT 화면에서 그대로 고치면 됩니다. 상태 페이지: http://127.0.0.1:${port}/`)
    if (args.open) openBrowser(`http://127.0.0.1:${port}/`)
    return
  }

  let server
  try {
    // The broadcast clock follows OBS, whose password is read from its own settings; --no-obs turns it off.
    // OBS's own settings come first: the saved password goes stale whenever OBS makes a new one.
    const passwords = async () => typeof args['obs-password'] === 'string' ? [args['obs-password']]
      : [...new Set([await readObsPassword(), config?.obsPassword ?? ''].filter(value => value !== null))]
    const obsPort = Number(args['obs-port'] ?? config?.obsPort ?? OBS_DEFAULT_PORT)
    const obs = args['no-obs'] || (demo && !args.obs) ? null : { port: obsPort, passwords }
    server = await startServer({ port, intervalSeconds, home, demo, config, obs, style: typeof args.style === 'string' ? args.style : undefined, dataFile: typeof args.data === 'string' ? args.data : undefined })
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      console.log(`포트 ${port}를 다른 프로그램이 쓰고 있습니다. 기존 PlayREC Studio(Python) 서버가 켜져 있다면 먼저 종료하세요.`)
      process.exitCode = 1
      return
    }
    throw error
  }
  const page = `http://127.0.0.1:${server.port}/`
  console.log(`REC-OBS ${VERSION} 로컬 서버 실행 중 — ${demo ? '체험 모드 (Supabase 사용 안 함)' : `MIG DOT 연결 · ${intervalSeconds}초마다 확인`}`)
  console.log(`상태 페이지: ${page}\nOBS 오버레이: ${page}overlay?mode=wide&chat  (4:3은 mode=retro)`)
  console.log('종료하려면 이 창을 닫거나 Ctrl+C를 누르세요.')
  console.log('기록은 Launch를 누른 MIG DOT 화면에서 그대로 고치면 됩니다.')
  // Launch keeps the player on the MIG DOT board (R3); the status page opens only when asked (--open).
  if (args.open) openBrowser(page)

  let stopping = false
  const stop = async () => {
    if (stopping) return
    stopping = true
    await server.stop()
    process.exit(0)
  }
  // Closing the CMD window sends SIGHUP on Windows; Node gets a few seconds to write the usage file.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, () => void stop())
  if (args.duration) setTimeout(() => void stop(), Number(args.duration) * 1000)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(error => { console.error(`[실패] ${error.message}`); process.exitCode = 1 })
}
