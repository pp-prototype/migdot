import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'
// @ts-expect-error plain ESM module without type declarations
import { startServer } from '../local/rec-obs/server.mjs'

type Server = { port: number; stop: () => Promise<unknown> }
type Request = { requestType: string; requestData: Record<string, unknown> }
const sha = (text: string) => createHash('sha256').update(text).digest('base64')
const PASSWORD = 'obs-test-password'
const SALT = 'c2FsdA=='
const CHALLENGE = 'Y2hhbGxlbmdl'

let server: Server, home: string, base: string
test.beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'rec-obs-studio-'))
  server = await startServer({ port: 0, home, demo: true, intervalSeconds: 60, log: () => {} })
  base = `http://127.0.0.1:${server.port}`
})
test.afterAll(async () => {
  await server.stop()
  await rm(home, { recursive: true, force: true })
})

/** Minimal OBS WebSocket 5.x: Hello with auth, Identified, and the requests Studio sends. */
async function fakeObs(page: Page) {
  const requests: Request[] = []
  const items = [
    { sceneItemId: 1, sourceName: 'Game', sceneItemIndex: 0, sceneItemLocked: false, sceneItemEnabled: true },
    { sceneItemId: 2, sourceName: 'Overlay', sceneItemIndex: 1, sceneItemLocked: true, sceneItemEnabled: true },
    { sceneItemId: 3, sourceName: 'Chat', sceneItemIndex: 2, sceneItemLocked: false, sceneItemEnabled: false },
  ]
  const responses: Record<string, (data: Record<string, unknown>) => unknown> = {
    GetSceneList: () => ({ currentProgramSceneName: 'Live', scenes: [{ sceneName: 'Live' }, { sceneName: 'Test' }] }),
    GetInputList: () => ({ inputs: [
      { inputName: 'Game', inputKind: 'game_capture', unversionedInputKind: 'game_capture' },
      { inputName: 'Overlay', inputKind: 'browser_source', unversionedInputKind: 'browser_source' },
      { inputName: 'Chat', inputKind: 'browser_source', unversionedInputKind: 'browser_source' },
    ] }),
    GetSceneItemList: () => ({ sceneItems: items }),
    GetVideoSettings: () => ({ baseWidth: 1920, baseHeight: 1080 }),
    GetCurrentProgramScene: () => ({ currentProgramSceneName: 'Live' }),
    GetSceneItemTransform: data => ({ sceneItemTransform: { positionX: 100 + Number(data.sceneItemId), positionY: 50, scaleX: 0.5, scaleY: 0.5, cropTop: 8, width: 999 } }),
    GetInputSettings: data => ({ inputSettings: { url: `https://old.example/${data.inputName}`, css: 'old' } }),
  }
  await page.routeWebSocket(/127\.0\.0\.1:4455/, (ws: WebSocketRoute) => {
    ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, authentication: { salt: SALT, challenge: CHALLENGE } } }))
    ws.onMessage(message => {
      const { op, d } = JSON.parse(String(message))
      if (op === 1) {
        if (d.authentication !== sha(sha(PASSWORD + SALT) + CHALLENGE)) return ws.close({ code: 4009, reason: 'Authentication failed.' })
        return ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }))
      }
      if (op !== 6) return
      requests.push({ requestType: d.requestType, requestData: d.requestData })
      const respond = responses[d.requestType]
      ws.send(JSON.stringify({ op: 7, d: { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: true, code: 100 }, responseData: respond ? respond(d.requestData) : undefined } }))
    })
  })
  return requests
}

test('Studio connects to OBS, applies the 4:3 layout, and undoes it', async ({ page }) => {
  const requests = await fakeObs(page)
  await page.goto(`${base}/`)
  await page.getByRole('link', { name: 'Studio 열기 (OBS WebSocket 연결)' }).click()
  await expect(page.getByRole('heading', { name: 'OBS 자동 배치 Studio' })).toBeVisible()

  await page.getByLabel('OBS WebSocket 비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('OBS 연결 성공')
  await expect(page.getByLabel('OBS WebSocket 비밀번호')).toHaveValue('')

  await page.getByLabel('게임 캡처 소스').selectOption({ label: 'Game (#1)' })
  await page.getByLabel('오버레이 (브라우저 소스)').selectOption({ label: 'Overlay (#2)' })
  await page.getByLabel('채팅 브라우저 소스 (선택)').selectOption({ label: 'Chat (#3)' })
  await page.getByRole('button', { name: '4:3 RETRO' }).click()
  await expect(page.locator('#coords')).toContainText('게임: X 24 / Y 72 / 1248 × 936')

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '선택한 장면에 자동 배치' }).click()
  await expect(page.locator('#log')).toContainText('자동 배치 완료: Live / retro')

  // Apply forces OBS to reload both browser sources, since their URLs usually stay the same.
  expect(requests.filter(r => r.requestType === 'PressInputPropertiesButton').map(r => r.requestData)).toEqual([
    { inputName: 'Overlay', propertyName: 'refreshnocache' }, { inputName: 'Chat', propertyName: 'refreshnocache' }])
  const settings = requests.filter(r => r.requestType === 'SetInputSettings')
  expect(settings[0].requestData).toMatchObject({ inputName: 'Overlay', inputSettings: { url: `${base}/overlay?mode=retro&chat`, width: 1920, height: 1080 } })
  expect(settings[1].requestData).toMatchObject({ inputName: 'Chat', inputSettings: { width: 556, height: 398 } })
  expect(String((settings[1].requestData.inputSettings as { css: string }).css)).toContain('yt-live-chat')
  const transforms = requests.filter(r => r.requestType === 'SetSceneItemTransform').map(r => r.requestData)
  expect(transforms[0]).toMatchObject({ sceneItemId: 1, sceneItemTransform: { positionX: 24, positionY: 72, boundsWidth: 1248, boundsHeight: 936, cropTop: 0 } })
  expect(transforms[1]).toMatchObject({ sceneItemId: 2, sceneItemTransform: { positionX: 0, positionY: 0, boundsWidth: 1920, boundsHeight: 1080 } })
  expect(transforms[2]).toMatchObject({ sceneItemId: 3, sceneItemTransform: { positionX: 1318, positionY: 646, boundsWidth: 556, boundsHeight: 398 } })
  expect(requests.some(r => r.requestType === 'SetCurrentProgramScene')).toBe(false)

  const before = requests.length
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '마지막 적용 되돌리기' }).click()
  await expect(page.locator('#log')).toContainText('이전 배치 복원 완료')
  const undo = requests.slice(before)
  expect(undo.find(r => r.requestType === 'SetInputSettings')?.requestData).toMatchObject({ inputName: 'Overlay', inputSettings: { url: 'https://old.example/Overlay' }, overlay: false })
  // Only the transform keys OBS accepts are restored (width is read-only), with the original crop.
  expect(undo.find(r => r.requestType === 'SetSceneItemTransform')?.requestData).toEqual({ sceneName: 'Live', sceneItemId: 1, sceneItemTransform: { positionX: 101, positionY: 50, scaleX: 0.5, scaleY: 0.5, cropTop: 8 } })
  const overlayLocks = undo.filter(r => r.requestType === 'SetSceneItemLocked' && r.requestData.sceneItemId === 2)
  expect(overlayLocks.map(r => r.requestData.sceneItemLocked)).toEqual([false, true])
  await expect(page.getByRole('button', { name: '마지막 적용 되돌리기' })).toBeDisabled()
})

test('Studio reports a wrong OBS password', async ({ page }) => {
  await fakeObs(page)
  await page.goto(`${base}/studio`)
  await page.getByLabel('OBS WebSocket 비밀번호').fill('wrong')
  await page.getByRole('button', { name: '연결', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('비밀번호가 틀렸습니다.')
  await expect(page.locator('#log')).toContainText('인증 실패')
  await expect(page.getByRole('button', { name: '선택한 장면에 자동 배치' })).toBeDisabled()
})

test('the OBS overlay URL switches style by itself when the chosen style changes', async ({ page }) => {
  const { writeFile } = await import('node:fs/promises')
  const file = join(home, 'switch.json')
  await writeFile(file, JSON.stringify({ style: 'journal', game: '천하제일상 거상', broadcast: 'PLAYING' }))
  const local: Server = await startServer({ port: 0, home, demo: true, dataFile: file, intervalSeconds: 0.2, log: () => {} })
  try {
    await page.goto(`http://127.0.0.1:${local.port}/overlay?mode=wide&chat`)
    await expect(page.locator('html')).toHaveAttribute('data-style', 'journal')
    await writeFile(file, JSON.stringify({ style: 'mmo', game: '천하제일상 거상', broadcast: 'AFK' }))
    await expect(page.locator('html')).toHaveAttribute('data-style', 'mmo', { timeout: 8000 })
    await expect(page).toHaveURL(/\/overlay\?mode=wide&chat$/)
    await expect(page.getByText('자리 비움 상태입니다.')).toBeVisible()
    await expect(page.locator('#quest h1')).toHaveText('천하제일상 거상')
  } finally { await local.stop() }
})

test('an open OBS overlay reloads itself when the local server restarts', async ({ page }) => {
  const first: Server = await startServer({ port: 0, home, demo: true, log: () => {} })
  const port = first.port
  await page.goto(`http://127.0.0.1:${port}/overlay?mode=wide&chat`)
  await expect(page.locator('h1[data-field=game]')).toHaveText('REC-OBS 체험')
  await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true })
  await first.stop()
  // A restart (for example after updating the repo) gives a new liveSince; the page must load the new files.
  await new Promise(resolve => setTimeout(resolve, 50))
  const second: Server = await startServer({ port, home, demo: true, log: () => {} })
  try {
    await expect.poll(() => page.evaluate(() => (window as unknown as { kept?: boolean }).kept ?? false), { timeout: 8000 }).toBe(false)
    await expect(page.locator('h1[data-field=game]')).toHaveText('REC-OBS 체험')
  } finally { await second.stop() }
})
