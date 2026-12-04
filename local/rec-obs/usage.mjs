// Summarizes recorded REC-OBS sessions: npm run rec-obs:usage
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { formatBytes, formatDuration, homeDir, parseArgs } from './core.mjs'

const args = parseArgs(process.argv.slice(2))
const dir = join(typeof args.home === 'string' ? args.home : homeDir(), 'usage')
let files = []
try { files = (await readdir(dir)).filter(name => name.endsWith('.json')).sort() } catch { /* no sessions yet */ }
const sessions = []
for (const name of files) {
  try { sessions.push(JSON.parse(await readFile(join(dir, name), 'utf8'))) } catch { /* skip a partial file */ }
}
if (!sessions.length) {
  console.log(`기록된 세션이 없습니다 (${dir}). Launch로 서버를 실행하면 1분마다 기록됩니다.`)
} else {
  console.log(`REC-OBS 사용량 기록 (${dir})\n`)
  for (const s of sessions) {
    console.log(`${s.startedAt.slice(0, 16).replace('T', ' ')} · ${formatDuration(s.durationSeconds).padEnd(8)} · 간격 ${s.intervalSeconds}초 · 요청 ${s.requests}건(실패 ${s.failures}) · 받음 ${formatBytes(s.receivedBytes)} · 보냄 ${formatBytes(s.sentBytes)}`)
  }
  const seconds = sessions.reduce((sum, s) => sum + s.durationSeconds, 0)
  const received = sessions.reduce((sum, s) => sum + s.receivedBytes, 0)
  const requests = sessions.reduce((sum, s) => sum + s.requests, 0)
  console.log(`\n합계: ${sessions.length}회 · ${formatDuration(seconds)} · 요청 ${requests}건 · 받음 ${formatBytes(received)}`)
  if (seconds >= 60) {
    const perHour = received / seconds * 3600
    console.log(`실측 기준: 1시간 ${formatBytes(Math.round(perHour))} · 매일 4시간 한 달 ${formatBytes(Math.round(perHour * 4 * 30))}`)
    console.log('Supabase 무료 플랜 송신 한도와 비교하세요. 대시보드의 Usage 화면 수치가 최종 기준입니다.')
  }
}
