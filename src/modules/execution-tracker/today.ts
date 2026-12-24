import { supabase } from '../../shared/lib/supabase'
import { parseDuty, type Duty } from './shift'
import { parseWorkspace, type Workspace } from './workspace'

/* Main page summary. loadExecutionWorkspace is Habit Ninja's: routines still live in the old workspace. */

let cached: { owner: string; at: number; promise: Promise<Workspace> } | null = null
export function loadExecutionWorkspace(owner: string): Promise<Workspace> {
  if (cached && cached.owner === owner && Date.now() - cached.at < 5000) return cached.promise
  const promise = (async () => {
    if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
    const { data, error } = await supabase.rpc('get_execution_workspace')
    if (error) throw error
    return parseWorkspace(data, owner)
  })()
  cached = { owner, at: Date.now(), promise }
  promise.catch(() => { if (cached?.promise === promise) cached = null })
  return promise
}

export async function loadDuty(): Promise<Duty> {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  const { data, error } = await supabase.rpc('get_execution_shift')
  if (error) throw error
  return parseDuty(data)
}
