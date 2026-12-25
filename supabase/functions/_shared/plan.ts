/*
 * 목표 설계실: the staircase a goal's answers add up to, and what its end says about planning
 * (docs/development/goal-keeper/design.md). The app, the Edge Function (Deno) and the Playwright tests (Node) all load this file.
 */

/** 'YYYY-MM-DD' in Asia/Seoul. */
export type Day = string
/** `day` 1 = Monday … 7 = Sunday; `part` 0 = morning, 1 = daytime, 2 = evening. */
export type Slot = { day: number; part: 0 | 1 | 2; hours: number }
/** A number to reach, or a thing whose `name` says when it is finished. */
export type Metric = { kind: 'number'; name: string; unit: string; from: number; to: number } | { kind: 'thing'; name: string }
/** `amount` is what one sitting adds to a number; a thing is guessed whole in `total` hours instead. */
export type Act = { what: string; hours: number; amount?: number; total?: number }
export type Result = 'done' | 'part' | 'miss'
export type Verdict = { result: Result; why: string; value?: number; endedAt: Day; at: Day }

export type Design = {
  id: string
  createdAt: Day
  title: string
  metric?: Metric
  /** The user looked again at a metric that read like a chore (…하기) and kept it. */
  resultOk?: boolean
  /** What must hold while the metric climbs; '' when climbing cannot lead away from the goal. */
  drift?: string
  act?: Act
  slots?: Slot[]
  /** Another confirmed design uses the same hours, and the user keeps both. */
  clashOk?: boolean
  giveUp?: string
  due?: Day
  /** The user kept the period after hearing how long earlier plans really took. */
  ratioOk?: boolean
  confirmedAt?: Day
  verdict?: Verdict
  /** The judged design this one continues. */
  from?: string
}

const DAY_MS = 86_400_000
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: Day, n: number): Day => new Date(toMs(day) + n * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from: Day, to: Day) => Math.round((toMs(to) - toMs(from)) / DAY_MS)
const isDay = (value: unknown): value is Day => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(toMs(value))
/** Sums of 0.1-like steps drift in floating point; nothing here needs more than four decimals. */
const tidy = (n: number) => Math.round(n * 1e4) / 1e4

/* ---- the staircase ---- */

export const weekHours = (d: Design) => tidy((d.slots ?? []).reduce((sum, slot) => sum + slot.hours, 0))

/** How far there is to go: units of the number, or hours of work for a thing. */
export function distance(d: Design): number | null {
  if (!d.metric) return null
  if (d.metric.kind === 'number') return tidy(Math.abs(d.metric.to - d.metric.from))
  return d.act?.total ?? null
}

/** What one week adds, in the units of `distance`. */
export function perWeek(d: Design): number | null {
  const hours = weekHours(d)
  if (!d.act || !d.metric || !hours) return null
  if (d.metric.kind === 'thing') return hours
  return d.act.amount && d.act.hours ? tidy((hours / d.act.hours) * d.act.amount) : null
}

export function weeksNeeded(d: Design): number | null {
  const total = distance(d), step = perWeek(d)
  return total && step ? Math.max(1, Math.ceil(tidy(total / step))) : null
}

/** Whole weeks between the start (the day it was confirmed, or today for a draft) and the due day. */
export const weeksGiven = (d: Design, today: Day): number | null => (d.due ? Math.floor(daysBetween(d.confirmedAt ?? today, d.due) / 7) : null)

export function fits(d: Design, today: Day): boolean {
  const need = weeksNeeded(d), given = weeksGiven(d, today)
  return need !== null && given !== null && given >= 1 && need <= given
}

/** How much is still missing on the due day, in the units of `distance`. */
export function shortfall(d: Design, today: Day): number {
  const total = distance(d), step = perWeek(d), given = weeksGiven(d, today)
  return total === null || step === null || given === null ? 0 : tidy(Math.max(0, total - step * Math.max(0, given)))
}

/** The three ways to make the sum work, each worked out from the user's own answers. A target is offered only for a number. */
export function changes(d: Design, today: Day): { due: Day; weeks: number; hours: number; target: number | null } | null {
  const need = weeksNeeded(d), given = weeksGiven(d, today), total = distance(d), step = perWeek(d)
  if (!need || !given || given < 1 || !total || !step) return null
  const hours = Math.ceil(tidy((weekHours(d) * total) / (step * given) * 2)) / 2
  let target: number | null = null
  if (d.metric?.kind === 'number') {
    const reach = step * given, { from, to } = d.metric
    const whole = Number.isInteger(from) && Number.isInteger(to) && reach >= 1
    const amount = whole ? Math.floor(tidy(reach)) : Math.floor(tidy(reach * 10)) / 10
    if (amount > 0) target = tidy(from + Math.sign(to - from) * amount)
  }
  return { due: addDays(d.confirmedAt ?? today, need * 7), weeks: need, hours, target }
}

/* ---- the questions ---- */

export type Step = 'title' | 'metric' | 'result' | 'drift' | 'act' | 'slots' | 'clash' | 'giveUp' | 'due' | 'ratio' | 'fit' | 'confirm'

/** '…하기' names something to do, not something reached. */
export const readsLikeChore = (metric: Metric | undefined) => !!metric && /(하|쓰|읽|보|가|먹|외우|만들|배우|듣|달리|짓|그리|치|풀)기$/.test(metric.name.trim())

export const isOpen = (d: Design) => !!d.confirmedAt && !d.verdict

/** Hours that confirmed, unfinished designs already use. */
export function clashes(d: Design, all: Design[]): { slot: Slot; title: string }[] {
  return (d.slots ?? []).flatMap(slot => all
    .filter(other => other.id !== d.id && isOpen(other) && other.slots?.some(o => o.day === slot.day && o.part === slot.part))
    .map(other => ({ slot, title: other.title })))
}

/** The first question that still has no answer. */
export function nextStep(d: Design, all: Design[], today: Day): Step {
  if (!d.title.trim()) return 'title'
  if (!d.metric) return 'metric'
  if (readsLikeChore(d.metric) && !d.resultOk) return 'result'
  if (d.drift === undefined) return 'drift'
  if (!d.act) return 'act'
  if (!weekHours(d)) return 'slots'
  if (!d.clashOk && clashes(d, all).length) return 'clash'
  if (!d.giveUp?.trim()) return 'giveUp'
  if ((weeksGiven(d, today) ?? 0) < 1) return 'due'
  if (!fits(d, today)) return 'fit'
  const ratio = usualRatio(all)
  if (ratio !== null && ratio > 1.05 && !d.ratioOk) return 'ratio'
  return 'confirm'
}

export type Check = 'metric' | 'time' | 'period'
export function checks(d: Design, all: Design[], today: Day): Record<Check, boolean> {
  if (d.confirmedAt) return { metric: true, time: true, period: true }
  const step = nextStep(d, all, today)
  return {
    metric: !['title', 'metric', 'result', 'drift'].includes(step),
    time: ['due', 'ratio', 'fit', 'confirm'].includes(step),
    period: step === 'confirm',
  }
}

/** Puts an answer in and takes back the later agreements it unsettles. */
export function answer(d: Design, patch: Partial<Design>): Design {
  const next = { ...d, ...patch }
  if ('metric' in patch) {
    if (!('resultOk' in patch)) delete next.resultOk
    // The guess about one sitting was made in the old metric's units.
    const old = d.metric, now = next.metric
    if (old && now && (old.kind !== now.kind || (old.kind === 'number' && now.kind === 'number' && old.unit !== now.unit))) delete next.act
  }
  if ('slots' in patch && !('clashOk' in patch)) delete next.clashOk
  if ('due' in patch && !('ratioOk' in patch)) delete next.ratioOk
  return next
}

/* ---- the end of the period ---- */

/** Confirmed, past its due day and not judged yet. */
export const awaits = (d: Design, today: Day) => isOpen(d) && !!d.due && d.due < today

/** Real time ÷ planned time. Partly done is stretched to the goal at the pace it went (`guess`); without a value there is nothing to say. */
export function ratioOf(d: Design): { ratio: number; guess: boolean } | null {
  if (!d.confirmedAt || !d.due || !d.verdict) return null
  const planned = Math.max(1, daysBetween(d.confirmedAt, d.due))
  const spent = Math.max(1, daysBetween(d.confirmedAt, d.verdict.endedAt))
  if (d.verdict.result === 'done') return { ratio: spent / planned, guess: false }
  if (d.verdict.result !== 'part' || d.metric?.kind !== 'number' || d.verdict.value === undefined) return null
  const share = (d.verdict.value - d.metric.from) / (d.metric.to - d.metric.from)
  return share > 0 && share < 1 ? { ratio: spent / planned / share, guess: true } : null
}

export const judged = (all: Design[]) => all.filter(d => d.verdict).sort((a, b) => a.verdict!.at.localeCompare(b.verdict!.at) || a.verdict!.endedAt.localeCompare(b.verdict!.endedAt))

/** The middle ratio of the judged designs; null until two of them can be measured. */
export function usualRatio(all: Design[]): number | null {
  const list = judged(all).flatMap(d => ratioOf(d)?.ratio ?? []).sort((a, b) => a - b)
  if (list.length < 2) return null
  const mid = list.length >> 1
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2
}

/** Reached within the period, out of everything judged. */
export function onTime(all: Design[]) {
  const list = judged(all)
  return { hit: list.filter(d => d.verdict!.result === 'done' && d.verdict!.endedAt <= d.due!).length, all: list.length }
}

/** A new draft for what is left of a judged design. */
export function carryOn(d: Design, id: string, today: Day): Design {
  const value = d.verdict?.value
  const metric = d.metric?.kind === 'number' && value !== undefined && value !== d.metric.to ? { ...d.metric, from: value } : d.metric
  return { id, createdAt: today, title: d.title, from: d.id, ...(metric && { metric }), ...(d.resultOk && { resultOk: true }), ...(d.drift !== undefined && { drift: d.drift }) }
}

/* ---- stored records ---- */

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null)

/** The designs in a stored workspace, or null when the studio has not been opened yet. */
export function readDesigns(workspace: unknown): Design[] | null {
  const studio = record(record(workspace)?.studio)
  if (!studio || !Array.isArray(studio.designs)) return null
  return (studio.designs as unknown[]).filter((d): d is Design => {
    const r = record(d)
    return !!r && typeof r.id === 'string' && typeof r.title === 'string'
  })
}

/**
 * Opening the studio over 골. 키퍼 records: running and waiting objectives become drafts that keep the title, the first
 * key result and a due day still ahead. Everything else stays stored and is not shown.
 */
export function draftsFromGoals(workspace: unknown, today: Day): Design[] {
  const ws = record(workspace)
  const goals = Array.isArray(ws?.goals) ? ws.goals.map(record) : []
  const measures = Array.isArray(ws?.measures) ? ws.measures.map(record) : []
  return goals.flatMap(goal => {
    if (!goal || (goal.state !== 'active' && goal.state !== 'waiting') || typeof goal.id !== 'string' || typeof goal.title !== 'string') return []
    const measure = measures.find(m => m?.goalId === goal.id)
    const version = record(Array.isArray(measure?.versions) ? measure.versions.at(-1) : null)
    let metric: Metric | undefined
    if (version && measure?.kind === 'number') {
      const { title, unit, start, target } = version
      if (typeof title === 'string' && typeof start === 'number' && typeof target === 'number' && start !== target) metric = { kind: 'number', name: title, unit: typeof unit === 'string' ? unit : '', from: start, to: target }
    } else if (version) {
      const name = [version.doneWhen, version.title].find(text => typeof text === 'string' && text.trim())
      if (name) metric = { kind: 'thing', name: name as string }
    }
    const due = [goal.end, version?.due].find(day => isDay(day) && daysBetween(today, day) >= 7) as Day | undefined
    return [{ id: goal.id, createdAt: today, title: goal.title, ...(metric && { metric }), ...(due && { due }) }]
  })
}

/* ---- the one notice ---- */

const clip = (text: string, size = 40) => (text.length > size ? `${text.slice(0, size - 1)}…` : text)

/** The evening after a due day, once per design: a day later the due day is no longer yesterday. */
export function verdictNotice(designs: Design[] | null, today: Day): { title: string; body: string; path: string } | null {
  const ended = (designs ?? []).filter(d => isOpen(d) && d.due === addDays(today, -1))
  if (!ended.length) return null
  const more = ended.length > 1 ? ` 기한이 끝난 설계도가 ${ended.length - 1}장 더 있습니다.` : ''
  return { title: '계획대로 됐습니까?', body: `‘${clip(ended[0].title)}’의 기한이 어제 끝났습니다.${more}`, path: `/goal-keeper/${encodeURIComponent(ended[0].id)}` }
}
