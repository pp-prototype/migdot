import { type Answer, type Day, type Phase, type PortCriteria, type QuestionKey, type SustainCheck, type Workspace } from './model'
import { setDestination } from './status'
import { addPort, noCriteria } from './voyage'

/* ---- 항로 설계: a goal laid out as ports toward a destination, plus a light sustainability check ---- */

export type ChapterKind = 'settle' | 'below' | 'hold' | 'keep'
/** A chapter from the proposal's journey. Weights are left for the user; the app never prescribes one. */
export type Chapter = { key: string; title: string; note: string; kind: ChapterKind; minDays: number | null; holdWeeks: number | null }

export const chapters: Chapter[] = [
  { key: 'settle', title: '생활의 정착', note: '새로운 식생활을 2주 동안 겪어 보기', kind: 'settle', minDays: 14, holdWeeks: null },
  { key: 'first', title: '첫 번째 변화', note: '처음 정한 평균 아래로 들어서기', kind: 'below', minDays: null, holdWeeks: null },
  { key: 'beyond', title: '이전 기록을 넘어서', note: '정한 범위에 닿고 4주 지키기', kind: 'hold', minDays: null, holdWeeks: 4 },
  { key: 'new', title: '새로운 영역', note: '체중과 생활 만족도를 다시 살펴보기', kind: 'below', minDays: null, holdWeeks: null },
  { key: 'light', title: '가벼워진 일상', note: '몸의 기능과 생활 만족도 확인하기', kind: 'below', minDays: null, holdWeeks: null },
  { key: 'life', title: '새로운 생활', note: '의료진과 정한 유지 범위에서 지내기', kind: 'keep', minDays: null, holdWeeks: 4 },
]

/** One port as the user shapes it in the planner: kg values stay null until the user writes them. */
export type PlannedPort = { key: string; title: string; note: string; kind: ChapterKind; minDays: number | null; avgMin: number | null; avgMax: number | null; holdWeeks: number | null }

export const plannedFrom = (c: Chapter): PlannedPort => ({ key: c.key, title: c.title, note: c.note, kind: c.kind, minDays: c.minDays, avgMin: null, avgMax: null, holdWeeks: c.holdWeeks })

/** Chapters not yet on the route, matched by title, so planning again never doubles a port. */
export function openChapters(ws: Workspace): Chapter[] {
  const taken = new Set(ws.ports.map(p => p.title.trim()))
  return chapters.filter(c => !taken.has(c.title))
}

/**
 * Asked by the user, never applied on its own: split the way from the current 7-day average to the
 * destination into equal steps, one per weighted port, rounded to 0.5kg. A plan the user edits, not a prescription.
 */
export function spreadTargets(current: number, target: number, ports: PlannedPort[]): PlannedPort[] {
  const weighted = ports.filter(p => p.kind !== 'settle')
  if (!weighted.length || !Number.isFinite(current) || !Number.isFinite(target) || current === target) return ports
  const round = (v: number) => Math.round(v * 2) / 2
  const step = (target - current) / weighted.length
  let i = 0
  return ports.map(p => {
    if (p.kind === 'settle') return p
    i += 1
    const v = round(current + step * i)
    if (p.kind === 'below') return { ...p, avgMin: null, avgMax: v }
    // hold and keep: a band of ±1kg around the step, the last one ending at the destination
    return { ...p, avgMin: round(v - 1), avgMax: round(v + 1) }
  })
}

export function criteriaOf(p: PlannedPort): PortCriteria {
  return { ...noCriteria(), minDays: p.minDays, avgMin: p.kind === 'below' ? null : p.avgMin, avgMax: p.avgMax, holdWeeks: p.holdWeeks }
}

/* ---- 지속 가능성 문진: a few taps, no score, nothing blocks the plan ---- */

export type Question = { key: QuestionKey; text: string; concern: Answer; tip: string }

export const questions: Question[] = [
  { key: 'meals', text: '지금 정한 식사량을 석 달 뒤에도 이어 갈 수 있을 것 같나요?', concern: 'no', tip: '석 달 뒤에도 먹을 수 있는 양으로 약속을 고쳐 보세요. 천천히 가도 항적은 남습니다.' },
  { key: 'hunger', text: '배고픔을 참으며 버티는 날이 일주일에 사흘 넘게 있나요?', concern: 'yes', tip: "허기가 남는 날을 위해 '허용된 음식으로 보충하기' 약속을 두면 덜 버티게 됩니다." },
  { key: 'rest', text: '쉬어 가는 정박일이 계획에 들어 있나요?', concern: 'no', tip: '일주일에 하루쯤은 정박일로 두세요. 정박일에는 운동 약속이 빠집니다.' },
  { key: 'enjoy', text: '좋아하는 음식을 즐길 자리가 계획에 있나요?', concern: 'no', tip: "'좋아하는 메인 메뉴 즐기기'처럼 즐거움도 약속에 넣어 두면 오래 갑니다." },
  { key: 'rush', text: '정해 둔 날짜까지 서둘러 도착해야 하나요?', concern: 'yes', tip: '기항지에는 기한이 없습니다. 날짜보다 이어 갈 수 있는 속도를 먼저 보세요.' },
  { key: 'medical', text: '진료 중인 질환이나 의료진이 정한 식사·운동 제한이 있나요?', concern: 'yes', tip: '의료진과 정한 기준이 항적의 어떤 계획보다 먼저입니다. 설정의 제한 메모에 적어 두세요.' },
]

export const answerLabels: Record<Answer, string> = { yes: '네', unsure: '잘 모르겠어요', no: '아니요' }

export type SustainReading = { state: 'steady' | 'adjust' | 'unanswered'; title: string; tips: string[]; answered: number }

/** Concerns become suggestions. Unsure is not a concern. It never grades the user or blocks the plan. */
export function readCheck(check: SustainCheck | null | undefined): SustainReading {
  const answers = check?.answers ?? {}
  const answered = questions.filter(q => answers[q.key]).length
  if (!answered) return { state: 'unanswered', title: '지속 가능성 점검 전', tips: [], answered }
  const tips = questions.filter(q => answers[q.key] === q.concern).map(q => q.tip)
  return tips.length
    ? { state: 'adjust', title: `살펴볼 곳 ${tips.length}곳`, tips, answered }
    : { state: 'steady', title: '이어 갈 수 있는 항로', tips, answered }
}

export const latestCheck = (ws: Workspace): SustainCheck | null => ws.sustain?.at(-1) ?? null

/* ---- saving the plan ---- */

export type PlanInput = {
  destination: { title: string; targetKg: number | null; note: string }
  purpose: string
  phase: Phase
  ports: PlannedPort[]
  answers: SustainCheck['answers']
}

/**
 * Saves the destination, the reason, the phase and the new ports in one change. Ports already on the route
 * are left as they are, arrivals included. A check taken twice in a day keeps the later answers.
 */
export function applyPlan(ws: Workspace, input: PlanInput, today: Day): Workspace {
  let next = setDestination(ws, input.destination)
  const purpose = input.purpose.trim()
  if (purpose !== ws.purpose.content.trim()) next = { ...next, purpose: { ...next.purpose, content: purpose } }
  next = { ...next, settings: { ...next.settings, phase: input.phase } }
  const taken = new Set(ws.ports.map(p => p.title.trim()))
  for (const p of input.ports) {
    if (taken.has(p.title.trim())) continue
    if (p.kind !== 'settle' && p.avgMin === null && p.avgMax === null) throw new Error(`'${p.title}'의 평균 체중 조건을 적거나 이 기항지를 빼 주세요.`)
    next = addPort(next, { title: p.title, note: p.note, criteria: criteriaOf(p) }, today)
    taken.add(p.title.trim())
  }
  if (Object.keys(input.answers).length) {
    const kept = (next.sustain ?? []).filter(c => c.day !== today)
    next = { ...next, sustain: [...kept, { day: today, answers: { ...input.answers } }] }
  }
  return next
}

/* ---- a healthy pace: general guidance shown to help the user write numbers, never applied on its own ---- */

/** Widely used public-health guidance for gradual loss: about 0.5–1kg a week. Not a prescription. */
export const HEALTHY_PACE = { min: 0.5, max: 1 } as const
/** A first step of about 3% of body weight, a month or two at a healthy pace. */
export const STEP_SHARE = 0.03

const half = (v: number) => Math.round(v * 2) / 2

/** Weeks from one 7-day average to a lighter one at a healthy pace; null when it is not a loss. */
export function healthyWeeks(fromKg: number, toKg: number): { min: number; max: number } | null {
  const gap = fromKg - toKg
  if (!Number.isFinite(gap) || gap <= 0) return null
  return { min: Math.ceil(gap / HEALTHY_PACE.max), max: Math.ceil(gap / HEALTHY_PACE.min) }
}

/**
 * Asked by the user when they do not know what to write: each weighted port about 3% lighter than the one before,
 * never past the destination weight. Hold and keep ports get a ±1kg band around their step.
 */
export function healthySteps(current: number, target: number | null, ports: PlannedPort[]): PlannedPort[] {
  if (!Number.isFinite(current)) return ports
  const step = Math.max(1, half(current * STEP_SHARE))
  let value = current
  return ports.map(p => {
    if (p.kind === 'settle') return p
    if (p.kind === 'keep') {
      const center = target ?? value
      return { ...p, avgMin: half(center - 1), avgMax: half(center + 1) }
    }
    value = half(target === null ? value - step : Math.max(target, value - step))
    if (p.kind === 'below') return { ...p, avgMin: null, avgMax: value }
    return { ...p, avgMin: half(value - 1), avgMax: half(value + 1) }
  })
}

/** The arrival rule in one plain sentence, as the user would say it. */
export function arrivalSentence(p: PlannedPort, showKg: boolean): string {
  const k = (v: number) => (showKg ? `${v.toFixed(1)}kg` : '정한 값')
  if (p.kind === 'settle') return p.minDays ? `이 기항지를 정한 날부터 ${p.minDays}일이 지나면 도착을 확인할 수 있어요` : '항해 일수를 적어 주세요'
  if (p.kind === 'below') return p.avgMax === null ? '도착 기준 체중을 적어 주세요' : `최근 7일 평균 체중이 ${k(p.avgMax)} 이하가 되면 도착을 확인할 수 있어요`
  if (p.avgMin === null && p.avgMax === null) return '머물 범위를 적어 주세요'
  const range = p.avgMin !== null && p.avgMax !== null ? `${k(p.avgMin)}에서 ${k(p.avgMax)} 사이` : p.avgMax !== null ? `${k(p.avgMax)} 이하` : `${k(p.avgMin!)} 이상`
  const weeks = p.holdWeeks ? `에 ${p.holdWeeks}주 동안 머물면` : '에 들어오면'
  return `최근 7일 평균 체중이 ${range}${weeks} 도착을 확인할 수 있어요`
}
