import { randomId } from '../../shared/lib/uuid'

/** 'YYYY-MM-DD' in Asia/Seoul. */
export type Day = string
export type TargetKind = 'game' | 'web' | 'app'
/** 확인: seen directly. 추론: worked out from what was seen. 미확인: not known yet, with the reason in the note. */
export type Status = 'confirmed' | 'inferred' | 'unknown'

export type Photo = { id: string; path: string; width: number; height: number; caption: string }

/** A product (or one's own product) being studied, and the question packs it is asked. */
export type Target = {
  id: string
  name: string
  kind: TargetKind
  /** Which build or version was played, in the user's words. */
  version: string
  mine: boolean
  packs: string[]
  /** Questions passed over; they come back after every other open question. */
  skipped: string[]
  createdAt: Day
}

/** One answer to one question of the bank, for one target. */
export type Observation = {
  id: string
  targetId: string
  questionId: string
  /** The chosen option's value, or the written answer. Empty when the status is unknown. */
  answer: string
  note: string
  status: Status
  photos: Photo[]
  answeredAt: Day
}

/** One screen of a target, kept in its screen library; the sitemap's parent lives here too. */
export type Screen = {
  id: string
  targetId: string
  photo: Photo
  name: string
  /** The screen this one is reached from, or null for a top-level screen. */
  parent: string | null
  addedAt: Day
}

/** One step of a task flow: a screen, the action that leaves it, and an optional fork. */
export type FlowStep = { screenId: string; action: string; branch?: { when: string; screenId: string } }
/** A loop drawn as steps that come back to the first one; the outer (meta) loop may be empty. */
export type LoopData = { core: string[]; meta: string[] }
/** A part cut out of a screen: the box is in fractions (0–1) of the screen picture. */
export type Part = { id: string; screenId: string; box: { x: number; y: number; w: number; h: number }; kind: string; name: string; variant: string }

/** The result of one work (a longer exercise) for one target. Only the field its kind uses is set. */
export type Work = {
  id: string
  targetId: string
  workId: string
  done: boolean
  note: string
  flow?: { task: string; steps: FlowStep[] }
  loop?: LoopData
  parts?: Part[]
  updatedAt: Day
}

export type Workspace = { version: 1; targets: Target[]; observations: Observation[]; screens: Screen[]; works: Work[] }

export const MAX_PHOTOS_PER_ANSWER = 4

export const emptyWorkspace = (): Workspace => ({ version: 1, targets: [], observations: [], screens: [], works: [] })

/** Records saved before screens and works existed have neither list; both may be missing, never something else. */
export function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false
  const w = value as Record<string, unknown>
  const listOrMissing = (v: unknown) => v === undefined || Array.isArray(v)
  return w.version === 1 && Array.isArray(w.targets) && Array.isArray(w.observations) && listOrMissing(w.screens) && listOrMissing(w.works)
}

/** Fills the lists an older record lacks. */
export const normalizeWorkspace = (ws: Workspace): Workspace => ({ ...ws, screens: ws.screens ?? [], works: ws.works ?? [] })

export const newId = () => randomId()

const SEOUL_OFFSET_MS = 9 * 3_600_000
export const seoulToday = (now: number): Day => new Date(now + SEOUL_OFFSET_MS).toISOString().slice(0, 10)
export const currentSeoulDay = () => seoulToday(Date.now())

export const kindLabel: Record<TargetKind, string> = { game: '게임', web: '웹', app: '앱' }
export const statusLabel: Record<Status, string> = { confirmed: '확인', inferred: '추론', unknown: '미확인' }
