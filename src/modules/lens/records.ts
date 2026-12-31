import { seoulDay } from '../../../supabase/functions/_shared/daily-dots.ts'
import type { Achievement, Clear, Project } from '../../../supabase/functions/_shared/lens.ts'
import type { Save } from './Dashboard'

export type Entry = { project: Project; mission: Achievement; clear: Clear }

export function entriesOf(project: Project): Entry[] {
  return project.clears.flatMap(clear => {
    const mission = project.achievements.find(a => a.id === clear.achievement)
    return mission ? [{ project, mission, clear }] : []
  })
}

export const detailPath = ({ project, mission }: Entry) => '/lens/gallery/' + project.id + '/' + mission.id
export const daysSince = (project: Project, day: string) =>
  Math.max(1, 1 + (Date.parse(day) - Date.parse(seoulDay(new Date(project.createdAt)))) / 86400000)

export function tagsOf({ project, mission }: Entry) {
  const tags = []
  if (mission.type === 'FIRST') tags.push('첫 달성')
  if (project.tiers?.some(t => t.gate === mission.id)) tags.push('관문 돌파')
  if (mission.type === 'FINISH') tags.push('완결')
  if (mission.memory?.best) tags.push('개인 최고')
  if (mission.memory?.featured) tags.push('대표 업적')
  return tags.length ? tags : ['성장 기록']
}

// A stale form must never overwrite a newer save or recreate a deleted project.
export async function updateRecord(save: Save, original: Project, changes: Partial<Project>) {
  let applied = false
  const saved = await save(w => {
    if (!w.projects.includes(original)) return w
    applied = true
    return { ...w, projects: w.projects.map(p => p === original ? { ...p, ...changes } : p) }
  })
  return !!saved && applied
}
