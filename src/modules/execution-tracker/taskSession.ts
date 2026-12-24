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
  result_note?: string
  review_note?: string
}
