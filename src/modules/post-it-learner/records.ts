import { supabase } from '../../shared/lib/supabase'
import { summarizeTopics, type TopicActivity } from './topic-summaries'
import type { Outcome } from './topic-state'

export type TopicFields = { name: string; description: string; thumbnail_jpeg?: string | null }
/** Closing names the outcome (null reopens); the server stamps closed_at and reopened_at. */
export type TopicStateFields = { outcome: Outcome | null; closing_note: string }
type TopicStamps = { outcome: Outcome | null; closed_at: string | null; reopened_at: string | null; closing_note: string }
export type NoteFields = { title: string; body: string; tag: string; photo_jpeg?: string | null }
type Metadata = { id: string; version: number; created_at: string }
export type TopicRecord = Metadata & TopicFields & TopicStamps & {
  /** A sample topic's bundled cover (local preview only). */
  cover?: string
}
export type NoteRecord = Metadata & NoteFields & { topic_id: string; registration_number: number }

/** A post-it needs one thing on it: a line, a passage or a capture (service card, item 3). */
export function noteHasContent(fields: Pick<NoteFields, 'title' | 'body'> & { photo_jpeg?: string | null }) {
  return Boolean(fields.title.trim() || fields.body.trim() || fields.photo_jpeg)
}

/** What to call a post-it that may have no title. */
export function noteHeading(note: Pick<NoteRecord, 'title' | 'body' | 'registration_number'>) {
  return note.title.trim() || note.body.trim().split('\n')[0].slice(0, 60) || `포스트잇 #${note.registration_number} 캡처`
}

const topics = 'learning_topics'
const notes = 'learning_notes'

function client() {
  if (!supabase) throw new Error('저장 서버에 연결할 수 없습니다.')
  return supabase
}

async function loadRecords<Record>(table: string, owner: string, topic?: string, columns = '*') {
  const records: Record[] = []
  const size = 100
  for (let offset = 0; ; offset += size) {
    let query = client().from(table).select(columns).eq('owner_id', owner)
    if (topic) query = query.eq('topic_id', topic)
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(offset, offset + size - 1)
    if (error) throw error
    records.push(...data as unknown as Record[])
    if (data.length < size) return records
  }
}

async function loadTopics(owner: string) {
  const [topicRows, noteActivity] = await Promise.all([
    loadRecords<TopicRecord>(topics, owner),
    loadRecords<Pick<NoteRecord, 'id' | 'topic_id' | 'created_at' | 'title' | 'registration_number'>>(notes, owner, undefined, 'id,topic_id,created_at,title,registration_number'),
  ])
  const summaries = summarizeTopics(topicRows, noteActivity.map(note => ({ ...note, body: '' })))
  // A last post-it without a title is named by its first line: read only those bodies.
  const untitled = summaries.flatMap(topic => (topic.lastNote && !topic.lastNote.title.trim() ? [topic.lastNote.id] : []))
  if (untitled.length) {
    const { data, error } = await client().from(notes).select('id,body').eq('owner_id', owner).in('id', untitled)
    if (error) throw error
    const bodies = new Map((data as { id: string; body: string }[]).map(row => [row.id, row.body]))
    for (const topic of summaries) if (topic.lastNote && bodies.has(topic.lastNote.id)) topic.lastNote.body = bodies.get(topic.lastNote.id)!
  }
  return summaries
}
const loadNotes = (owner: string, topic: string) => loadRecords<NoteRecord>(notes, owner, topic)

async function loadTopic(owner: string, id: string): Promise<TopicRecord | null> {
  const { data, error } = await client().from(topics).select('*').eq('owner_id', owner).eq('id', id).maybeSingle()
  if (error) throw error
  return data as TopicRecord | null
}

export class RecordChanged extends Error {
  constructor(public latest: (TopicRecord | NoteRecord) | null) {
    super('다른 곳에서 이 기록이 변경되었습니다.')
  }
}

type RecordInput = {
  id: string
  version?: number
  topic?: string
  fields: TopicFields | NoteFields | TopicStateFields
}

async function saveRecord(owner: string, { id, version, topic, fields }: RecordInput) {
  const table = topic ? notes : topics
  const relation = client().from(table)
  if (version === undefined) {
    // Retry the same creation with the same ID if its response was lost.
    const { error } = await relation.insert({ ...fields, id, owner_id: owner, ...(topic ? { topic_id: topic } : {}) })
    if (!error) return
    if (error.code !== '23505') throw error
  } else {
    const { data, error } = await relation.update(fields).eq('owner_id', owner).eq('id', id)
      .eq('version', version).select('id').maybeSingle()
    if (error) throw error
    if (data) return
  }

  const { data, error } = await client().from(table).select('*').eq('owner_id', owner).eq('id', id).maybeSingle()
  if (error) throw error
  if (data && Object.entries(fields).every(([key, value]) => data[key] === value)) return
  throw new RecordChanged(data as TopicRecord | NoteRecord | null)
}

async function removeNote(owner: string, note: NoteRecord) {
  const { data, error } = await client().from(notes).delete().eq('owner_id', owner)
    .eq('id', note.id).eq('version', note.version).select('id').maybeSingle()
  if (error) throw error
  if (data) return
  const { data: latest, error: lookupError } = await client().from(notes).select('*')
    .eq('owner_id', owner).eq('id', note.id).maybeSingle()
  if (lookupError) throw lookupError
  if (latest) throw new RecordChanged(latest as NoteRecord)
  const access = await client().rpc('can_access_module', { target_module: 'post-it-learner' })
  if (access.error || access.data !== true) throw new RecordChanged(null)
}

export type LearningRecords = {
  loadTopics: () => Promise<(TopicRecord & TopicActivity)[]>
  loadTopic: (id: string) => Promise<TopicRecord | null>
  loadNotes: (topic: string) => Promise<NoteRecord[]>
  saveRecord: (input: RecordInput) => Promise<void>
  removeNote: (note: NoteRecord) => Promise<void>
}

export function cloudRecords(owner: string): LearningRecords {
  return {
    loadTopics: () => loadTopics(owner),
    loadTopic: id => loadTopic(owner, id),
    loadNotes: topic => loadNotes(owner, topic),
    saveRecord: input => saveRecord(owner, input),
    removeNote: note => removeNote(owner, note),
  }
}

/** In-memory records for the local preview; `seed` starts it with sample boards. */
export function trialRecords(seed?: { topics: TopicRecord[]; notes: NoteRecord[] }): LearningRecords {
  const topics = new Map<string, TopicRecord>(seed?.topics.map(topic => [topic.id, topic]))
  const notes = new Map<string, NoteRecord>(seed?.notes.map(note => [note.id, note]))
  const lastNoteNumbers = new Map<string, number>()
  for (const note of notes.values()) lastNoteNumbers.set(note.topic_id, Math.max(lastNoteNumbers.get(note.topic_id) ?? 0, note.registration_number))
  return {
    loadTopics: () => Promise.resolve(summarizeTopics([...topics.values()].reverse(), notes.values())),
    loadTopic: id => Promise.resolve(topics.get(id) ?? null),
    loadNotes: topic => Promise.resolve([...notes.values()].filter(note => note.topic_id === topic).reverse()),
    saveRecord: ({ id, version, topic, fields }) => {
      const previous = topic ? notes.get(id) : topics.get(id)
      if (previous?.version !== version) return Promise.reject(new RecordChanged(previous ?? null))
      const metadata = {
        id,
        version: (version ?? 0) + 1,
        created_at: previous?.created_at ?? new Date().toISOString(),
      }
      if (topic && 'title' in fields) {
        const existing = notes.get(id)
        const registration_number = existing?.registration_number ?? (lastNoteNumbers.get(topic) ?? 0) + 1
        if (!existing) lastNoteNumbers.set(topic, registration_number)
        notes.set(id, { ...existing, ...metadata, ...fields, topic_id: topic, registration_number })
      } else if (!topic && 'name' in fields) {
        topics.set(id, { outcome: null, closed_at: null, reopened_at: null, closing_note: '', ...topics.get(id), ...metadata, ...fields })
      } else if (!topic && 'outcome' in fields && previous && 'name' in previous) {
        // Mirrors stamp_learning_topic_state.
        const stamp = new Date().toISOString()
        const changed = fields.outcome !== previous.outcome
        topics.set(id, {
          ...previous, ...metadata, ...fields,
          closed_at: !changed ? previous.closed_at : fields.outcome ? stamp : null,
          reopened_at: changed && !fields.outcome ? stamp : previous.reopened_at,
          closing_note: changed && !fields.outcome ? '' : fields.closing_note,
        })
      } else return Promise.reject(new Error('저장할 기록을 확인해 주세요.'))
      return Promise.resolve()
    },
    removeNote: note => {
      const latest = notes.get(note.id)
      if (latest && latest.version !== note.version) return Promise.reject(new RecordChanged(latest))
      notes.delete(note.id)
      return Promise.resolve()
    },
  }
}
