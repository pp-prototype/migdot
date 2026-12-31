import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import { projectFromAnswer, readAnswer } from '../../../supabase/functions/_shared/lens-answer.ts'
import type { LensWorkspace, Press, Project } from '../../../supabase/functions/_shared/lens.ts'
import geosangReply from './samples/geosang.md?raw'

const DAY = 86_400_000

/** One press of `chore` in each of the `weeks` periods before this one. */
function pastWeeks(chore: string, weeks: number, now: Date): Press[] {
  return Array.from({ length: weeks }, (_, i) => {
    const at = new Date(now.getTime() - (i + 1) * 7 * DAY)
    return { chore, day: seoulDay(at), at: at.toISOString() }
  })
}

/** A stand-in photo for the preview: a warm room with an amp, drawn as SVG. */
const roomPhoto = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300">
<defs><radialGradient id="l" cx=".68" cy=".38" r=".75"><stop offset="0" stop-color="#f6c27a"/><stop offset=".4" stop-color="#9a5a3a"/><stop offset="1" stop-color="#1c1420"/></radialGradient></defs>
<rect width="480" height="300" fill="url(#l)"/><rect y="230" width="480" height="70" fill="#2a1f1a"/>
<rect x="300" y="140" width="130" height="110" fill="#1b1b1b"/><rect x="312" y="165" width="106" height="72" fill="#3b3b3b"/><rect x="300" y="140" width="130" height="14" fill="#c9a13a"/>
<g transform="translate(170 190) rotate(-31)"><ellipse rx="58" ry="40" fill="#b8322f"/><ellipse cx="-48" cy="6" rx="40" ry="30" fill="#b8322f"/><rect x="40" y="-7" width="170" height="14" fill="#6b4628"/><rect x="205" y="-10" width="30" height="20" fill="#e8e0cc"/></g></svg>`)

/** The 거상 season read from a real reply, three weeks in: five missions cleared (9,000점, 실버). */
function geosang(now: Date): Project {
  const started = new Date(now.getTime() - 20 * DAY)
  const p = projectFromAnswer(readAnswer(geosangReply), { subject: '천하제일상 거상', goal: '각성 다문천왕 만들기', weeklyHours: 3, now: started, prompt: '', raw: geosangReply })
  const done = ['화포장 오문 사냥터 진입', '무도장 개인전 30단계 격파', '다문천왕 230레벨 달성', '신수부 현무 확보', '각성석 5개 확보']
  const clears = done.map((title, i) => {
    const at = new Date(started.getTime() + (i + 1) * 3 * DAY)
    return { achievement: p.achievements.find(a => a.title === title)!.id, day: seoulDay(at), at: at.toISOString(), minutes: null }
  })
  // Twenty presses in the two weeks before this one, and 민쿤의 부탁 this week.
  const past = [...p.chores.map(c => pastWeeks(c.id, 1, now)[0]), ...p.chores.slice(0, 7).map(c => pastWeeks(c.id, 2, now)[1])]
  const thisWeek = p.chores.find(c => c.title === '민쿤의 부탁 주간 퀘스트')!
  return { ...p, id: 'geosang', metrics: [
    { label: '다문천왕', start: '220레벨', current: '230레벨' },
    { label: '무도장 개인전', start: '20단계', current: '30단계' },
  ], resetWeekday: 4, clears, presses: [...past, { chore: thisWeek.id, day: seoulDay(now), at: now.toISOString() }] }
}

export function sampleWorkspace(now: Date): LensWorkspace {
  const ampAt = new Date(now.getTime() - 22 * DAY), coverAt = new Date(now.getTime() - 11 * DAY)
  const guitarStart = new Date(now.getTime() - 23 * DAY).toISOString()
  const guitar: Project = {
    id: 'guitar', subject: '일렉기타', goal: '좋아하는 곡 한 곡 완주', createdAt: guitarStart, resetWeekday: 0, weeklyHours: 3,
    startLevel: 1, maxLevel: 12, focus: 6, focusSetAt: guitarStart, status: 'active',
    achievements: [
      { id: 'full', title: '목표곡 처음부터 끝까지 녹음', type: 'FINISH', reward: 3, after: ['riff'], icon: 'trophy', prep: 6, unlock: '목표곡 완주' },
      { id: 'riff', title: '1절 리프 BPM 100', type: 'SKILL', reward: 1, after: [], icon: 'note', prep: 5, unlock: '1절을 원곡 속도로' },
      { id: 'amp', memory: { featured: true, note: '처음으로 앰프에서 내 기타 소리가 났다.' }, title: '앰프 연결해서 첫 소리', type: 'FIRST', reward: 1, after: [], icon: 'amp', unlock: '소리 내는 법을 앎' },
      { id: 'cover', title: '첫 커버 30초 녹음', type: 'CREATE', reward: 1, after: [], icon: 'guitar', unlock: '녹음해서 들어 보기' },
    ],
    chores: [
      { id: 'metro', title: '메트로놈 +5', note: '연습 15분', minutes: 15, feeds: 'riff', icon: 'metro' },
      { id: 'loop', title: '리프 구간 반복', note: '10회', minutes: 10, feeds: 'riff', icon: 'loop' },
      { id: 'stretch', title: '손가락 스트레칭', note: '아프면 쉬기', minutes: 5, icon: 'hand' },
      { id: 'listen', title: '녹음 들어보기', note: '1회', minutes: 5, feeds: 'riff', icon: 'ear' },
      { id: 'power', title: '파워코드 전환', note: '5분', minutes: 5, icon: 'note' },
      { id: 'chromatic', title: '크로매틱', note: '10분', minutes: 10, icon: 'metro' },
    ],
    presses: [...pastWeeks('stretch', 3, now), ...pastWeeks('chromatic', 3, now), ...pastWeeks('metro', 3, now), ...pastWeeks('power', 3, now), ...pastWeeks('loop', 3, now)],
    clears: [
      { achievement: 'amp', day: seoulDay(ampAt), at: ampAt.toISOString(), minutes: 30 },
      { achievement: 'cover', day: seoulDay(coverAt), at: coverAt.toISOString(), minutes: 90 },
    ],
    captures: [{ achievement: 'amp', path: roomPhoto, at: ampAt.toISOString() }],
    focusHistory: [],
  }
  return { version: 1, activeProject: 'geosang', projects: [geosang(now), guitar] }
}
