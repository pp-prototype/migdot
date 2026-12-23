export type LastNote = { id: string; title: string; body: string; registration_number: number; created_at: string }
export type TopicActivity = { noteCount: number; latestUpload: string | null; lastNote: LastNote | null }

type ActivityNote = { id: string; topic_id: string; created_at: string; title: string; body: string; registration_number: number }

/** Counts each topic's post-its and keeps its last one (the quiet memo's last scene, service card item 6). */
export function summarizeTopics<Topic extends { id: string }>(
  topics: Topic[],
  notes: Iterable<ActivityNote>,
): (Topic & TopicActivity)[] {
  const activity = new Map<string, TopicActivity>()
  for (const note of notes) {
    const summary = activity.get(note.topic_id)
    const last = { id: note.id, title: note.title, body: note.body, registration_number: note.registration_number, created_at: note.created_at }
    if (!summary) {
      activity.set(note.topic_id, { noteCount: 1, latestUpload: note.created_at, lastNote: last })
      continue
    }
    summary.noteCount++
    if (Date.parse(note.created_at) > uploadTime(summary.latestUpload)) {
      summary.latestUpload = note.created_at
      summary.lastNote = last
    }
  }

  return topics.map(topic => ({
    ...topic,
    ...(activity.get(topic.id) ?? { noteCount: 0, latestUpload: null, lastNote: null }),
  })).sort((a, b) => uploadTime(b.latestUpload) - uploadTime(a.latestUpload))
}

function uploadTime(date: string | null) {
  return date ? Date.parse(date) : Number.NEGATIVE_INFINITY
}
