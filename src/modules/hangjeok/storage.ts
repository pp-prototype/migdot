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
