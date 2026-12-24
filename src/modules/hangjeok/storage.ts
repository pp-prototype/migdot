import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { emptyWorkspace, isWorkspace, type Workspace } from './model'

export type Snapshot = { workspace: Workspace; revision: string | null }

const table = 'hangjeok_workspaces'

export class WorkspaceShapeError extends Error {
  constructor() { super('저장된 기록의 형식을 읽을 수 없습니다.') }
}

export class WorkspaceConflict extends Error {
  constructor(readonly snapshot: Snapshot) { super('다른 곳에서 바뀐 기록을 불러왔습니다. 내용을 확인하고 다시 저장해 주세요.') }
}

export async function loadWorkspace(owner: string): Promise<Snapshot> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const { data, error } = await supabase.from(table).select('revision,workspace').eq('owner_id', owner).maybeSingle()
  if (error) throw error
  if (!data) return { workspace: emptyWorkspace(), revision: null }
  if (!isWorkspace(data.workspace)) throw new WorkspaceShapeError()
  return { workspace: data.workspace, revision: data.revision }
}

/** Writes only when the stored revision is still the one we read. */
export async function saveWorkspace(owner: string, workspace: Workspace, previous: string | null): Promise<Snapshot> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const revision = randomId()
  const values = { revision, workspace }
  const write = previous
    ? supabase.from(table).update(values).eq('owner_id', owner).eq('revision', previous)
    : supabase.from(table).insert({ ...values, owner_id: owner })
  const { data, error } = await write.select('revision').maybeSingle()
  if (data?.revision === revision) return values
  // A response can be lost after Postgres has committed the write.
  const current = await loadWorkspace(owner)
  if (current.revision === revision) return current
  if (current.revision !== previous) throw new WorkspaceConflict(current)
  throw error ?? new Error('저장이 완료되지 않았습니다.')
}

/* ---- photos: files in the private bucket, one folder per person ---- */

const bucket = 'hangjeok-photos'
/** Signed URLs outlive a long session; the page signs again well before they expire. */
export const signedFor = 60 * 60 * 12

export const extensionOf = (type: 'image/webp' | 'image/jpeg') => (type === 'image/jpeg' ? 'jpg' : 'webp')

/** WebP where the browser makes it; JPEG from Safari and iPhone, which cannot. */
export async function uploadPhoto(owner: string, blob: Blob, type: 'image/webp' | 'image/jpeg'): Promise<string> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const path = `${owner}/${randomId()}.${extensionOf(type)}`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false })
  if (error) throw new Error('사진을 올리지 못했습니다.')
  return path
}

export async function removePhotoFiles(paths: string[]) {
  if (!supabase || !paths.length) return
  const { error } = await supabase.storage.from(bucket).remove(paths)
  if (error) throw error
}

export async function signPhotos(paths: string[]): Promise<Record<string, string>> {
  if (!supabase || !paths.length) return {}
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, signedFor)
  if (error) throw error
  return Object.fromEntries(data.flatMap(entry => (entry.path && entry.signedUrl ? [[entry.path, entry.signedUrl]] : [])))
}
