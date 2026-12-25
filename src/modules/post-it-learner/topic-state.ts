/*
 * Topic states (service card, item 7). The stall rule repeats claim_learning_stalls in
 * supabase/migrations/202612230003_learning_topic_states.sql: 14+ Seoul days since the last activity.
 */

export const STALL_DAYS = 14

export type Outcome = 'success' | 'released'
export type TopicState = 'open' | 'stalled' | Outcome

type StatefulTopic = { created_at: string; outcome?: Outcome | null; reopened_at?: string | null }

const seoulDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** The Seoul calendar day of an instant, as YYYY-MM-DD. */
export function seoulDay(at: string | number | Date) {
  return seoulDate.format(new Date(at))
}

/** Whole Seoul days from one instant to another (0 on the same day). */
export function daysBetween(from: string | number | Date, to: string | number | Date) {
  return Math.round((Date.parse(`${seoulDay(to)}T00:00:00Z`) - Date.parse(`${seoulDay(from)}T00:00:00Z`)) / 86_400_000)
}

/** The latest of creating, reopening and the last post-it. */
export function lastActivity(topic: StatefulTopic, latestUpload: string | null) {
  return [topic.created_at, topic.reopened_at, latestUpload]
    .filter((value): value is string => Boolean(value))
    .reduce((latest, value) => (Date.parse(value) > Date.parse(latest) ? value : latest))
}

export function topicState(topic: StatefulTopic, latestUpload: string | null, now: string | number | Date = Date.now()): TopicState {
  if (topic.outcome) return topic.outcome
  return daysBetween(lastActivity(topic, latestUpload), now) >= STALL_DAYS ? 'stalled' : 'open'
}

/** "오늘", "어제", "12일 전" for the quiet memo's last scene. */
export function agoLabel(at: string, now: string | number | Date = Date.now()) {
  const days = daysBetween(at, now)
  return days <= 0 ? '오늘' : days === 1 ? '어제' : `${days}일 전`
}

type RecapNote = { id: string; created_at: string; registration_number: number; photos: { url?: string }[] }

/** What the 책거리 board says (service card, item 7): period, count, days with a post-it, first and last, photos. */
export function recap<Note extends RecapNote>(topic: StatefulTopic & { closed_at?: string | null }, notes: Note[]) {
  const ordered = [...notes].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
  const end = topic.closed_at ?? (ordered.at(-1)?.created_at ?? topic.created_at)
  return {
    start: topic.created_at,
    end,
    spanDays: daysBetween(topic.created_at, end) + 1,
    count: ordered.length,
    activeDays: new Set(ordered.map(note => seoulDay(note.created_at))).size,
    first: ordered[0] ?? null,
    last: ordered.length > 1 ? ordered.at(-1)! : null,
    photos: ordered.flatMap(note => note.photos.map((photo, index) => ({ key: `${note.id}:${index}`, url: photo.url, number: note.registration_number }))),
    ordered,
  }
}
