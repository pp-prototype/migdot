import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { readProgram, type Program } from '../../../supabase/functions/_shared/money.ts'

/** The stored row also holds the spending diary and plan of the wallet before 2026-12-24. They are kept as they are and no longer shown. */
type Stored = Record<string, unknown>
export type Snapshot = { program: Program | null; stored: Stored; revision: string | null }

const table = 'meta_wallet_workspaces'
/** The table still asks for both keys (202611250001_meta_wallet_workspace.sql). */
const empty: Stored = { journal: {}, plan: {} }

export class WalletConflict extends Error {
  constructor(readonly snapshot: Snapshot) { super('다른 기기에서 바뀐 기록을 불러왔습니다.') }
}

export async function loadWallet(owner: string): Promise<Snapshot> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const { data, error } = await supabase.from(table).select('workspace, revision').eq('owner_id', owner).maybeSingle()
  if (error) throw error
  if (!data) return { program: null, stored: empty, revision: null }
  const row = data as { workspace: Stored; revision: string }
  return { program: readProgram(row.workspace), stored: row.workspace, revision: row.revision }
}

/** Writes only when the stored revision is still the one we read. */
export async function saveWallet(owner: string, program: Program, from: Snapshot): Promise<Snapshot> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const revision = randomId()
  const workspace = { ...from.stored, program }
  const write = from.revision
    ? supabase.from(table).update({ workspace, revision }).eq('owner_id', owner).eq('revision', from.revision)
    : supabase.from(table).insert({ workspace, revision, owner_id: owner })
  const { data, error } = await write.select('revision').maybeSingle()
  if ((data as { revision?: string } | null)?.revision === revision) return { program, stored: workspace, revision }
  // A response can be lost after Postgres has committed the write.
  const current = await loadWallet(owner)
  if (current.revision === revision) return current
  if (current.revision !== from.revision) throw new WalletConflict(current)
  throw error ?? new Error('저장이 완료되지 않았습니다.')
}
