import { draftsFromGoals, readDesigns, type Design } from '../../../supabase/functions/_shared/plan.ts'
import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { seoulToday } from './format'

/** `stored` is the whole record; the studio keeps its designs beside the old 골. 키퍼 lists and never touches those. */
export type Snapshot = { designs: Design[]; stored: Record<string, unknown>; revision: string | null }

const table = 'goal_keeper_workspaces'
/** The table's check still asks for the first version's lists. */
const blank = { version: 1, settings: { activeLimit: 3 }, areas: [], goals: [], measures: [], progress: [], projects: [], tasks: [], reviews: [] }

export class WorkspaceConflict extends Error {
  constructor(readonly snapshot: Snapshot) { super('changed elsewhere') }
}

export async function loadStudio(owner: string): Promise<Snapshot> {
  if (!supabase) throw new Error('no storage')
  const { data, error } = await supabase.from(table).select('revision,workspace').eq('owner_id', owner).maybeSingle()
  if (error) throw error
  if (!data) return { designs: [], stored: blank, revision: null }
  const stored = data.workspace as Record<string, unknown>
  return { designs: readDesigns(stored) ?? draftsFromGoals(stored, seoulToday()), stored, revision: data.revision }
}

/** Writes only when the stored revision is still the one we read. */
export async function saveStudio(owner: string, designs: Design[], previous: Snapshot): Promise<Snapshot> {
  if (!supabase) throw new Error('no storage')
  const revision = randomId()
  const workspace = { ...previous.stored, studio: { designs } }
  const write = previous.revision
    ? supabase.from(table).update({ revision, workspace }).eq('owner_id', owner).eq('revision', previous.revision)
    : supabase.from(table).insert({ revision, workspace, owner_id: owner })
  const { data, error } = await write.select('revision').maybeSingle()
  if (data?.revision === revision) return { designs, stored: workspace, revision }
  // A response can be lost after Postgres has committed the write.
  const current = await loadStudio(owner)
  if (current.revision === revision) return current
  if (current.revision !== previous.revision) throw new WorkspaceConflict(current)
  throw error ?? new Error('not saved')
}
