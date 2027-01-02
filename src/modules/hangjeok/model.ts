import { randomId } from '../../shared/lib/uuid'
import type { Training } from '../../../supabase/functions/_shared/drill.ts'

/** 'YYYY-MM-DD' in the user's time zone (Asia/Seoul for now). */
export type Day = string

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

/** A photo in the private hangjeok-photos bucket (`path`); the logbook keeps only this. */
export type BodyPhoto = {
  id: string
  path: string
  pose?: 'front' | 'side' | 'back'
  takenAt: Day
  /** 'HH:MM' from the photo's EXIF, when it had one. */
  takenTime: string | null
  width: number
  height: number
  note: string
  onSlide: boolean
  addedAt: Day
}

/**
 * The stored row. 항적 (the voyage logbook) used this shape until 2026-12-24. The new app reads its weights, photos,
 * target weight, limits note and the hide-numbers switch. The other lists are never shown or changed, only written back as they were.
 */
export type Workspace = {
  version: 1
  settings: {
    onboarded: boolean
    weightVisible: boolean
    constraints: string
    destination?: { title: string; targetKg: number | null; note: string }
    [legacy: string]: unknown
  }
  purpose: { content: string; visible: boolean }
  measurements: Measurement[]
  rules: unknown[]
  logs: unknown[]
  days: unknown[]
  ports: unknown[]
  arrivals: unknown[]
  returns: unknown[]
  reviews: unknown[]
  photos?: BodyPhoto[]
  /** 1일 1극기, from 입소 on. */
  training?: Training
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
/** The day turns at 4 a.m.: a walk after midnight still counts for the day it belongs to (principle 2). */
const DAY_START_MS = 4 * 3_600_000
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`)
const fromMs = (ms: number): Day => new Date(ms).toISOString().slice(0, 10)

export const drillDay = (now: number): Day => fromMs(now + SEOUL_OFFSET_MS - DAY_START_MS)
export const seoulTime = (now: number) => new Date(now + SEOUL_OFFSET_MS).toISOString().slice(11, 16)
/** The clock within the day that starts at 4: '25:10' for ten past one, so times of one day sort in order. */
export function drillTime(now: number) {
  const [h, m] = seoulTime(now).split(':')
  return `${String(Number(h) < 4 ? Number(h) + 24 : Number(h)).padStart(2, '0')}:${m}`
}
export const clock = (time: string) => { const [h, m] = time.split(':'); return `${Number(h) % 24}:${m}` }
export const addDays = (day: Day, n: number): Day => fromMs(toMs(day) + n * DAY_MS)
export const daysBetween = (from: Day, to: Day) => Math.round((toMs(to) - toMs(from)) / DAY_MS)
/** 1 = Monday … 7 = Sunday. */
export const weekdayOf = (day: Day) => ((new Date(toMs(day)).getUTCDay() + 6) % 7) + 1
export const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toMs(value)) && fromMs(toMs(value)) === value
export const weekdayShort: Record<number, string> = { 1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토', 7: '일' }

/** '체중' + '을/를' by the last syllable's final consonant: josa('허리둘레', '을', '를') → '허리둘레를'. */
export function josa(word: string, closed: string, open: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return word + (code >= 0 && code <= 11171 && code % 28 !== 0 ? closed : open)
}

export function formatDay(day: Day) {
  const [, m, d] = day.split('-').map(Number)
  return `${m}월 ${d}일`
}
