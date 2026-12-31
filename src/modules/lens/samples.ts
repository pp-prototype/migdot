import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import type { LensWorkspace, Press, Project } from '../../../supabase/functions/_shared/lens.ts'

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

export function sampleWorkspace(now: Date): LensWorkspace {
  const started = new Date(now.getTime() - 41 * DAY).toISOString()
  const maple: Project = {
    id: 'maple', subject: '메이플스토리', goal: '검은마법사 솔로 격파', createdAt: started, resetWeekday: 4, weeklyHours: 6,
    startLevel: 7, maxLevel: 30, focus: 10, focusSetAt: started, status: 'active',
    achievements: [
      { id: 'will', title: '하드 윌 첫 격파', type: 'BOSS', reward: 2, after: ['lucid'], icon: 'demon', prep: 5, unlock: '초점 Lv.10 도달 경로', estimate: { min: 120, expected: 240, max: 600 }, confidence: 'low' },
      { id: 'lucid', title: '하드 루시드 첫 격파', type: 'BOSS', reward: 1, after: [], icon: 'moth', prep: 4, unlock: '하드 윌 도전 가능', estimate: { min: 60, expected: 180, max: 420 }, confidence: 'low' },
      { id: 'sym', title: '아케인 심볼 Lv.20', type: 'REACH', reward: 1, after: [], icon: 'gem', prep: 5, unlock: '사냥 효율 상승' },
      { id: 'union', title: '유니온 6000', type: 'REACH', reward: 1, after: [], icon: 'shield', unlock: '공격대 보너스 칸' },
    ],
    chores: [
      { id: 'daily', title: '아케인 일퀘', note: '주 합계', minutes: 90, feeds: 'lucid', icon: 'moon' },
      { id: 'epic', title: '에픽 던전', note: '주 1회', minutes: 30, feeds: 'sym', icon: 'key' },
      { id: 'will-normal', title: '노멀 윌', note: '주간 보스', minutes: 20, feeds: 'lucid', icon: 'sword' },
      { id: 'verus', title: '카오스 벨룸', note: '주간 보스', minutes: 15, icon: 'skull' },
      { id: 'papu', title: '카오스 파풀', note: '주간 보스', minutes: 10, icon: 'flame' },
      { id: 'park', title: '몬파 익스트림', note: '주 1회', minutes: 20, feeds: 'sym', icon: 'tree' },
    ],
    // 47 presses in past weeks: 짬 Lv.4 and 7 of 10. Two feed 루시드, four feed 심볼.
    presses: [...pastWeeks('verus', 21, now), ...pastWeeks('papu', 20, now), ...pastWeeks('daily', 2, now), ...pastWeeks('epic', 4, now)],
    clears: [], captures: [], focusHistory: [],
  }
  const ampAt = new Date(now.getTime() - 22 * DAY), coverAt = new Date(now.getTime() - 11 * DAY)
  const guitarStart = new Date(now.getTime() - 23 * DAY).toISOString()
  const guitar: Project = {
    id: 'guitar', subject: '일렉기타', goal: '좋아하는 곡 한 곡 완주', createdAt: guitarStart, resetWeekday: 0, weeklyHours: 3,
    startLevel: 1, maxLevel: 12, focus: 6, focusSetAt: guitarStart, status: 'active',
    achievements: [
      { id: 'full', title: '목표곡 처음부터 끝까지 녹음', type: 'FINISH', reward: 3, after: ['riff'], icon: 'trophy', prep: 6, unlock: '목표곡 완주' },
      { id: 'riff', title: '1절 리프 BPM 100', type: 'SKILL', reward: 1, after: [], icon: 'note', prep: 5, unlock: '1절을 원곡 속도로' },
      { id: 'amp', title: '앰프 연결해서 첫 소리', type: 'FIRST', reward: 1, after: [], icon: 'amp', unlock: '소리 내는 법을 앎' },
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
  return { version: 1, activeProject: 'maple', projects: [maple, guitar] }
}
