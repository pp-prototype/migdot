// 렌즈: the request letter a person pastes into their own AI, and the reader for the md reply they bring back.
// No AI is called from the app. The reply format is one line per item so the reader can keep what it understands.
import { defaultTiers, TIER_NAMES, type Achievement, type Chore, type LensType, type Project, type Tier } from './lens.ts'

export type IntakeInput = { subject: string; goal: string; state: string; asOf: string }

const TYPES: LensType[] = ['AREA', 'PLAY', 'BOSS', 'SKILL', 'CREATE', 'FIRST', 'FINISH', 'REACH']
const NO_STATE = "알려 주지 않음. 처음 시작한다고 가정하고, 그 가정을 '## 추정'에 적는다"

export const playGuide = `게임에서는 게임 내 가이드와 퀘스트 순서를 확인하고 수락, 조건 충족, 지역 입장(AREA), 첫 공략, 보상 수령 중 독립적으로 확인 가능한 단계를 나눠 실제 선행 관계로 연결한다.
선택 탐구(PLAY)도 서로 다른 관점으로 2~4개 제안한다. 예를 들어 같은 적에게 기본 무기와 특이한 무기를 써서 공격 후 빈틈을 비교한다. 위험과 보상의 설계, 편의 장비가 줄이는 수고, 커뮤니티에서 유명해진 이유, 불편하지만 독특한 조작을 살펴본다. 제목에 비교 행동과 완료 기준을, 마지막 칸에 관찰할 질문과 그 의미를 쓴다. 인기나 개발 의도는 근거 없이 단정하지 않는다.
탐구는 필수 미션, 관문, 필수 경로의 선행에서 제외하고 탐구 점수 없이도 마지막 티어에 닿게 한다. 주간 숙제는 매주 다시 할 수 있는 5~15분짜리 행동 한 가지씩으로 쓴다.`

export function buildPrompt({ subject, goal, state, asOf }: IntakeInput): string {
  return `너는 ${subject}을(를) 깊이 아는 코치이자 조사원이다. 아래 목표를 ${asOf} 기준 최신 자료로 웹에서 직접 검색해 조사하고, 맨 아래 형식의 md로만 답하라. 형식 밖의 인사말이나 설명은 쓰지 않는다.

# 목표
- 대상: ${subject}
- 목표: ${goal}
- 기준 시점: ${asOf}
- 지금 상태: ${state.trim() || NO_STATE}

# 할 일
1. 공식 공지, 위키, 최근 공략을 검색해 목표의 달성 조건과 재료, 선행 조건을 확인한다. 확인하지 못한 수치는 '## 추정'에 적는다.
2. 목표가 얼마나 어려운지 1~5로 매기고 이유를 한 줄로 적는다.
3. 목표를 미션(업적)으로 나눈다. 미션은 활동량(예: "10시간 사냥")이 아니라 확인할 수 있는 결과(예: "다문천왕 250레벨")다. 먼저 할 것부터 차례로 적는다. 미션은 30개까지.
   - 점수: 100~20000. 큰 고비일수록 크게.
   - 시간: 그 미션만 하는 데 드는 순수 플레이 시간(최소~최대, 시간 단위). 선행 미션의 시간은 넣지 않는다.
   - 선행: 먼저 깨야 하는 미션의 제목을 그대로. 없으면 "없음".
   ${playGuide}
4. 매주 하면 미션을 앞당기는 숙제를 적는다. 1회 걸리는 분과, 채우는 미션의 제목을 적는다. 숙제는 10개까지.
5. 이 목표를 12주 시즌의 10단계 티어로 나눈다. 티어 이름은 아래 순서 그대로 쓰고, 점수 문턱은 오름차순이며 마지막은 미션 점수 합 이하다. 브론즈부터 챌린저까지 각 단계에 새로 달성한 상태를 한 문장으로 적는다. 구체적인 장소, 수량, 단계나 전직명을 쓰고 칭호와 감상은 쓰지 않는다. 예: "수련서 3권을 마치고 첫 사냥터에 진입했다." 예시 수치를 그대로 쓰지 말고 확인된 정보만 쓴다.
   - 모든 티어에 그 상태를 증명하는 필수 미션을 1~3개 적는다. 제목은 업적 목록 그대로 쓰고 여러 개면 세미콜론으로 나눈다. 이전 단계에서 이미 요구한 것은 반복하지 않는다. 선행 조건을 먼저 배치한다.
   - 마스터, 그랜드마스터, 챌린저에는 그 목표의 상징적인 고비가 되는 관문 미션을 하나씩 고른다(제목은 미션 목록과 똑같이).
6. 시작과 현재를 비교할 성장 지표 2~4개를 제안한다. 지금 상태에 명시된 시작값만 쓰고 알 수 없으면 - 로 둔다.
7. 근거로 쓴 자료의 제목과 URL을 적는다. URL은 링크 문법 없이 주소만 쓴다. 근거는 8개까지.

# 형식
유형은 AREA(지역 입장), PLAY(선택 탐구), BOSS(보스·콘텐츠 격파), SKILL(실력 검증), CREATE(만들기·제작), FIRST(처음 해 보기), FINISH(최종 완결), REACH(수치 도달) 가운데 하나다.

\`\`\`md
## 난이도
<1~5> | <이유 한 줄>

## 업적
- [유형] <제목> | +<점수>점 | <최소>~<최대>시간 | 선행: <제목>, <제목> 또는 없음 | 깨면: <새로 할 수 있게 되는 것 또는 탐구 질문과 의미>

## 숙제
- <제목> | <1회 분>분 | 채움: <업적 제목> 또는 없음

## 티어
${TIER_NAMES.map((name, i) => `- ${name} | <점수> | 관문: ${i >= 7 ? '<업적 제목>' : '없음'} | 상태: <구체적인 도달 상태> | 필수: <업적 제목>; <업적 제목>`).join('\n')}

## 성장 지표
- <비교 항목> | <시작값 또는 ->

## 근거
- <자료 제목> | <URL>

## 추정
- <확인하지 못한 수치나 가정>
\`\`\``
}

export type Answer = {
  metrics: NonNullable<Project['metrics']>
  difficulty: { level: number; why: string }
  achievements: Achievement[]; chores: Chore[]; tiers: Tier[] | null
  sources: { title: string; url: string }[]; assumptions: string[]
  unread: string[]; missing: string[]; tierNote: 'given' | 'auto' | 'rebuilt'
}

/** Undo what chat apps add when md is copied: code fences, backslash escapes, bold headings. */
function tidy(md: string) {
  return md
    .replace(/```(md|markdown)?/g, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!~&|<>])/g, '$1')
    .replace(/^(#{2,3})\s*(\*\*|__)(.+?)\2\s*$/gm, '$1 $3')
}

const cells = (line: string) => line.replace(/^[-*]\s*/, '').split('|').map(cell => cell.trim())
/** A plain address out of `[text](url)`, without the chat app's tracking tag. */
const address = (cell: string) => {
  const link = cell.match(/\[([^\]]*)\]\(([^)]+)\)/)
  return (link ? link[2] : cell).replace(/[?&]utm_source=[^&]*$/, '')
}
/** Commas inside parentheses belong to the title, e.g. "기억의서판(水) 20, …". */
const titlesIn = (text: string) => text.split(/,(?![^()]*\))/).map(t => t.trim()).filter(Boolean)
const stepOf = (points: number) => (points >= 8000 ? 3 : points >= 3000 ? 2 : 1)

export function readAnswer(md: string): Answer {
  const sections: Record<string, string[]> = {}
  let current = ''
  for (const raw of tidy(md).split('\n')) {
    const line = raw.trim()
    const head = line.match(/^#{2,3}\s*(.+)$/)
    if (head) { current = head[1].trim(); sections[current] = []; continue }
    if (current && line) sections[current].push(line)
  }
  const unread: string[] = [], missing: string[] = []
  const byTitle = new Map<string, string>()
  const achievements: Achievement[] = []
  const waiting: [Achievement, string][] = []
  for (const line of sections['업적'] ?? []) {
    const m = cells(line)
    const head = m[0]?.match(/^\[(\w+)\]\s*(.+)$/)
    const score = (m[1] ?? '').replace(/,/g, '').match(/^\+?\s*(\d+)\s*(점)?$/)
    const hours = (m[2] ?? '').match(/([\d.]+)\s*~\s*([\d.]+)/)
    if (!head || !TYPES.includes(head[1] as LensType) || !score || !hours) { unread.push(line); continue }
    const value = Number(score[1])
    const asPoints = score[2] === '점' || value >= 4
    const id = `a${achievements.length + 1}`
    const min = Number(hours[1]) * 60, max = Number(hours[2]) * 60
    const a: Achievement = {
      id, title: head[2], type: head[1] as LensType, reward: asPoints ? stepOf(value) : value, after: [],
      unlock: (m[4] ?? '').replace(/^깨면:\s*/, ''), estimate: { min, expected: Math.round((min + max) / 2), max }, confidence: 'low',
      ...(asPoints ? { points: value } : {}),
    }
    byTitle.set(a.title, id)
    achievements.push(a)
    waiting.push([a, (m[3] ?? '').replace(/^선행:\s*/, '')])
  }
  for (const [a, names] of waiting) {
    a.after = names === '없음' || !names ? [] : titlesIn(names).flatMap(name => {
      const id = byTitle.get(name)
      if (!id) missing.push(`'${a.title}'의 선행 '${name}'`)
      return id ? [id] : []
    })
  }
  const chores: Chore[] = []
  for (const line of sections['숙제'] ?? []) {
    const m = cells(line)
    const minutes = (m[1] ?? '').match(/(\d+)/)
    if (!m[0] || !minutes) { unread.push(line); continue }
    const feed = (m[2] ?? '').replace(/^채움:\s*/, '')
    const feeds = feed && feed !== '없음' ? byTitle.get(feed) : undefined
    if (feed && feed !== '없음' && !feeds) missing.push(`숙제 '${m[0]}'의 채움 '${feed}'`)
    chores.push({ id: `c${chores.length + 1}`, title: m[0], note: '', minutes: Number(minutes[1]), ...(feeds ? { feeds } : {}) })
  }
  let tiers: Tier[] | null = null
  let tierNote: Answer['tierNote'] = 'auto'
  const tierLines = sections['티어'] ?? []
  if (tierLines.length) {
    const read = tierLines.map(cells).map(([name, need, gate, state = '', required = '']) => ({
      outcome: state.replace(/^상태:\s*/, '').trim(),
      required: required.replace(/^필수:\s*/, '').split(';').map(x => x.trim()).filter(x => x && x !== '없음'),
      name, need: Number((need ?? '').replace(/[^\d]/g, '')), gate: (gate ?? '').replace(/^관문:\s*/, '') }))
    const ordered = read.length === TIER_NAMES.length && read.every((t, i) => t.name === TIER_NAMES[i] && t.need > 0 && (!i || t.need > read[i - 1].need))
    if (!ordered) tierNote = 'rebuilt'
    else {
      tierNote = 'given'
      tiers = read.map(t => {
        const tier: Tier = { need: t.need }
        if (t.gate && t.gate !== '없음') {
          tier.gate = byTitle.get(t.gate)
          if (!tier.gate) missing.push(`티어 '${t.name}'의 관문 '${t.gate}'`)
        }
        if (t.outcome) tier.outcome = t.outcome
        if (t.required.length) {
          tier.required = [...new Set(t.required.flatMap(title => {
            const id = byTitle.get(title)
            if (!id) missing.push(`티어 '${t.name}'의 필수 미션 '${title}'`)
            return id && id !== tier.gate ? [id] : []
          }))]
        }
        if (tier.outcome && !tier.gate && !tier.required?.length) missing.push(`티어 '${t.name}'의 필수 미션`)
        return tier
      })
    }
  }
  const [level, why] = cells(sections['난이도']?.[0] ?? '')
  return {
    metrics: (sections['성장 지표'] ?? []).slice(0, 4).map(cells).filter(([label]) => label).map(([label, value]) => ({
      label, start: value && value !== '-' ? value : '', current: '',
    })),
    difficulty: { level: Number(level) || 0, why: why ?? '' },
    achievements, chores, tiers, tierNote, unread, missing,
    sources: (sections['근거'] ?? []).map(cells).map(([title, url]) => ({ title: title ?? '', url: address(url ?? '') })),
    assumptions: (sections['추정'] ?? []).map(line => line.replace(/^[-*]\s*/, '')),
  }
}

/** A season project from a read reply. Tiers the reply did not give well are left to `tiersOf`'s automatic ladder. */
export function projectFromAnswer(a: Answer, o: { subject: string; goal: string; weeklyHours: number; now: Date; prompt: string; raw: string; photo?: string }): Project {
  const at = o.now.toISOString()
  const rewards = a.achievements.reduce((sum, x) => sum + x.reward, 0)
  return {
    id: crypto.randomUUID(), subject: o.subject, goal: o.goal, createdAt: at, resetWeekday: 0, weeklyHours: o.weeklyHours,
    startLevel: 1, maxLevel: 1 + rewards, focus: 1 + rewards, focusSetAt: at, status: 'active',
    metrics: a.metrics, achievements: a.achievements, chores: a.chores, presses: [], clears: [], captures: [], focusHistory: [],
    season: { startAt: at, weeks: 12 }, tiers: a.tiers ?? defaultTiers(a.achievements),
    analysis: { prompt: o.prompt, raw: o.raw, at }, ...(o.photo ? { photo: o.photo } : {}),
  }
}
