import type { TaskSession } from './taskSession'

/** Same values as public.execution_overrun_deadline and claim_execution_overrun_batch (202612040004). */
export const OVERRUN_DEFAULT_MINUTES = 90
export const OVERRUN_FACTOR = 1.5
export const OVERRUN_GRACE_MINUTES = 30

/** When a running task should be asked about: last confirmation (or start) + 1.5× target, else 90 minutes. */
export function overrunAt(session: TaskSession): number | null {
  if (!session.running_since) return null
  const since = Date.parse(session.checked_at ?? session.running_since)
  const minutes = session.target_minutes ? Math.round(session.target_minutes * OVERRUN_FACTOR) : OVERRUN_DEFAULT_MINUTES
  return since + minutes * 60_000
}

export function isOverrun(session: TaskSession, now: number): boolean {
  const at = overrunAt(session)
  return at !== null && now >= at
}
