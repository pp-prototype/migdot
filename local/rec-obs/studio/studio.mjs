// OBS WebSocket 5.x auto layout, ported from PlayREC Studio v0.4.2. Runs only on the local server (127.0.0.1).
import { CANVAS, PRESETS, TRANSFORM_KEYS, overlaySettings, transform } from './layout.mjs'

const $ = id => document.getElementById(id)
let mode = 'wide', ws = null, ready = false, busy = false, items = [], inputs = [], backup = null, seq = 0
const pending = new Map()

function log(text) { $('log').textContent = text + '\n' + $('log').textContent }

function controls() {
  for (const id of ['scene', 'game', 'overlay', 'chat', 'refresh', 'apply']) $(id).disabled = !ready || busy
  $('undo').disabled = !ready || busy || !backup
  $('connect').disabled = ready || busy
  $('disconnect').disabled = !ready || busy
  for (const id of ['retro', 'wide', 'styleChat', 'lock', 'switchScene']) $(id).disabled = busy
}

function preview() {
  const p = PRESETS[mode]
  const names = { head: 'REC-OBS', game: `GAME ${p.game[2]} × ${p.game[3]}`, foot: 'NOW PLAYING', log: 'FIELD LOG', chatBox: 'LIVE CHAT' }
  $('preview').innerHTML = Object.entries(names).map(([key, name]) => {
    const [x, y, w, h] = p[key]
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${key === 'game' ? '#40586b' : '#2a3142'}" stroke="#bc8951" stroke-width="2"/>`
      + `<text x="${x + w / 2}" y="${y + h / 2 + 8}" text-anchor="middle" fill="#f1dfbc" font-size="${h < 50 ? 22 : 30}">${name}</text>`
  }).join('')
  $('coords').textContent = `게임: X ${p.game[0]} / Y ${p.game[1]} / ${p.game[2]} × ${p.game[3]}\n채팅: X ${p.chat[0]} / Y ${p.chat[1]} / ${p.chat[2]} × ${p.chat[3]}\n오버레이: 0, 0 / ${CANVAS.width} × ${CANVAS.height}`
  $('retro').setAttribute('aria-pressed', String(mode === 'retro'))
  $('wide').setAttribute('aria-pressed', String(mode === 'wide'))
}

async function hash(text) {
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))))
}
function send(op, d) { ws.send(JSON.stringify({ op, d })) }

function req(requestType, requestData = {}) {
  return new Promise((resolve, reject) => {
    if (!ready) return reject(new Error('OBS 연결 없음'))
    const requestId = String(++seq)
    const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(requestType + ' 응답 시간 초과')) }, 6000)
    pending.set(requestId, { resolve, reject, timer })
    try { send(6, { requestType, requestId, requestData }) } catch (error) { clearTimeout(timer); pending.delete(requestId); reject(error) }
  })
}

function disconnect() { if (ws) ws.close() }

async function connect() {
  busy = true; controls(); $('conn').textContent = '연결 중…'
  try {
    const port = Number($('port').value)
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('포트 번호 확인')
    const sock = new WebSocket('ws://127.0.0.1:' + port, 'obswebsocket.json')
    ws = sock
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { sock.close(); reject(new Error('연결 시간 초과')) }, 7000)
      sock.onmessage = async event => {
        try {
          const { op, d } = JSON.parse(event.data)
          if (op === 0) {
            const identify = { rpcVersion: 1, eventSubscriptions: 0 }
            if (d.authentication) {
              const secret = await hash($('password').value + d.authentication.salt)
              identify.authentication = await hash(secret + d.authentication.challenge)
            }
            send(1, identify)
          } else if (op === 2) {
            clearTimeout(timeout); ready = true; resolve()
          } else if (op === 7) {
            const p = pending.get(d.requestId)
            if (p) {
              pending.delete(d.requestId); clearTimeout(p.timer)
              if (d.requestStatus.result) p.resolve(d.responseData || {})
              else p.reject(new Error(d.requestType + ': ' + (d.requestStatus.comment || d.requestStatus.code)))
            }
          }
        } catch (error) { clearTimeout(timeout); reject(error); sock.close() }
      }
      sock.onerror = () => { clearTimeout(timeout); reject(new Error('OBS WebSocket 연결 실패 — OBS가 켜져 있고 WebSocket 서버가 활성화되어 있는지 확인하세요.')) }
      sock.onclose = event => {
        clearTimeout(timeout); ready = false
        for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('연결 종료')) }
        pending.clear(); backup = null
        $('conn').textContent = event.code === 4009 ? '비밀번호가 틀렸습니다.' : '연결 종료 (' + event.code + ')'
        controls(); reject(new Error(event.code === 4009 ? '인증 실패: 비밀번호 확인' : '연결 종료: ' + event.code))
      }
    })
    $('password').value = ''
    $('conn').textContent = 'OBS 연결 성공'
    await refresh()
    log('OBS 연결 및 장면 조회 완료')
  } catch (error) { log(error.message); disconnect() } finally { busy = false; controls() }
}

function options(select, list, empty) {
  const old = select.value
  select.replaceChildren()
  if (empty) select.add(new Option(empty, ''))
  for (const [value, name] of list) select.add(new Option(name, value))
  if ([...select.options].some(option => option.value === old)) select.value = old
}

async function refresh() {
  const d = await req('GetSceneList')
  inputs = (await req('GetInputList')).inputs
  options($('scene'), d.scenes.map(s => [s.sceneName, s.sceneName]))
  if (!$('scene').value) $('scene').value = d.currentProgramSceneName
  await loadItems()
}

const VISUAL = ['game_capture', 'window_capture', 'monitor_capture', 'dshow_input', 'av_capture_input', 'v4l2_input', 'image_source', 'ffmpeg_source', 'browser_source']
async function loadItems() {
  items = (await req('GetSceneItemList', { sceneName: $('scene').value })).sceneItems
  const kind = input => input.unversionedInputKind || input.inputKind
  const browser = new Set(inputs.filter(i => kind(i) === 'browser_source').map(i => i.inputName))
  const visual = new Set(inputs.filter(i => VISUAL.includes(kind(i))).map(i => i.inputName))
  const pairs = list => list.map(i => [String(i.sceneItemId), i.sourceName + ' (#' + i.sceneItemId + ')'])
  options($('game'), pairs(items.filter(i => visual.has(i.sourceName))), '게임 소스 선택')
  options($('overlay'), pairs(items.filter(i => browser.has(i.sourceName))), '오버레이 선택')
  options($('chat'), pairs(items.filter(i => browser.has(i.sourceName))), '채팅 없음')
}
function item(id) { return items.find(i => String(i.sceneItemId) === $(id).value) }

async function restore(b) {
  const errors = []
  const attempt = async (type, data) => { try { await req(type, data) } catch (error) { errors.push(error.message) } }
  for (const s of b.settings) await attempt('SetInputSettings', { inputName: s.inputName, inputSettings: s.inputSettings, overlay: false })
  for (const i of b.items) {
    const a = { sceneName: b.scene, sceneItemId: i.id }
    await attempt('SetSceneItemLocked', { ...a, sceneItemLocked: false })
    await attempt('SetSceneItemTransform', { ...a, sceneItemTransform: i.transform })
    await attempt('SetSceneItemEnabled', { ...a, sceneItemEnabled: i.enabled })
    await attempt('SetSceneItemLocked', { ...a, sceneItemLocked: i.locked })
  }
  for (const i of [...b.order].sort((x, y) => x.sceneItemIndex - y.sceneItemIndex)) {
    await attempt('SetSceneItemIndex', { sceneName: b.scene, sceneItemId: i.sceneItemId, sceneItemIndex: i.sceneItemIndex })
  }
  if (b.switched) await attempt('SetCurrentProgramScene', { sceneName: b.previousScene })
  if (errors.length) throw new Error('복원 일부 실패: ' + errors.join('; '))
}

async function apply() {
  busy = true; controls()
  let changed = false
  try {
    const scene = $('scene').value, g = item('game'), o = item('overlay'), c = item('chat')
    if (!g || !o) throw new Error('게임과 오버레이 소스를 선택하세요.')
    const selected = [g, o, ...(c ? [c] : [])]
    if (new Set(selected.map(i => i.sourceName)).size !== selected.length) throw new Error('서로 다른 소스를 선택하세요.')
    const video = await req('GetVideoSettings')
    if (video.baseWidth !== CANVAS.width || video.baseHeight !== CANVAS.height) throw new Error('OBS 기본 캔버스를 1920 × 1080으로 설정하세요.')
    const fresh = (await req('GetSceneItemList', { sceneName: scene })).sceneItems
    if (selected.some(i => !fresh.some(f => f.sceneItemId === i.sceneItemId && f.sourceName === i.sourceName))) throw new Error('소스가 변경되었습니다. 다시 조회하세요.')
    if (!confirm(`${scene} 장면에 ${mode === 'retro' ? '4:3' : '16:9'} 배치를 적용할까요? 선택 소스의 크롭과 브라우저 설정이 변경됩니다.`)) return

    const b = { scene, items: [], settings: [], order: fresh, switched: false, previousScene: (await req('GetCurrentProgramScene')).currentProgramSceneName }
    for (const i of selected) {
      const a = { sceneName: scene, sceneItemId: i.sceneItemId }
      const t = (await req('GetSceneItemTransform', a)).sceneItemTransform
      const f = fresh.find(j => j.sceneItemId === i.sceneItemId)
      b.items.push({ id: i.sceneItemId, transform: Object.fromEntries(TRANSFORM_KEYS.filter(k => k in t).map(k => [k, t[k]])), locked: f.sceneItemLocked, enabled: f.sceneItemEnabled })
    }
    for (const i of [o, ...(c ? [c] : [])]) b.settings.push({ inputName: i.sourceName, inputSettings: (await req('GetInputSettings', { inputName: i.sourceName })).inputSettings })
    let css = ''
    if (c && $('styleChat').checked) {
      const response = await fetch('/chat.css')
      if (!response.ok) throw new Error('채팅 CSS 로드 실패')
      css = await response.text()
    }

    backup = b; changed = true
    const p = PRESETS[mode]
    await req('SetInputSettings', { inputName: o.sourceName, inputSettings: overlaySettings(location.origin, mode, Boolean(c)), overlay: true })
    if (c) await req('SetInputSettings', { inputName: c.sourceName, inputSettings: { width: p.chat[2], height: p.chat[3], ...($('styleChat').checked ? { css } : {}) }, overlay: true })
    // Same URL means OBS keeps the page it already has; force a fresh load so a new style or new files show up.
    for (const i of [o, ...(c ? [c] : [])]) {
      try { await req('PressInputPropertiesButton', { inputName: i.sourceName, propertyName: 'refreshnocache' }) }
      catch { log(i.sourceName + ': 새로 고침 버튼을 누르지 못했습니다. OBS에서 소스를 직접 새로 고침하세요.') }
    }
    for (const [i, rect] of [[g, p.game], [o, [0, 0, CANVAS.width, CANVAS.height]], ...(c ? [[c, p.chat]] : [])]) {
      const a = { sceneName: scene, sceneItemId: i.sceneItemId }
      await req('SetSceneItemLocked', { ...a, sceneItemLocked: false })
      await req('SetSceneItemTransform', { ...a, sceneItemTransform: transform(rect) })
      await req('SetSceneItemEnabled', { ...a, sceneItemEnabled: true })
      await req('SetSceneItemLocked', { ...a, sceneItemLocked: $('lock').checked })
    }
    for (const i of selected) await req('SetSceneItemIndex', { sceneName: scene, sceneItemId: i.sceneItemId, sceneItemIndex: fresh.length - 1 })
    if ($('switchScene').checked) { await req('SetCurrentProgramScene', { sceneName: scene }); b.switched = true }
    log('자동 배치 완료: ' + scene + ' / ' + mode)
  } catch (error) {
    log('적용 실패: ' + error.message)
    if (changed && backup) {
      try { await restore(backup); backup = null; log('변경 사항 복원 완료') } catch (restoreError) { log(restoreError.message + ' — 되돌리기 재시도 또는 OBS에서 수동 복원') }
    }
  } finally { busy = false; controls() }
}

async function action(fn) {
  busy = true; controls()
  try { await fn() } catch (error) { log(error.message) } finally { busy = false; controls() }
}

$('connect').onclick = connect
$('disconnect').onclick = disconnect
$('refresh').onclick = () => action(refresh)
$('scene').onchange = () => action(loadItems)
$('retro').onclick = () => { mode = 'retro'; preview() }
$('wide').onclick = () => { mode = 'wide'; preview() }
$('apply').onclick = apply
$('undo').onclick = () => action(async () => {
  if (backup && confirm('마지막 자동 배치를 되돌릴까요?')) { await restore(backup); backup = null; log('이전 배치 복원 완료') }
})
// Start on the ratio saved in MIG DOT.
fetch('/data', { cache: 'no-store' }).then(r => r.json()).then(d => { if (d.mode === 'retro') { mode = 'retro'; preview() } }).catch(() => {})
preview(); controls()
