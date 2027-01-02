import { geukgiReport } from "./geukgiReport.ts"
import { mealReview } from './meal.ts'
import { defineJob, field, textField, type Job } from './core.ts'
import { stillaJobs } from './stilla.ts'
import { isVoiceId, voices, type VoiceId } from './voices.ts'

/** Speaks one line to a character, to judge the sheet and compare models. */
const voiceCheck = defineJob<{ voice: VoiceId; line: string }, { reply: string }>({
  module: null,
  model: 'claude-opus-5-6',
  effort: 'low',
  maxTokens: 4000,
  cache: false,
  voice: input => voices[input.voice],
  task: '사용자의 말에 이 인물로서 세 문장 안으로 답한다. 한국어로 쓴다.',
  schema: { type: 'object', properties: { reply: { type: 'string', description: '인물의 대답' } }, required: ['reply'], additionalProperties: false },
  read: body => {
    const voice = field(body, 'voice'), line = textField(body, 'line', 1000)
    return isVoiceId(voice) && line ? { voice, line } : null
  },
  ask: input => input.line,
  check: json => {
    const reply = textField(json, 'reply', 4000)
    return reply ? { reply } : null
  },
})

export const jobs: Record<string, Job> = { 'hangjeok-meal': mealReview, 'hangjeok-report': geukgiReport, 'voice-check': voiceCheck, ...stillaJobs }
export const findJob = (id: unknown) => typeof id === 'string' && Object.hasOwn(jobs, id) ? jobs[id] : null
