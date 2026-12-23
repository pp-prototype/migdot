import { concepts, type Concept } from './concepts'
import { packById, topics, type Question, type TopicId } from './bank'
import { MAX_PHOTOS_PER_ANSWER, newId, type Day, type Observation, type Photo, type Status, type Target, type TargetKind, type Work, type Workspace } from './model'
import { isWorkOpen, workOf, workQueue, worksOf, type WorkDef } from './works'

/* ---- targets ---- */

export type TargetInput = { name: string; kind: TargetKind; version: string; mine: boolean; packs: string[] }

export function addTarget(ws: Workspace, input: TargetInput, today: Day): { ws: Workspace; id: string } {
  const name = input.name.trim()
  const packs = [...new Set(input.packs)].filter(id => packById.get(id)?.kinds.includes(input.kind))
  if (!name) throw new Error('탐사할 제품 이름을 적어 주세요.')
  if (!packs.length) throw new Error('질문 묶음을 하나 이상 골라 주세요.')
  const target: Target = { id: newId(), name, kind: input.kind, version: input.version.trim(), mine: input.mine, packs, skipped: [], createdAt: today }
  return { ws: { ...ws, targets: [...ws.targets, target] }, id: target.id }
}

/** Removes the target with its answers, screens and works; returns the photo paths that no longer belong to anything. */
export function removeTarget(ws: Workspace, id: string): { ws: Workspace; orphaned: string[] } {
  const gone = ws.observations.filter(o => o.targetId === id)
  const screens = ws.screens.filter(s => s.targetId === id)
  return {
    ws: {
      ...ws, targets: ws.targets.filter(t => t.id !== id), observations: ws.observations.filter(o => o.targetId !== id),
      screens: ws.screens.filter(s => s.targetId !== id), works: ws.works.filter(w => w.targetId !== id),
    },
    orphaned: [...gone.flatMap(o => o.photos.map(p => p.path)), ...screens.map(s => s.photo.path)],
  }
}

/* ---- the queue: which question comes next ---- */

export const questionsOf = (target: Target): Question[] => {
  const seen = new Set<string>()
  return target.packs.flatMap(id => packById.get(id)?.questions ?? []).filter(q => !seen.has(q.id) && (seen.add(q.id), true))
}

export const observationOf = (ws: Workspace, targetId: string, questionId: string) =>
  ws.observations.find(o => o.targetId === targetId && o.questionId === questionId)

/** A question is open when it has no condition, or the question it depends on has a seen (확인 or 추론) answer that matches. */
export function isOpen(ws: Workspace, target: Target, q: Question): boolean {
  if (!q.opensWhen) return true
  const before = observationOf(ws, target.id, q.opensWhen.question)
  if (!before || before.status === 'unknown') return false
  return !q.opensWhen.is || q.opensWhen.is.includes(before.answer)
}

/** Open questions without an answer: never-skipped ones first in bank order, then the skipped ones in the order they were skipped. */
export function queue(ws: Workspace, target: Target): Question[] {
  const waiting = questionsOf(target).filter(q => isOpen(ws, target, q) && !observationOf(ws, target.id, q.id))
  const fresh = waiting.filter(q => !target.skipped.includes(q.id))
  const later = target.skipped.map(id => waiting.find(q => q.id === id)).filter((q): q is Question => !!q)
  return [...fresh, ...later]
}

export const nextQuestion = (ws: Workspace, target: Target): Question | null => queue(ws, target)[0] ?? null

export type Card = { kind: 'question'; q: Question } | { kind: 'work'; def: WorkDef }

/**
 * What the question card shows next. Works mix in as soon as they open: open works not passed over come first, then
 * unanswered questions, then whatever was skipped (works before questions).
 */
export function cards(ws: Workspace, target: Target): Card[] {
  const { fresh, later } = workQueue(ws, target)
  const waiting = queue(ws, target)
  const asks = (list: Question[]) => list.map(q => ({ kind: 'question' as const, q }))
  return [
    ...fresh.map(def => ({ kind: 'work' as const, def })),
    ...asks(waiting.filter(q => !target.skipped.includes(q.id))),
    ...later.map(def => ({ kind: 'work' as const, def })),
    ...asks(waiting.filter(q => target.skipped.includes(q.id))),
  ]
}

export const nextCard = (ws: Workspace, target: Target): Card | null => cards(ws, target)[0] ?? null

export type Progress = { answered: number; waiting: number; locked: number; counts: Record<Status, number> }

export function progressOf(ws: Workspace, target: Target): Progress {
  const counts: Record<Status, number> = { confirmed: 0, inferred: 0, unknown: 0 }
  let answered = 0, waiting = 0, locked = 0
  for (const q of questionsOf(target)) {
    if (!isOpen(ws, target, q)) { locked++; continue }
    const obs = observationOf(ws, target.id, q.id)
    if (obs) { answered++; counts[obs.status]++ } else waiting++
  }
  return { answered, waiting, locked, counts }
}

/** Passes over a question or a work (by its ID); it comes back after everything else. */
export function skip(ws: Workspace, targetId: string, questionId: string): Workspace {
  return { ...ws, targets: ws.targets.map(t => (t.id === targetId ? { ...t, skipped: [...t.skipped.filter(id => id !== questionId), questionId] } : t)) }
}

/* ---- answers ---- */

export type AnswerInput = { answer: string; note: string; status: Status; photos: Photo[] }

/** Why the answer cannot be saved yet, or null. A 미확인 answer needs no value but should say why. */
export function answerProblem(q: Question, input: AnswerInput): string | null {
  if (input.photos.length > MAX_PHOTOS_PER_ANSWER) return `사진은 답 하나에 ${MAX_PHOTOS_PER_ANSWER}장까지 붙일 수 있습니다.`
  if (input.status === 'unknown') return input.note.trim() ? null : '아직 모르는 이유를 메모에 짧게 적어 주세요. 연구서에 미확인 사유로 남습니다.'
  const value = input.answer.trim()
  if (q.answer.kind === 'text') return value ? null : '본 것을 짧게 적어 주세요.'
  const values = q.answer.kind === 'yesno' ? ['yes', 'no'] : q.answer.options.map(o => o.value)
  return values.includes(value) ? null : '답을 하나 골라 주세요.'
}

/** Saves (or replaces) the answer to one question. Returns the photo paths the new answer dropped. */
export function answer(ws: Workspace, targetId: string, q: Question, input: AnswerInput, today: Day): { ws: Workspace; dropped: string[] } {
  const problem = answerProblem(q, input)
  if (problem) throw new Error(problem)
  const before = observationOf(ws, targetId, q.id)
  const next: Observation = {
    id: before?.id ?? newId(), targetId, questionId: q.id, status: input.status,
    answer: input.status === 'unknown' ? '' : input.answer.trim(), note: input.note.trim(),
    photos: input.photos.map(p => ({ ...p, caption: p.caption.trim() })), answeredAt: today,
  }
  const kept = new Set(next.photos.map(p => p.path))
  return {
    ws: {
      ...ws,
      observations: before ? ws.observations.map(o => (o === before ? next : o)) : [...ws.observations, next],
      targets: ws.targets.map(t => (t.id === targetId ? { ...t, skipped: t.skipped.filter(id => id !== q.id) } : t)),
    },
    dropped: (before?.photos ?? []).map(p => p.path).filter(path => !kept.has(path)),
  }
}

/** Clears an answer so the question is asked again. Returns the photo paths it held. */
export function clearAnswer(ws: Workspace, targetId: string, questionId: string): { ws: Workspace; dropped: string[] } {
  const before = observationOf(ws, targetId, questionId)
  if (!before) return { ws, dropped: [] }
  return { ws: { ...ws, observations: ws.observations.filter(o => o !== before) }, dropped: before.photos.map(p => p.path) }
}

/** The answer as the paper reads it. */
export function sentenceOf(q: Question, obs: Observation): string {
  if (obs.status === 'unknown') return `아직 확인하지 못했다: ${q.ask}`
  const a = q.answer
  if (a.kind === 'yesno') return obs.answer === 'yes' ? a.yes : a.no
  if (a.kind === 'choice') return a.options.find(o => o.value === obs.answer)?.says ?? obs.answer
  return `${a.lead}: ${obs.answer}`
}

/** The label of a chosen value, for showing the answer back. */
export function answerLabel(q: Question, value: string): string {
  if (q.answer.kind === 'yesno') return value === 'yes' ? '예' : value === 'no' ? '아니요' : ''
  if (q.answer.kind === 'choice') return q.answer.options.find(o => o.value === value)?.label ?? ''
  return value
}

/** Concepts an answer points to. A 미확인 answer points to none: nothing was seen yet. */
export function conceptsOf(q: Question, obs: Observation | undefined): Concept[] {
  if (!obs || obs.status === 'unknown') return []
  return (q.concepts ?? []).filter(c => !c.when || c.when.includes(obs.answer)).map(c => concepts.get(c.id)).filter((c): c is Concept => !!c)
}

/* ---- the paper ---- */

export type Figure = { n: number; photo: Photo }
export type PaperItem =
  | { kind: 'answer'; q: Question; obs: Observation; sentence: string; figures: Figure[]; concepts: Concept[] }
  | { kind: 'open'; q: Question }
  | { kind: 'work'; def: WorkDef; work: Work; figure: number; concepts: Concept[] }
  | { kind: 'openWork'; def: WorkDef }
export type PaperSection = { title: string; items: PaperItem[] }
export type PaperChapter = { topic: TopicId; name: string; ask: string; sections: PaperSection[]; locked: number }
/** `records` counts the answers and works that point to the concept. */
export type Paper = { chapters: PaperChapter[]; figures: number; index: { concept: Concept; records: string[] }[] }

/**
 * Chapters in topic order; in each chapter the works' figures come first, then the questions in bank order. Figures are
 * numbered through the whole paper. Locked questions and works stay out of sight and are only counted.
 */
export function paperOf(ws: Workspace, target: Target): Paper {
  let figure = 0
  const index = new Map<string, { concept: Concept; records: string[] }>()
  const note = (found: Concept[], record: string) => {
    for (const c of found) {
      const entry = index.get(c.id) ?? { concept: c, records: [] }
      entry.records.push(record)
      index.set(c.id, entry)
    }
  }
  const chapters: PaperChapter[] = []
  const asks = questionsOf(target)
  const tasks = worksOf(target)
  for (const topic of topics) {
    const mineW = tasks.filter(w => w.topic === topic.id)
    const mine = asks.filter(q => q.topic === topic.id)
    if (!mine.length && !mineW.length) continue
    const sections: PaperSection[] = []
    const into = (title: string) => {
      let section = sections.find(s => s.title === title)
      if (!section) sections.push(section = { title, items: [] })
      return section
    }
    let locked = 0
    for (const def of mineW) {
      if (!isWorkOpen(ws, target, def)) { locked++; continue }
      const work = workOf(ws, target.id, def.id)
      if (!work?.done) { into(def.section).items.push({ kind: 'openWork', def }); continue }
      const found = def.concepts.map(id => concepts.get(id)).filter((c): c is Concept => !!c)
      note(found, def.id)
      into(def.section).items.push({ kind: 'work', def, work, figure: ++figure, concepts: found })
    }
    for (const q of mine) {
      if (!isOpen(ws, target, q)) { locked++; continue }
      const obs = observationOf(ws, target.id, q.id)
      if (!obs) { into(q.section).items.push({ kind: 'open', q }); continue }
      const found = conceptsOf(q, obs)
      note(found, q.id)
      into(q.section).items.push({ kind: 'answer', q, obs, sentence: sentenceOf(q, obs), figures: obs.photos.map(photo => ({ n: ++figure, photo })), concepts: found })
    }
    chapters.push({ topic: topic.id, name: topic.name, ask: topic.ask, sections, locked })
  }
  return { chapters, figures: figure, index: [...index.values()].sort((a, b) => a.concept.name.localeCompare(b.concept.name, 'ko')) }
}

/* ---- search ---- */

export type Finding = { target: Target; q: Question; obs: Observation; sentence: string }
export type SearchResult = { concepts: { concept: Concept; findings: Finding[] }[]; findings: Finding[] }

const fold = (s: string) => s.toLowerCase().replace(/\s+/g, '')

/** Every seen answer, with the question it answers; answers whose question is closed again stay out. */
export function findingsOf(ws: Workspace): Finding[] {
  return ws.targets.flatMap(target => questionsOf(target).flatMap(q => {
    const obs = observationOf(ws, target.id, q.id)
    return obs && isOpen(ws, target, q) ? [{ target, q, obs, sentence: sentenceOf(q, obs) }] : []
  }))
}

/** Concepts found so far across every product, most-seen first. */
export function discoveredConcepts(ws: Workspace): { concept: Concept; findings: Finding[] }[] {
  const by = new Map<string, { concept: Concept; findings: Finding[] }>()
  for (const f of findingsOf(ws)) for (const c of conceptsOf(f.q, f.obs)) {
    const entry = by.get(c.id) ?? { concept: c, findings: [] }
    entry.findings.push(f)
    by.set(c.id, entry)
  }
  return [...by.values()].sort((a, b) => b.findings.length - a.findings.length || a.concept.name.localeCompare(b.concept.name, 'ko'))
}

/** Matches concepts by name, English name and summary, and answers by product, question, answer, note and captions. Spaces and case are ignored. */
export function search(ws: Workspace, query: string): SearchResult {
  const needle = fold(query)
  if (!needle) return { concepts: [], findings: [] }
  const hit = (...texts: string[]) => texts.some(t => fold(t).includes(needle))
  const known = discoveredConcepts(ws)
  const matchedConcepts = [...concepts.values()]
    .filter(c => hit(c.name, c.aka, c.summary))
    .map(c => known.find(k => k.concept.id === c.id) ?? { concept: c, findings: [] })
  const findings = findingsOf(ws).filter(f => hit(f.target.name, f.q.ask, f.q.section, f.sentence, f.obs.note, ...f.obs.photos.map(p => p.caption)))
  return { concepts: matchedConcepts, findings }
}
