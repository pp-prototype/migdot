import { supabase } from '../../shared/lib/supabase'
import type { PostitSource } from './postits'

export type EssayWorkspace = object
export type Snapshot = { workspace: EssayWorkspace | null; revision: string | null }
export type SaveResult = 'saved' | 'conflict' | 'unavailable'
export type EssayHub = {
  workspace: EssayWorkspace | null
  save?: (workspace: EssayWorkspace) => Promise<SaveResult>
  postits?: PostitSource
}

const table = 'exp_essay_workspaces'

export async function loadEssayWorkspace(owner: string): Promise<Snapshot> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const { data, error } = await supabase.from(table).select('workspace,revision').eq('owner_id', owner).maybeSingle()
  if (error) throw error
  return data ? { workspace: data.workspace, revision: data.revision } : { workspace: null, revision: null }
}

export async function saveEssayWorkspace(owner: string, workspace: EssayWorkspace, previous: string | null) {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const revision = crypto.randomUUID()
  const values = { revision, workspace }
  const write = previous
    ? supabase.from(table).update(values).eq('owner_id', owner).eq('revision', previous)
    : supabase.from(table).insert({ ...values, owner_id: owner })
  const { data, error } = await write.select('revision').maybeSingle()
  if (data?.revision === revision) return revision
  const current = await loadEssayWorkspace(owner)
  // The write may have committed even if its response was lost.
  if (current.revision === revision) return revision
  if (current.revision !== previous) throw new EssayConflict()
  throw error ?? new Error('저장이 완료되지 않았습니다.')
}

export class EssayConflict extends Error {}
