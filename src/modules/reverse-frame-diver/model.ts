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

export type Workspace = { version: 1; targets: Target[]; observations: Observation[] }

export const MAX_PHOTOS_PER_ANSWER = 4

export const emptyWorkspace = (): Workspace => ({ version: 1, targets: [], observations: [] })

export function isWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== 'object') return false
  const w = value as Record<string, unknown>
  return w.version === 1 && Array.isArray(w.targets) && Array.isArray(w.observations)
}

export const newId = () => randomId()

const SEOUL_OFFSET_MS = 9 * 3_600_000
export const seoulToday = (now: number): Day => new Date(now + SEOUL_OFFSET_MS).toISOString().slice(0, 10)
export const currentSeoulDay = () => seoulToday(Date.now())

export const kindLabel: Record<TargetKind, string> = { game: '게임', web: '웹', app: '앱' }
export const statusLabel: Record<Status, string> = { confirmed: '확인', inferred: '추론', unknown: '미확인' }
