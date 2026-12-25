// One-time setup on the broadcast computer: saves the device key and registers the rec-obs:// link on Windows.
// npm run rec-obs:setup -- --key <key> --url <supabase url> --publishable <publishable key>
// npm run rec-obs:setup -- --obs-password <password> [--obs-port 4455]   (only saves the OBS WebSocket settings)
// npm run rec-obs:setup -- --uninstall
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homeDir, parseArgs } from './core.mjs'

const args = parseArgs(process.argv.slice(2))
const home = typeof args.home === 'string' ? args.home : homeDir()
const repo = fileURLToPath(new URL('../../', import.meta.url)).replace(/[\\/]$/, '')
const regKey = 'HKCU\\Software\\Classes\\rec-obs'

async function envValue(name) {
  for (const file of ['.env.local', '.env']) {
    try {
      const line = (await readFile(join(repo, file), 'utf8')).split(/\r?\n/).find(l => l.startsWith(`${name}=`))
      if (line) return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '')
    } catch { /* missing file */ }
  }
  return ''
}

async function uninstall() {
  if (process.platform === 'win32') {
    try { execFileSync('reg', ['delete', regKey, '/f'], { stdio: 'ignore' }) } catch { /* not registered */ }
  }
  for (const file of ['config.json', 'launch.cmd', 'rec-obs.reg', 'last-overlay.json', 'layout.json']) await rm(join(home, file), { force: true })
  console.log(`REC-OBS 연결과 rec-obs:// 등록을 해제했습니다. 사용량 기록은 남겨 둡니다: ${join(home, 'usage')}`)
  console.log('MIG DOT REC-OBS 화면의 연결된 컴퓨터 목록에서도 이 컴퓨터를 삭제하세요.')
}

async function install() {
  const deviceKey = String(args.key ?? '')
  const supabaseUrl = String(args.url ?? await envValue('VITE_SUPABASE_URL')).replace(/\/$/, '')
  const publishableKey = String(args.publishable ?? await envValue('VITE_SUPABASE_PUBLISHABLE_KEY'))
  if (!/^recobs_[0-9a-f]{64}$/.test(deviceKey)) throw new Error('--key 값이 올바르지 않습니다. MIG DOT에서 발급한 연결 키 전체를 붙여 넣으세요.')
  let parsed
  try { parsed = new URL(supabaseUrl) } catch { throw new Error('--url(Supabase 주소)을 확인하세요.') }
  if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1') throw new Error('Supabase 주소는 https여야 합니다.')
  if (!publishableKey || publishableKey.startsWith('sb_secret_')) throw new Error('--publishable에는 공개(publishable) 키만 넣으세요. secret 키는 쓰지 않습니다.')

  // Confirm the key before saving anything.
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/rec_obs_pull`, {
    method: 'POST', headers: { apikey: publishableKey, 'content-type': 'application/json' },
    body: JSON.stringify({ device_key: deviceKey }), signal: AbortSignal.timeout(10000),
  }).catch(error => { throw new Error(`Supabase에 연결하지 못했습니다: ${error.message}`) })
  if (!response.ok) throw new Error(`Supabase 응답 ${response.status}. 마이그레이션 적용 여부와 주소·키를 확인하세요.`)
  if (await response.json() === null) throw new Error('연결 키를 확인하지 못했습니다. 삭제되었거나 REC-OBS 권한이 없는 계정의 키입니다.')

  await mkdir(home, { recursive: true })
  // Reinstalling keeps a saved OBS password; --obs-password here sets it in the same step.
  let previous = null
  try { previous = JSON.parse(await readFile(join(home, 'config.json'), 'utf8')) } catch { /* first install */ }
  const obs = {
    obsPassword: typeof args['obs-password'] === 'string' ? args['obs-password'] : previous?.obsPassword ?? '',
    obsPort: Number(args['obs-port'] ?? previous?.obsPort ?? 4455),
  }
  await writeFile(join(home, 'config.json'), JSON.stringify({ supabaseUrl, publishableKey, deviceKey, ...obs }, null, 2), 'utf8')
  console.log(`연결 키 확인 완료. 설정 저장: ${join(home, 'config.json')}`)

  if (process.platform !== 'win32') {
    console.log('Windows가 아니므로 rec-obs:// 등록은 건너뜁니다. 실행: npm run rec-obs')
    return
  }
  const launcher = join(home, 'launch.cmd')
  await writeFile(launcher, [
    '@echo off', 'title REC-OBS', `cd /d "${repo}"`,
    `"${process.execPath}" "${join(repo, 'local', 'rec-obs', 'server.mjs')}"`,
    'if errorlevel 1 pause', '',
  ].join('\r\n'), 'utf8')
  // The link argument is ignored: a rec-obs:// link can only start this local server.
  const reg = (value) => value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  const regFile = join(home, 'rec-obs.reg')
  // reg import expects UTF-16LE with a byte order mark; the repo path may contain Korean.
  await writeFile(regFile, '﻿' + [
    'Windows Registry Editor Version 5.00', '',
    `[${regKey.replace('HKCU', 'HKEY_CURRENT_USER')}]`, '@="URL:REC-OBS"', '"URL Protocol"=""', '',
    `[${regKey.replace('HKCU', 'HKEY_CURRENT_USER')}\\shell\\open\\command]`, `@="${reg(`"${launcher}"`)}"`, '',
  ].join('\r\n'), 'utf16le')
  execFileSync('reg', ['import', regFile], { stdio: 'ignore' })
  await rm(regFile, { force: true })
  console.log('rec-obs:// 링크를 등록했습니다. 이제 이 컴퓨터의 MIG DOT REC-OBS 화면에서 Launch를 누르면 CMD 창으로 서버가 실행됩니다.')
  console.log('처음 누를 때 브라우저가 "REC-OBS를 여시겠습니까?"라고 물으면 "항상 허용"을 체크하세요.')
}

/**
 * Saves the OBS WebSocket password so the broadcast clock can follow OBS. It stays in this computer's config.json
 * (never sent anywhere); the local server reads it at start.
 */
async function saveObs() {
  const file = join(home, 'config.json')
  let config
  try { config = JSON.parse(await readFile(file, 'utf8')) } catch { config = null }
  if (!config?.deviceKey && !args.key) throw new Error('먼저 MIG DOT에서 발급한 연결 키로 설치하세요. 그다음 --obs-password만 따로 저장할 수 있습니다.')
  const port = Number(args['obs-port'] ?? config.obsPort ?? 4455)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--obs-port 값을 확인하세요.')
  config.obsPassword = args['obs-password'] === true ? '' : String(args['obs-password'])
  config.obsPort = port
  await writeFile(file, JSON.stringify(config, null, 2), 'utf8')
  console.log(`OBS WebSocket 설정을 저장했습니다 (포트 ${port}). 다음 Launch부터 OBS 송출·녹화 시작이 방송 시계의 0이 됩니다.`)
}

try {
  if (args.uninstall) await uninstall()
  else if (args['obs-password'] !== undefined && !args.key) await saveObs()
  else await install()
} catch (error) {
  console.error(`[실패] ${error.message}`)
  process.exitCode = 1
}
