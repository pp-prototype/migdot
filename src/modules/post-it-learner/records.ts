import type { PreparedPhoto } from '../../shared/lib/prepare-photo'
import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { summarizeTopics, type TopicActivity } from './topic-summaries'
import { thumbnailUrl } from './thumbnail'
import type { Outcome } from './topic-state'

export type TopicFields = { name: string; description: string; thumbnail_jpeg?: string | null }
/** Closing names the outcome (null reopens); the server stamps closed_at and reopened_at. */
export type TopicStateFields = { outcome: Outcome | null; closing_note: string }
type TopicStamps = { outcome: Outcome | null; closed_at: string | null; reopened_at: string | null; closing_note: string }
/** `photo_jpeg` holds a photo from before photos were files; it can only be cleared. Omitted photo fields stay as they are. */
export type NoteFields = { title: string; body: string; tag: string; photo_paths?: string[]; photo_jpeg?: null }
/** `path` is null for a photo kept inside the row; `url` is missing when the file could not be reached. */
export type NotePhoto = { path: string | null; url?: string }
export const MAX_NOTE_PHOTOS = 4
type Metadata = { id: string; version: number; created_at: string }
export type TopicRecord = Metadata & TopicFields & TopicStamps & {
  /** A sample topic's bundled cover (local preview only). */
  cover?: string
}
export type NoteRecord = Metadata & Pick<NoteFields, 'title' | 'body' | 'tag'> & { topic_id: string; registration_number: number; photos: NotePhoto[] }

/** A post-it needs one thing on it: a line, a passage or a capture (service card, item 3). */
export function noteHasContent(fields: Pick<NoteFields, 'title' | 'body'>, photoCount: number) {
  return Boolean(fields.title.trim() || fields.body.trim() || photoCount)
}

/** What to call a post-it that may have no title. */
export function noteHeading(note: Pick<NoteRecord, 'title' | 'body' | 'registration_number'>) {
  return note.title.trim() || note.body.trim().split('\n')[0].slice(0, 60) || `포스트잇 #${note.registration_number} 캡처`
}

const topics = 'learning_topics'
const notes = 'learning_notes'
const bucket = 'post-it-learner-photos'
/** Signed for 12 hours and reused for 6, so a refresh keeps the same URL and the browser its cached file. */
const signedFor = 60 * 60 * 12
const reuseFor = 60 * 60 * 6 * 1000

function client() {
  if (!supabase) throw new Error('저장 서버에 연결할 수 없습니다.')
  return supabase
}

async function loadRecords<Record>(table: string, owner: string, topic?: string, columns = '*', withJpeg = false) {
  const records: Record[] = []
  const size = 100
  for (let offset = 0; ; offset += size) {
    let query = client().from(table).select(columns).eq('owner_id', owner)
    if (topic) query = query.eq('topic_id', topic)
    if (withJpeg) query = query.not('photo_jpeg', 'is', null)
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

type NoteRow = Omit<NoteRecord, 'photos'> & { photo_paths: string[]; photo_jpeg?: string | null }
const noteColumns = 'id,topic_id,registration_number,title,body,tag,version,created_at,photo_paths'

/** Turns stored rows into notes with photo URLs, remembering what it has already fetched. */
function notePhotos(owner: string) {
  const signed = new Map<string, { url: string; at: number }>()
  const jpegs = new Map<string, string>()

  async function sign(paths: string[]) {
    const stale = paths.filter(path => Date.now() - (signed.get(path)?.at ?? 0) > reuseFor)
    if (!stale.length) return
    const { data } = await client().storage.from(bucket).createSignedUrls(stale, signedFor)
    // Without a URL the post-it still opens; the next refresh asks again.
    for (const entry of data ?? []) if (entry.path && entry.signedUrl) signed.set(entry.path, { url: entry.signedUrl, at: Date.now() })
  }

  async function withPhotos(rows: NoteRow[]): Promise<NoteRecord[]> {
    await sign(rows.flatMap(row => row.photo_paths ?? []))
    return rows.map(({ photo_paths, photo_jpeg, ...note }) => ({
      ...note,
      photos: [
        ...(photo_jpeg ? [{ path: null, url: thumbnailUrl(photo_jpeg) }] : []),
        ...(photo_paths ?? []).map(path => ({ path, url: signed.get(path)?.url })),
      ],
    }))
  }

  return {
    withPhotos,
    async loadNotes(topic: string) {
      const [rows, holders] = await Promise.all([
        loadRecords<NoteRow>(notes, owner, topic, noteColumns),
        loadRecords<{ id: string; version: number }>(notes, owner, topic, 'id,version', true),
      ])
      // Photos inside rows are heavy: read each one once per version, not on every refresh.
      const key = (row: { id: string; version: number }) => `${row.id}:${row.version}`
      const missing = holders.filter(row => !jpegs.has(key(row))).map(row => row.id)
      for (let start = 0; start < missing.length; start += 20) {
        const { data, error } = await client().from(notes).select('id,version,photo_jpeg').eq('owner_id', owner).in('id', missing.slice(start, start + 20))
        if (error) throw error
        for (const row of data) if (row.photo_jpeg) jpegs.set(key(row), row.photo_jpeg)
      }
      return withPhotos(rows.map(row => ({ ...row, photo_jpeg: jpegs.get(key(row)) })))
    },
  }
}

async function addPhoto(owner: string, photo: PreparedPhoto) {
  const path = `${owner}/${randomId()}.${photo.type === 'image/jpeg' ? 'jpg' : 'webp'}`
  const { error } = await client().storage.from(bucket)
    .upload(path, photo.blob, { contentType: photo.type, upsert: false, cacheControl: '31536000' })
  if (error) throw error
  return path
}

/** Deletes the files the stored note does not use. Asking the row first keeps a save whose response was lost. */
async function dropPhotos(owner: string, note: string, paths: string[]) {
  if (!paths.length) return
  const { data, error } = await client().from(notes).select('photo_paths').eq('owner_id', owner).eq('id', note).maybeSingle()
  if (error) throw error
  const used: string[] = data?.photo_paths ?? []
  const unused = paths.filter(path => !used.includes(path))
  if (unused.length) await client().storage.from(bucket).remove(unused)
}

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

type Hydrate = (rows: NoteRow[]) => Promise<NoteRecord[]>

async function saveRecord(owner: string, hydrate: Hydrate, { id, version, topic, fields }: RecordInput) {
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
  if (data && Object.entries(fields).every(([key, value]) => JSON.stringify(data[key]) === JSON.stringify(value))) return
  throw new RecordChanged(topic && data ? (await hydrate([data as NoteRow]))[0] : data as TopicRecord | null)
}

async function removeNote(owner: string, hydrate: Hydrate, note: NoteRecord) {
  const { data, error } = await client().from(notes).delete().eq('owner_id', owner)
    .eq('id', note.id).eq('version', note.version).select('id').maybeSingle()
  if (error) throw error
  if (data) return
  const { data: latest, error: lookupError } = await client().from(notes).select('*')
    .eq('owner_id', owner).eq('id', note.id).maybeSingle()
  if (lookupError) throw lookupError
  if (latest) throw new RecordChanged((await hydrate([latest as NoteRow]))[0])
  const access = await client().rpc('can_access_module', { target_module: 'post-it-learner' })
  if (access.error || access.data !== true) throw new RecordChanged(null)
}

export type LearningRecords = {
  loadTopics: () => Promise<(TopicRecord & TopicActivity)[]>
  loadTopic: (id: string) => Promise<TopicRecord | null>
  loadNotes: (topic: string) => Promise<NoteRecord[]>
  saveRecord: (input: RecordInput) => Promise<void>
  removeNote: (note: NoteRecord) => Promise<void>
  /** Stores a photo file and returns the path to save on the note. */
  addPhoto: (photo: PreparedPhoto) => Promise<string>
  /** Deletes those of the files that the note, as stored now, does not use. */
  dropPhotos: (note: string, paths: string[]) => Promise<void>
}

export function cloudRecords(owner: string): LearningRecords {
  const photos = notePhotos(owner)
  return {
    loadTopics: () => loadTopics(owner),
    loadTopic: id => loadTopic(owner, id),
    loadNotes: photos.loadNotes,
    saveRecord: input => saveRecord(owner, photos.withPhotos, input),
    removeNote: note => removeNote(owner, photos.withPhotos, note),
    addPhoto: photo => addPhoto(owner, photo),
    dropPhotos: (note, paths) => dropPhotos(owner, note, paths),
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
        const { title, body, tag, photo_paths } = fields
        // In the preview a path is the photo's own object URL.
        const photos = photo_paths?.map(path => ({ path, url: path })) ?? existing?.photos ?? []
        notes.set(id, { ...metadata, title, body, tag, photos, topic_id: topic, registration_number })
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
    addPhoto: photo => Promise.resolve(URL.createObjectURL(photo.blob)),
    dropPhotos: (note, paths) => {
      const used = notes.get(note)?.photos.map(photo => photo.path) ?? []
      for (const path of paths) if (!used.includes(path)) URL.revokeObjectURL(path)
      return Promise.resolve()
    },
  }
}
