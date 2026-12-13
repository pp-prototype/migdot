export type ExecutionStep = {
  id: string
  title: string
  elapsed_ms: number
  completed: boolean
}

export type TaskSession = {
  completion_goal?: string
  target_minutes?: number | null
  first_started_at?: string | null
  running_since?: string | null
  elapsed_ms?: number
  steps?: ExecutionStep[]
  active_step_id?: string | null
  step_started_at?: string | null
  /** Overrun guard (202612040004): last "계속 집행", warning sent, auto-stop notice. */
  checked_at?: string | null
  overrun_warned_at?: string | null
  auto_stopped_at?: string | null
  /** Presence (202612130001): last watch-window heartbeat, and the step to resume after a hold. */
  last_seen_at?: string | null
  held_step_id?: string | null
  result_note?: string
  review_note?: string
}

export const MAX_TASKS_PER_DRAFT = 20
export const MAX_TASK_TITLE = 100

export function splitTasks(draft: string) {
  const lines = draft
    .replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/gmu, '')
    .replace(/(?<!\S)그리고\s+/gu, '\n')
    .replace(/(하고|쓰고|읽고|보고|보내고|먹고|걷고|듣고|찾고|적고|만들고|끝내고),?\s+(?=\S)/gu,
      verb => `${verb.trim().replace(/,$/, '').replace(/고$/, '기')}\n`)
  return lines.split(/\r?\n|[;；。]|\.(?=\s|$)/u)
    .map(line => line.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)?(?:나는\s+오늘(?:은)?\s*[,，]?\s*)?/u, '')
      .replace(/(?:할 것이다|할 거야|하겠다)$/u, '하기').trim())
    .filter(Boolean)
}

export function elapsedTime(saved = 0, runningSince?: string | null, now = Date.now()) {
  return saved + (runningSince ? Math.max(0, now - Date.parse(runningSince)) : 0)
}

export function formatDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  const pair = (value: number) => String(value).padStart(2, '0')
  return `${pair(Math.floor(seconds / 3600))}:${pair(Math.floor(seconds / 60) % 60)}:${pair(seconds % 60)}`
}

export function stopSession<T extends TaskSession>(task: T, now: number): T {
  return {
    ...task, elapsed_ms: elapsedTime(task.elapsed_ms, task.running_since, now), running_since: null,
    steps: task.steps?.map(step => step.id === task.active_step_id
      ? { ...step, elapsed_ms: elapsedTime(step.elapsed_ms, task.step_started_at, now) } : step),
    active_step_id: null, step_started_at: null,
  }
}

export function sessionAt<T extends TaskSession>(task: T, day: string) {
  const endOfDay = Date.parse(`${day}T00:00:00+09:00`) + 86400000
  return stopSession(task, Math.min(Date.now(), endOfDay))
}
