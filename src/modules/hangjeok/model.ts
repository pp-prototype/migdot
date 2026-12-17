import { randomId } from '../../shared/lib/uuid'

/** 'YYYY-MM-DD' in the user's time zone (Asia/Seoul for now). */
export type Day = string

/** 순항 (an ordinary day) · 정박 (a rest/recovery day) · 기항 (a special day: eating out, an event). */
export type Mode = 'cruise' | 'anchor' | 'port'
/** An absent log means "not logged yet"; it is never stored and never counted as a failure. */
export type LogStatus = 'completed' | 'partial' | 'not_completed' | 'not_applicable'
/** 전진 항해 (losing) · 유지 항해 (keeping). Keeping never asks for a lower weight. */
export type Phase = 'cut' | 'keep'

/** A life rule ("작은 약속"). Rules are archived, never deleted, so old logs keep their meaning. */
export type Rule = { id: string; title: string; modes: Mode[]; activeFrom: Day; archivedAt: Day | null }
export type RuleLog = { ruleId: string; day: Day; status: LogStatus }
export type DayEntry = { day: Day; mode: Mode }

export type Measurement = {
  id: string
  day: Day
  /** 'HH:MM' local time; the latest one wins when no representative is chosen. */
  time: string
  weightKg: number
  source: 'manual' | 'scale' | 'inbody'
  conditions: string
  representative: boolean
}

export type PortCriteria = {
  /** Days at sea since the port was set before it can be reached. */
  minDays: number | null
  /** 7-day average range in kg. */
  avgMin: number | null
  avgMax: number | null
  /** Whole weeks the average must stay in range. */
  holdWeeks: number | null
}
export type PortStatus = 'sailing' | 'reached' | 'held'
/** A chapter of the voyage ("기항지"). */
export type Port = {
  id: string
  title: string
  note: string
  since: Day
  criteria: PortCriteria
  status: PortStatus
  version: number
  /** Earlier titles and criteria, kept when the port is edited. */
  history: { at: Day; title: string; criteria: PortCriteria; version: number }[]
}
/** Kept forever: a later weight gain never removes an arrival. */
export type Arrival = { id: string; portId: string; version: number; title: string; at: Day; evidence: string }

export type ReturnTrigger = 'overate' | 'missed' | 'weight' | 'tired'
export type ReturnStatus = 'open' | 'planned' | 'resumed' | 'dismissed'
export type ReturnLog = {
  id: string
  trigger: ReturnTrigger
  status: ReturnStatus
  openedAt: Day
  nextAction: string
  plannedAt: Day | null
  resumedAt: Day | null
}

export type ReviewDecision = 'keep' | 'revise' | 'switch_keep' | 'hold'
export type ReviewSnapshot = {
  avg: number | null
  previousAvg: number | null
  delta: number | null
  measuredDays: number
  completed: number
  partial: number
  recorded: number
  unlogged: number
  returns: number
}
export type Review = { id: string; start: Day; end: Day; snapshot: ReviewSnapshot; decision: ReviewDecision; note: string; at: Day }

export type Settings = {
  onboarded: boolean
  /** 1 = Monday … 7 = Sunday. */
  reviewDay: number
  weightVisible: boolean
  showDailyPoints: boolean
  phase: Phase
  /** Optional plan path drawn as a dashed line; it is the user's plan, not a prediction. */
  baselineKg: number | null
  constraints: string
  /** The far goal the ports lead to. Added after v1; older logbooks lack it. */
  destination?: Destination
}

/** 목적지: the long-term goal. A target weight is optional; a voyage can aim at a way of living. */
export type Destination = { title: string; targetKg: number | null; note: string }

/** 지속 가능성 문진 answers, one per day. Added after v1; older logbooks lack it. */
export type Answer = 'yes' | 'unsure' | 'no'
export type QuestionKey = 'meals' | 'hunger' | 'rest' | 'enjoy' | 'rush' | 'medical'
export type SustainCheck = { day: Day; answers: Partial<Record<QuestionKey, Answer>> }

/**
 * 항해 사진: the file sits in the private hangjeok-photos bucket (`path`), the logbook keeps only this.
 * The stamp is never stored: it is worked out from `takenAt` each time, so renaming a port renames old stamps too.
 */
export type VoyagePhoto = {
  id: string
  path: string
  takenAt: Day
  /** 'HH:MM' from the photo's EXIF, when it had one. */
  takenTime: string | null
  width: number
  height: number
  note: string
  /** Shown in the 선교 slideshow. A photo kept only for oneself is switched off. */
  onSlide: boolean
  addedAt: Day
}

export type Workspace = {
  version: 1
  settings: Settings
  purpose: { content: string; visible: boolean }
  rules: Rule[]
  logs: RuleLog[]
  days: DayEntry[]
  measurements: Measurement[]
  ports: Port[]
  arrivals: Arrival[]
  returns: ReturnLog[]
  reviews: Review[]
  sustain?: SustainCheck[]
  /** Added after v1; older logbooks lack it. */
  photos?: VoyagePhoto[]
}

export function emptyWorkspace(): Workspace {
  return {
    version: 1,
    settings: { onboarded: false, reviewDay: 7, weightVisible: true, showDailyPoints: true, phase: 'cut', baselineKg: null, constraints: '' },
    purpose: { content: '', visible: true },
    rules: [], logs: [], days: [], measurements: [], ports: [], arrivals: [], returns: [], reviews: [],
  }
}

const lists = ['rules', 'logs', 'days', 'measurements', 'ports', 'arrivals', 'returns', 'reviews'] as const

export function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false
  const w = value as Record<string, unknown>
  const settings = w.settings as Record<string, unknown> | undefined
  const purpose = w.purpose as Record<string, unknown> | undefined
  return w.version === 1 && !!settings && typeof settings.onboarded === 'boolean' && !!purpose && typeof purpose.content === 'string'
    && lists.every(key => Array.isArray(w[key]))
}

export const newId = () => randomId()

/* ---- dates: plain 'YYYY-MM-DD' arithmetic in UTC so time zones never shift a day ---- */

const DAY_MS = 86_400_000
const SEOUL_OFFSET_MS = 9 * 3_600_000
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`)
const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)

export const seoulToday = (now: number): Day => fromMs(now + SEOUL_OFFSET_MS)
export const seoulTime = (now: number) => new Date(now + SEOUL_OFFSET_MS).toISOString().slice(11, 16)
export const addDays = (day: Day, n: number): Day => fromMs(toMs(day) + n * DAY_MS)
export const daysBetween = (from: Day, to: Day) => Math.round((toMs(to) - toMs(from)) / DAY_MS)
/** 1 = Monday … 7 = Sunday. */
export const weekdayOf = (day: Day) => ((new Date(toMs(day)).getUTCDay() + 6) % 7) + 1
export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && fromMs(toMs(value)) === value

/** Read once when the app opens; components never call the clock while rendering. */
export const currentSeoulDay = () => seoulToday(Date.now())

export const weekdayNames: Record<number, string> = { 1: '월요일', 2: '화요일', 3: '수요일', 4: '목요일', 5: '금요일', 6: '토요일', 7: '일요일' }
export const weekdayShort: Record<number, string> = { 1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토', 7: '일' }

export function formatDay(day: Day) {
  const [, m, d] = day.split('-').map(Number)
  return `${m}월 ${d}일`
}
export const formatDayWithWeekday = (day: Day) => `${formatDay(day)} ${weekdayNames[weekdayOf(day)]}`
export const kg = (value: number) => `${value.toFixed(1)}kg`
export const signedKg = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : '±'}${Math.abs(value).toFixed(1)}kg`

export const modeLabels: Record<Mode, string> = { cruise: '순항', anchor: '정박', port: '기항' }
export const modeHints: Record<Mode, string> = {
  cruise: '평소의 하루',
  anchor: '쉬어 가는 회복일. 운동은 적용 대상이 아닙니다',
  port: '외식·행사처럼 잠시 들르는 날',
}
export const statusLabels: Record<LogStatus, string> = { completed: '지킴', partial: '일부', not_completed: '못 함', not_applicable: '해당 없음' }
/** Logbook marks, so states never rely on colour alone. */
export const statusMarks: Record<LogStatus, string> = { completed: '✓', partial: '△', not_completed: '×', not_applicable: '—' }
export const phaseLabels: Record<Phase, string> = { cut: '전진 항해', keep: '유지 항해' }
export const portStatusLabels: Record<PortStatus, string> = { sailing: '항해 중', reached: '도착', held: '보류' }
export const decisionLabels: Record<ReviewDecision, string> = { keep: '항로 유지', revise: '항로 수정', switch_keep: '유지 항해로 전환', hold: '검토 보류' }
export const decisionHints: Record<ReviewDecision, string> = {
  keep: '이번 주도 지금 계획 그대로 갑니다',
  revise: '생활 원칙이나 기항지를 고칩니다',
  switch_keep: '체중 감소를 더 요구하지 않고 지금을 지킵니다',
  hold: '판단을 다음 주로 미룹니다',
}
