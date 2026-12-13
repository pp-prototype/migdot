/** 'YYYY-MM-DD' in Asia/Seoul. */
export type Day = string
/** 1 = Monday … 5 = Friday. Reviews happen on weekdays only. */
export type Weekday = 1 | 2 | 3 | 4 | 5

export type GoalState = 'active' | 'waiting' | 'achieved' | 'stopped'
export type Decision = 'keep' | 'revise' | 'redirect' | 'stop' | 'achieve'
export type Likelihood = 'high' | 'medium' | 'low'

export type Area = { id: string; name: string }
export type GrassColor = 'blue' | 'green' | 'orange' | 'violet' | 'gray'

export type Goal = {
  id: string
  areaId: string | null
  title: string
  why: string
  start: Day
  end: Day | null
  state: GoalState
  reviewDay: Weekday | null
  /** First day of the current active stretch; reviews are only expected from here on. */
  activatedAt: Day | null
  overLimitReason: string | null
  directions: { at: Day; previousTitle: string; reason: string }[]
  closed: { at: Day; reason: string } | null
  /** Hard-cover colour of the objective's folder. Older records may lack it. */
  color?: GrassColor
}

export type MeasureVersion = {
  at: Day
  reason: string | null
  title: string
  due: Day | null
  start?: number
  target?: number
  unit?: string
  doneWhen?: string
}

export type Measure = { id: string; goalId: string; kind: 'number' | 'deliverable'; versions: MeasureVersion[] }
export type ProgressEntry = { id: string; measureId: string; at: Day; value?: number; done?: boolean; evidence: string; note: string }
/** `checks` are the days the user marked the project as actually worked on. Older records may lack it. */
export type Project = { id: string; goalId: string | null; areaId: string | null; title: string; state: 'active' | 'done' | 'stopped'; due: Day | null; checks?: Day[]; plan?: { day: Day; text: string } }
/** Weekly to-dos from the first version; still read for history, no longer created. */
export type WeeklyTask = { id: string; projectId: string; reviewId: string; text: string; done: boolean }

/** A project's plan line sent to the executioner as a task (links.ts). `status` mirrors the task as last seen. */
export type TaskLink = { taskId: string; projectId: string; sentOn: Day; text: string; status: 'open' | 'completed' | 'paused' | 'cancelled'; /** Completion day already put on the 7-day row. */ appliedOn?: Day }
export type Review = {
  id: string
  goalId: string
  at: Day
  facts: string[]
  moved: string
  stillValid: string
  /** Asked only in the first version. */
  likelihood?: Likelihood
  decision: Decision
  reason: string
}

/** How the user means to carry on after a retrospective. The goal itself changes only in a review. */
export type RetroStance = 'keep' | 'slow' | 'revise' | 'pivot' | 'rest'

/** A retrospective: the questionnaire answers (1–5 per question), notes and what to do next. */
export type Retro = {
  id: string
  goalId: string
  at: Day
  /** Questionnaire edition, so old documents keep reading the questions they were asked. */
  set: 1
  scores: Record<string, number>
  notes: Record<string, string>
  reflections: Record<string, string>
  insight: string
  nextStep: string
  stance: RetroStance
}

export type Workspace = {
  version: 1
  settings: { activeLimit: number; grassColor?: GrassColor }
  areas: Area[]
  goals: Goal[]
  measures: Measure[]
  progress: ProgressEntry[]
  projects: Project[]
  tasks: WeeklyTask[]
  reviews: Review[]
  /** Added after the first release; older workspaces lack it. */
  retros?: Retro[]
  /** Added with the executioner link; older workspaces lack it. */
  links?: TaskLink[]
}

export const DEFAULT_ACTIVE_LIMIT = 3

export function emptyWorkspace(): Workspace {
  return { version: 1, settings: { activeLimit: DEFAULT_ACTIVE_LIMIT }, areas: [], goals: [], measures: [], progress: [], projects: [], tasks: [], reviews: [] }
}

const lists = ['areas', 'goals', 'measures', 'progress', 'projects', 'tasks', 'reviews'] as const

export function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false
  const w = value as Record<string, unknown>
  const settings = w.settings as Record<string, unknown> | undefined
  return w.version === 1 && !!settings && typeof settings.activeLimit === 'number' && lists.every(key => Array.isArray(w[key])) && (w.links === undefined || Array.isArray(w.links))
}

export const newId = () => crypto.randomUUID()

/* ---- dates: plain 'YYYY-MM-DD' arithmetic in UTC so time zones never shift a day ---- */

const DAY_MS = 86_400_000
const SEOUL_OFFSET_MS = 9 * 3_600_000
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`)
const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)

export const seoulToday = (now: number): Day => fromMs(now + SEOUL_OFFSET_MS)
export const addDays = (day: Day, n: number): Day => fromMs(toMs(day) + n * DAY_MS)
export const daysBetween = (from: Day, to: Day) => Math.round((toMs(to) - toMs(from)) / DAY_MS)
/** 1 = Monday … 7 = Sunday. */
export const weekdayOf = (day: Day) => ((new Date(toMs(day)).getUTCDay() + 6) % 7) + 1
export const weekStart = (day: Day): Day => addDays(day, 1 - weekdayOf(day))

export const weekdayNames: Record<number, string> = { 1: '월요일', 2: '화요일', 3: '수요일', 4: '목요일', 5: '금요일', 6: '토요일', 7: '일요일' }

export function formatDay(day: Day) {
  const [, m, d] = day.split('-').map(Number)
  return `${m}월 ${d}일`
}

export const decisionLabels: Record<Decision, string> = { keep: '유지', revise: 'Revise', redirect: 'Pivot', stop: '중단', achieve: '달성' }
export const decisionHints: Record<Decision, string> = {
  keep: '그대로 계속',
  revise: 'Key Result의 숫자나 기한을 고침',
  redirect: 'Objective를 다시 정함',
  stop: 'Objective를 중단',
  achieve: '달성으로 Objective를 끝냄',
}
export const decisionMarks: Record<Decision, string> = { keep: '=', revise: '↺', redirect: '→', stop: '×', achieve: '✓' }
export const likelihoodLabels: Record<Likelihood, string> = { high: '높음', medium: '보통', low: '낮음' }
export const stanceLabels: Record<RetroStance, string> = { keep: '그대로 간다', slow: '속도를 조절한다', revise: 'Revise를 검토한다', pivot: 'Pivot을 검토한다', rest: '잠시 쉬어 간다' }
export const stanceHints: Record<RetroStance, string> = {
  keep: '방향과 속도 모두 지금처럼',
  slow: '목표는 두고 몸과 마음이 버틸 속도로 줄인다',
  revise: '다음 점심 점검에서 Key Result를 고친다',
  pivot: '다음 점심 점검에서 Objective를 다시 정한다',
  rest: '대기로 돌리고 여유가 생기면 다시 올린다',
}
export const stateLabels: Record<GoalState, string> = { active: '진행', waiting: '대기', achieved: '달성', stopped: '중단' }

/** Read once when the app opens; components never call the clock while rendering. */
export const currentSeoulDay = () => seoulToday(Date.now())
