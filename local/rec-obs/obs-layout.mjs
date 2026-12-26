// REC-OBS local runtime: when the ratio changes in MIG DOT, moves the OBS sources to that layout, so the player never
// has to open Studio for it. It plans everything first and changes nothing when a source cannot be told apart.
import { CANVAS, PRESETS, transform } from './studio/layout.mjs'

const CAPTURES = ['game_capture', 'window_capture', 'monitor_capture', 'dshow_input', 'av_capture_input', 'v4l2_input']
const RATIO = { wide: '16:9', retro: '4:3' }
const TOLERANCE = 4
/** Raise it when the 4:3 placement changes, so computers already on 4:3 are moved again at the next Launch. */
export const LAYOUT_VERSION = 2

/** The overlay page this server serves, whatever its query; other local pages and ports are left alone. */
function overlayUrl(value, port) {
  try {
    const url = new URL(value)
    return ['127.0.0.1', 'localhost'].includes(url.hostname) && Number(url.port) === port && url.pathname === '/overlay' ? url : null
  } catch { return null }
}

/** Where a scene item is drawn on the canvas: its bounding box when it has one, else its scaled size. */
function box(t = {}) {
  const bounded = t.boundsType && t.boundsType !== 'OBS_BOUNDS_NONE'
  return [t.positionX, t.positionY, bounded ? t.boundsWidth : t.width, bounded ? t.boundsHeight : t.height]
}

/** True when the item sits in the slot of either layout, filling its width or height (a 4:3 picture in a 16:9 slot does). */
function inSlot(item, slot) {
  const [x, y, w, h] = box(item.sceneItemTransform)
  return Object.values(PRESETS).some(preset => {
    const [sx, sy, sw, sh] = preset[slot]
    return x >= sx - TOLERANCE && y >= sy - TOLERANCE && x + w <= sx + sw + TOLERANCE && y + h <= sy + sh + TOLERANCE
      && (Math.abs(w - sw) <= TOLERANCE || Math.abs(h - sh) <= TOLERANCE)
  })
}

/** The Studio transform without its crop reset: a crop the player set (a window's title bar) stays. */
function place(rect) {
  return Object.fromEntries(Object.entries(transform(rect)).filter(([key]) => !key.startsWith('crop')))
}

/**
 * The side crop a capture needs. A 4:3 game on a 16:9 monitor (or capture card) arrives with black bars inside the
 * picture; fitting that whole picture into the 4:3 slot would shrink the game, so 4:3 keeps only the middle. Going back
 * to 16:9 removes such a crop. Returns nothing when the crop is already right, so one the player set stays.
 */
function sideCrop(t, mode) {
  const { sourceWidth = 0, sourceHeight = 0, cropLeft = 0, cropRight = 0, cropTop = 0, cropBottom = 0 } = t
  const height = sourceHeight - cropTop - cropBottom, width = sourceWidth - cropLeft - cropRight
  if (!(width > 0 && height > 0)) return {}
  const target = height * 4 / 3
  if (mode === 'retro') {
    const extra = Math.round(width - target)
    if (extra <= height * 0.02) return {}
    return { cropLeft: cropLeft + Math.floor(extra / 2), cropRight: cropRight + Math.ceil(extra / 2) }
  }
  return cropLeft > 0 && cropRight > 0 && Math.abs(width - target) <= height * 0.02 ? { cropLeft: 0, cropRight: 0 } : {}
}

/**
 * Applies a layout to the scene on air, and to any other scene sharing its overlay source (its page changes there too).
 * A player may keep one scene per ratio, so scenes with their own overlay stay. Without an overlay on air, every scene
 * that has one follows. request(type, data) talks to OBS. Returns the changed scene
 * names; throws an Error with a message for the player. If OBS refuses a step midway, the earlier steps are put back.
 */
export async function applyLayout(request, mode, port) {
  const preset = PRESETS[mode]
  const video = await request('GetVideoSettings')
  if (video.baseWidth !== CANVAS.width || video.baseHeight !== CANVAS.height) throw new Error('OBS 설정 → 비디오 → 기본 캔버스를 1920 × 1080으로 맞추세요.')

  const { inputs } = await request('GetInputList')
  const kinds = new Map(inputs.map(input => [input.inputName, input.unversionedInputKind || input.inputKind]))
  const pages = new Map()
  for (const [name, kind] of kinds) {
    if (kind === 'browser_source') pages.set(name, (await request('GetInputSettings', { inputName: name })).inputSettings ?? {})
  }
  let overlays = new Map([...pages].map(([name, settings]) => [name, overlayUrl(settings.url, port)]).filter(([, url]) => url))
  if (!overlays.size) throw new Error(`OBS에서 오버레이 브라우저 소스(http://127.0.0.1:${port}/overlay)를 찾지 못했습니다.`)

  const list = await request('GetSceneList')
  const itemsOf = new Map()
  for (const { sceneName } of list.scenes) itemsOf.set(sceneName, (await request('GetSceneItemList', { sceneName })).sceneItems)
  const onAir = new Set((itemsOf.get(list.currentProgramSceneName) ?? []).map(item => item.sourceName).filter(name => overlays.has(name)))
  if (onAir.size) overlays = new Map([...overlays].filter(([name]) => onAir.has(name)))

  const moves = [], chats = new Set(), scenes = []
  for (const [sceneName, items] of itemsOf) {
    if (!items.some(item => overlays.has(item.sourceName))) continue
    const pictures = items.filter(item => kinds.has(item.sourceName) && !pages.has(item.sourceName))
    let games = pictures.filter(item => inSlot(item, 'game'))
    if (!games.length) {
      games = pictures.filter(item => item.sceneItemEnabled && CAPTURES.includes(kinds.get(item.sourceName)))
      if (games.length !== 1) throw new Error(`'${sceneName}' 장면에서 게임 소스를 ${games.length ? '하나로 고르지 못했습니다' : '찾지 못했습니다'}. Studio에서 한 번 배치하면 다음부터 자동으로 바뀝니다.`)
    }
    const others = items.filter(item => pages.has(item.sourceName) && !overlayUrl(pages.get(item.sourceName).url, port))
    let chat = others.filter(item => inSlot(item, 'chat'))
    if (!chat.length) chat = others.filter(item => /chat/i.test(pages.get(item.sourceName).url ?? ''))
    // Two chat pages outside the slot: leave both rather than stack them.
    if (chat.length > 1 && !chat.every(item => inSlot(item, 'chat'))) chat = []
    for (const item of games) moves.push({ sceneName, item, rect: preset.game, crop: CAPTURES.includes(kinds.get(item.sourceName)) ? sideCrop(item.sceneItemTransform, mode) : {} })
    for (const item of chat) { moves.push({ sceneName, item, rect: preset.chat }); chats.add(item.sourceName) }
    scenes.push(sceneName)
  }
  if (!scenes.length) throw new Error('오버레이 소스가 들어 있는 장면이 없습니다.')

  const undo = []
  const change = async (type, data, back) => { await request(type, data); undo.unshift([type, back]) }
  try {
    for (const { sceneName, item, rect, crop } of moves) {
      const target = { sceneName, sceneItemId: item.sceneItemId }
      const next = { ...place(rect), ...crop }
      const before = Object.fromEntries(Object.keys(next).filter(key => key in item.sceneItemTransform).map(key => [key, item.sceneItemTransform[key]]))
      // OBS rejects a bounds size below 1, which is what an item without bounds reports.
      if (!(before.boundsWidth >= 1 && before.boundsHeight >= 1)) { delete before.boundsWidth; delete before.boundsHeight }
      await change('SetSceneItemTransform', { ...target, sceneItemTransform: next }, { ...target, sceneItemTransform: before })
    }
    for (const inputName of chats) {
      const { width = 800, height = 600 } = pages.get(inputName)
      await change('SetInputSettings', { inputName, inputSettings: { width: preset.chat[2], height: preset.chat[3] }, overlay: true },
        { inputName, inputSettings: { width, height }, overlay: true })
    }
    for (const [inputName, url] of overlays) {
      const before = pages.get(inputName).url
      url.searchParams.set('mode', mode)
      await change('SetInputSettings', { inputName, inputSettings: { url: url.href }, overlay: true }, { inputName, inputSettings: { url: before }, overlay: true })
    }
  } catch (error) {
    for (const [type, data] of undo) await request(type, data).catch(() => {})
    throw new Error(`OBS가 배치를 바꾸지 못해 되돌렸습니다: ${error.message}`, { cause: error })
  }
  return scenes
}

/**
 * True when the scene on air plainly does not show this ratio: its overlay page is on the other one, or the game sits in
 * a layout slot with the black bars still in it. A game the player moved elsewhere by hand is not a mismatch. Changes nothing.
 */
export async function layoutDiffers(request, mode, port) {
  const urls = new Map(), items = new Map()
  let differs = false
  await applyLayout(async (type, data) => {
    if (type.startsWith('Get')) {
      const result = await request(type, data)
      if (type === 'GetInputSettings') urls.set(data.inputName, result.inputSettings?.url)
      if (type === 'GetSceneItemList') for (const item of result.sceneItems) items.set(`${data.sceneName}/${item.sceneItemId}`, item)
      return result
    }
    if (type === 'SetInputSettings' && data.inputSettings.url) {
      if ((overlayUrl(urls.get(data.inputName), port).searchParams.get('mode') ?? 'wide') !== mode) differs = true
    }
    if (type === 'SetSceneItemTransform' && 'cropLeft' in data.sceneItemTransform && inSlot(items.get(`${data.sceneName}/${data.sceneItemId}`), 'game')) differs = true
    return {}
  }, mode, port)
  return differs
}

/**
 * Keeps OBS on the ratio chosen in MIG DOT. Only a change of the ratio moves anything: a layout arranged by hand in OBS
 * survives restarts. handled is the ratio OBS was last moved to; before any move it is MIG DOT's default, 16:9, so only
 * a ratio the player picked starts one. verify: handled comes from an earlier run, so look at OBS once before trusting it.
 * want(mode) after each pull; connected() when OBS answers. A change made while OBS was closed waits.
 */
export class LayoutSync {
  constructor({ handled = 'wide', verify = false, port, request, obsStatus, onHandled = () => {}, log = () => {} }) {
    Object.assign(this, { handled, verify, port, request, obsStatus, onHandled, log })
    this.mode = handled
    this.busy = false
    this.failed = null
    this.state = { status: 'idle', message: '' }
  }

  want(mode) {
    if (mode !== this.mode) this.failed = null
    this.mode = mode
    this.wanted = true
    return this.run()
  }

  connected() { this.failed = null; return this.run() }

  async run() {
    if (this.busy) return
    if (this.verify && this.wanted && this.obsStatus() === 'connected') {
      this.verify = false
      const mode = this.mode
      if (mode === this.handled) {
        this.busy = true
        // A scene that cannot be read is left as it is, like before.
        if (await layoutDiffers(this.request, mode, this.port()).catch(() => false)) this.handled = null
        this.busy = false
      }
    }
    if (this.mode === this.handled) { if (this.state.status !== 'applied') this.state = { status: 'idle', message: '' }; return }
    if (this.failed === this.mode) return
    const obs = this.obsStatus()
    if (obs === 'off') return
    if (obs !== 'connected') {
      const message = obs === 'auth-failed' ? 'OBS 비밀번호가 맞지 않습니다. OBS의 도구 → WebSocket 서버 설정에서 비밀번호를 새로 만들고 적용하면 자동으로 다시 연결합니다.'
        : 'OBS가 켜지면 배치를 바꿉니다.'
      if (this.state.message !== message) this.log(`[배치] ${RATIO[this.mode]}로 바꾸지 못했습니다. ${message}`)
      this.state = { status: obs === 'auth-failed' ? 'failed' : 'waiting', message }
      return
    }
    this.busy = true
    const mode = this.mode
    try {
      const scenes = await applyLayout(this.request, mode, this.port())
      this.handled = mode
      this.state = { status: 'applied', message: `${RATIO[mode]} · ${scenes.join(', ')}` }
      this.log(`[배치] OBS를 ${RATIO[mode]} 배치로 바꿨습니다 (${scenes.join(', ')}).`)
      await this.onHandled(mode)
    } catch (error) {
      this.failed = mode
      this.state = { status: 'failed', message: error.message }
      this.log(`[배치] ${error.message}`)
    } finally { this.busy = false }
    // The player may have switched again while OBS was working.
    if (this.mode !== mode) await this.run()
  }
}
