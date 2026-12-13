import type { LinkedTask } from '../execution-tracker/ports'
import { addDays, type Day, type TaskLink, type Workspace } from './model'
import { checkedOn } from './rules'

export type { TaskLink }

/* ---- project plan lines sent to the executioner as tasks ---- */

export const linksOf = (ws: Workspace): TaskLink[] => ws.links ?? []

export function addLink(ws: Workspace, link: Omit<TaskLink, 'status' | 'appliedOn'>): Workspace {
  return { ...ws, links: [...linksOf(ws), { ...link, status: 'open' }] }
}

/** The task sent from this project today, if any; one send per project and day. */
export function linkFor(ws: Workspace, projectId: string, today: Day): TaskLink | undefined {
  return linksOf(ws).filter(l => l.projectId === projectId && l.sentOn === today).at(-1)
}

/** Links whose task state still matters: not yet applied to the 7-day row (and not cancelled), or sent today. */
export function pendingLinkIds(ws: Workspace, today: Day): string[] {
  return linksOf(ws).filter(l => (!l.appliedOn && l.status !== 'cancelled') || l.sentOn === today).map(l => l.taskId)
}

/**
 * Brings link states up to date. A completed task ticks its project's day once (only inside the 7 days the row can edit);
 * the link then remembers it was applied, so a day the user unticks stays unticked. Returns null when nothing changed.
 */
export function applyLinked(ws: Workspace, tasks: LinkedTask[], today: Day): Workspace | null {
  const byId = new Map(tasks.map(t => [t.id, t]))
  const editableFrom = addDays(today, -6)
  const ticks: { projectId: string; day: Day }[] = []
  let changed = false
  const links = linksOf(ws).map(link => {
    const task = byId.get(link.taskId)
    if (!task) return link
    let next = link
    if (task.status !== link.status) next = { ...next, status: task.status }
    if (!link.appliedOn && task.status === 'completed' && task.completedOn) {
      next = { ...next, appliedOn: task.completedOn }
      if (task.completedOn >= editableFrom && task.completedOn <= today) ticks.push({ projectId: link.projectId, day: task.completedOn })
    }
    if (next !== link) changed = true
    return next
  })
  if (!changed) return null
  const projects = ws.projects.map(p => {
    const days = ticks.filter(t => t.projectId === p.id && !checkedOn(p, t.day)).map(t => t.day)
    return days.length ? { ...p, checks: [...new Set([...(p.checks ?? []), ...days])].sort() } : p
  })
  return { ...ws, projects, links }
}
