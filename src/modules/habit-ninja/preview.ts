import { days, records, routines as examples, sampleDay } from '../execution-tracker/data'
import type { Workspace } from '../execution-tracker/workspace'

/** The local preview's routines and checks; the page and the main page card start from the same sample. */
export function createPreview(): Workspace {
  const routines = examples.map(example => ({
    id: example.id, title: example.title, minimum_action: example.detail, created_on: example.createdOn,
    archived: false, goal: '', expected_outcome: '', practice_cue: '', plan_since: example.createdOn, plan_revision: 0,
  }))
  return {
    today: sampleDay, revision: 0, active_id: null, tasks: [], events: [], days: [], routines,
    checks: routines.flatMap(routine => days.filter(day => records[`${routine.id}:${day}`]).map(day => ({
      routine_id: routine.id, day, practice_note: '', effort: null, plan_revision: 0,
    }))),
  }
}
