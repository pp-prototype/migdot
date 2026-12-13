import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { seoulDay, type CloudTask } from './workspace'

/*
 * What other modules may use from the executioner. Import only this file from outside the module,
 * so the executioner's own screens and storage can change without breaking them.
 */

/** Where a sent task came from: the sending module's ID, its own reference and a label shown on the task. */
export type TaskSource = { module: string; ref: string; label: string }
export type LinkedTask = { id: string; ref: string; status: CloudTask['status']; /** Seoul day of completion. */ completedOn: string | null }

export type SendFailure = 'closed' | 'access' | 'failed'
const failureMessages: Record<SendFailure, string> = {
  closed: '익스큐셔너에서 오늘을 다시 열어야 보낼 수 있어요.',
  access: '익스큐셔너 권한이 없어 보내지 못했어요.',
  failed: '익스큐셔너에 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.',
}
export class SendTaskError extends Error {
  constructor(readonly reason: SendFailure) { super(failureMessages[reason]) }
}

export type ExecutionPort = {
  /** Creates an open task for today and returns its ID. */
  sendTask: (title: string, source: TaskSource) => Promise<string>
  /** Current state of tasks sent earlier; tasks that no longer exist are left out. */
  linkedTasks: (ids: string[]) => Promise<LinkedTask[]>
}

export const TASK_TITLE_MAX = 100
const clip = (title: string) => title.trim().slice(0, TASK_TITLE_MAX)

/** Local preview keeps sent tasks in memory only; they do not appear in the preview tracker. */
const previewTasks = new Map<string, LinkedTask>()
const previewPort: ExecutionPort = {
  async sendTask(title, source) {
    if (!clip(title)) throw new SendTaskError('failed')
    const id = randomId()
    previewTasks.set(id, { id, ref: source.ref, status: 'open', completedOn: null })
    return id
  },
  async linkedTasks(ids) {
    return ids.flatMap(id => previewTasks.get(id) ?? [])
  },
}

const cloudPort: ExecutionPort = {
  async sendTask(title, source) {
    if (!supabase) throw new SendTaskError('failed')
    const { data, error } = await supabase.rpc('send_execution_task', { task_title: clip(title), source })
    if (error) {
      if (error.code === '42501') throw new SendTaskError('access')
      if (error.code === '22023' && error.message.includes('Reopen today')) throw new SendTaskError('closed')
      throw new SendTaskError('failed')
    }
    if (typeof data !== 'string') throw new SendTaskError('failed')
    return data
  },
  async linkedTasks(ids) {
    if (!ids.length) return []
    if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
    const { data, error } = await supabase.from('execution_tasks').select('id,status,completed_at,source_ref').in('id', ids)
    if (error) throw error
    return (data as Pick<CloudTask, 'id' | 'status' | 'completed_at' | 'source_ref'>[]).map(task => ({
      id: task.id, ref: task.source_ref ?? '', status: task.status,
      completedOn: task.status === 'completed' && task.completed_at ? seoulDay(task.completed_at) : null,
    }))
  },
}

export function executionPort(preview: boolean): ExecutionPort {
  return preview ? previewPort : cloudPort
}
