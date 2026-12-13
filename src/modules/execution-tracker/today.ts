import { supabase } from '../../shared/lib/supabase'
import type { TodayView } from '../../shared/today/today'
import { sampleDay, tasks as sampleTasks } from './data'
import { elapsedTime, formatDuration } from './taskSession'
import { parseWorkspace, seoulDay, type Workspace } from './workspace'

/* Main page summary. Habit Ninja reads the same workspace, so one load serves both cards. */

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

export type ExecutionSummary = { open: number; carried: number; done: number; closed: boolean; current: { title: string; elapsed: string } | null }

export function executionSummary(w: Workspace, now = Date.now()): ExecutionSummary {
  const { today } = w
  const open = w.tasks.filter(t => t.status === 'open' && t.scheduled_date <= today)
  const current = open.find(t => t.id === w.active_id)
  return {
    open: open.length,
    carried: open.filter(t => t.scheduled_date < today).length,
    done: w.tasks.filter(t => t.status === 'completed' && t.completed_at && seoulDay(t.completed_at) === today).length,
    closed: w.days.some(d => d.day === today && d.closed),
    current: current ? { title: current.title, elapsed: formatDuration(elapsedTime(current.elapsed_ms ?? 0, current.running_since, now)) } : null,
  }
}

/** The local preview's sample day, matching the preview tracker. */
export function previewExecutionSummary(): ExecutionSummary {
  const open = sampleTasks.filter(t => !t.done)
  return { open: open.length, carried: open.filter(t => t.date < sampleDay).length, done: sampleTasks.filter(t => t.done && t.date === sampleDay).length, closed: false, current: null }
}

export function executionView(s: ExecutionSummary): TodayView {
  const action = { label: '과업 열기', to: '/execution-tracker' }
  if (s.closed) return { headline: '오늘을 마감했어요', detail: `완료한 과업 ${s.done}개`, action: { label: '집행록 보기', to: '/execution-tracker' } }
  if (s.current) return { headline: `지금 · ${s.current.title}`, detail: `${s.current.elapsed} 집행 중 · 남은 과업 ${s.open}개`, action }
  if (s.open) return { headline: `남은 과업 ${s.open}개`, detail: [s.carried && `이어온 과업 ${s.carried}개`, `완료 ${s.done}개`].filter(Boolean).join(' · '), action }
  return s.done
    ? { headline: '오늘 과업을 모두 마쳤어요', detail: `완료 ${s.done}개`, action }
    : { headline: '오늘 과업이 아직 없어요', detail: '오늘 할 일을 적고 시작해 보세요', action: { label: '과업 적기', to: '/execution-tracker' } }
}
