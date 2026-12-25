// 스틸라's pen pal: what is stored, and every rule that needs no AI. The app and ai-gateway both use it,
// so a postcard written overnight and one written on the spot start from the same input.
// Design: docs/development/stilla/design.md

/** YYYY-MM-DD in Seoul. */
export type Day = string
export type Source = { lesson?: number; page?: number; place?: string }
export type StoredWord = { id: string; language: string; text: string; meaning: string; pronunciation?: string; notes?: string; addedAt?: Day; source?: Source }

export const levels = [
  { id: 'a1', label: '막 시작했어요', hint: 'JLPT N5, A1' },
  { id: 'a2', label: '짧은 글을 읽어요', hint: 'JLPT N4, A2' },
  { id: 'b1', label: '일상 글을 읽어요', hint: 'JLPT N3, B1' },
  { id: 'b2', label: '신문을 더듬더듬 읽어요', hint: 'JLPT N2, B2' },
  { id: 'c1', label: '웬만한 글은 읽어요', hint: 'JLPT N1, C1' },
] as const
export type Level = typeof levels[number]['id']

export const places = ['harbor', 'street', 'station', 'cafe', 'hill', 'room'] as const
export const weathers = ['clear', 'cloudy', 'rain', 'snow'] as const
export const times = ['morning', 'day', 'evening', 'night'] as const
export type Scene = { place: typeof places[number]; weather: typeof weathers[number]; time: typeof times[number] }

export type Profile = { language: string; level: Level; reason: string; likes: string }
/** Settled once. `life` holds the facts that must never change. */
export type Friend = { name: string; nameKo: string; age: number; place: string; placeKo: string; job: string; life: string[]; hello: string }
/** `as` is the word exactly as it stands in the text. */
export type Mine = { word: string; as: string }
export type Gloss = { as: string; base: string; reading: string; meaning: string; fresh: boolean }
export type Writing = { text: string[]; mine: Mine[]; gloss: Gloss[]; memory: string }
export type Postcard = Writing & { scene: Scene }
export type HelpLine = { original: string; translation: string; note: string }
export type Fix = { wrong: string; right: string; why: string; meaning: string }
export type Correction = { comment: string; fixes: Fix[] }
export type Mail = Postcard & {
  id: string
  day: Day
  readAt?: number
  help?: HelpLine[]
  reply?: { text: string; at: number; correction?: Correction; letter?: Writing }
}
export type Plan = { exam: string; date: Day; lessons: number }
export type Penpal = { profile: Profile; candidates?: Friend[]; friend?: Friend; mail: Mail[]; plan?: Plan }

type Review = { cardId: string; due: number; at: number }
export type PenpalWorkspace = { words: StoredWord[]; reviews: Review[]; penpal?: Penpal }

const DAY_MS = 86_400_000
export const seoulDay = (at: number): Day => new Date(at + 9 * 3_600_000).toISOString().slice(0, 10)
const same = (a: string, b: string) => a.trim().normalize('NFC').toLowerCase() === b.trim().normalize('NFC').toLowerCase()

const WORDS_SENT = 12, NEWEST = 5, REST_CARDS = 3
/** Newest words first, then those due for another look, then those not seen in a postcard for longest. */
export function pickWords(workspace: PenpalWorkspace, now: number): StoredWord[] {
  const { penpal } = workspace
  if (!penpal) return []
  const all = workspace.words.filter(word => same(word.language, penpal.profile.language))
  const lastSeen = new Map<string, number>()
  penpal.mail.forEach((mail, index) => { for (const { word } of [...mail.mine, ...mail.reply?.letter?.mine ?? []]) lastSeen.set(word, index) })
  const resting = (word: StoredWord) => (lastSeen.get(word.text) ?? -Infinity) >= penpal.mail.length - REST_CARDS
  const due = new Map(workspace.reviews.map(review => [review.cardId, review.due]))
  const ready = all.filter(word => !resting(word)).reverse()
  const newest = ready.slice(0, NEWEST), rest = ready.slice(NEWEST)
  const waiting = rest.filter(word => (due.get(word.id) ?? Infinity) <= now).sort((a, b) => due.get(a.id)! - due.get(b.id)!)
  const others = rest.filter(word => !waiting.includes(word)).sort((a, b) => (lastSeen.get(a.text) ?? -1) - (lastSeen.get(b.text) ?? -1))
  return [...newest, ...waiting, ...others].slice(0, WORDS_SENT)
}

export type Ease = 'easier' | 'same' | 'harder'
/** Asking for help twice in the last five makes it easier; five in a row without help makes it a little harder. */
export function easeOf(mail: Mail[]): Ease {
  const read = mail.filter(item => item.readAt).slice(-5)
  const helped = read.filter(item => item.help).length
  return helped >= 2 ? 'easier' : read.length === 5 && !helped ? 'harder' : 'same'
}

const clip = (text: string, limit: number) => text.length > limit ? `${text.slice(0, limit - 1)}…` : text
const MEMORIES = 40, RECENT = 3

/** What both postcards and letters are written from. */
export type WritingInput = {
  language: string; level: Level; friend: Friend; likes: string; ease: Ease; day: Day
  words: { text: string; meaning: string }[]
  memories: string[]
  recent: string[]
  /** Their last reply, or the one a letter answers. */
  reply: string
}
export function writingInput(workspace: PenpalWorkspace, now: number): WritingInput | null {
  const { penpal } = workspace
  if (!penpal?.friend) return null
  const { mail, profile, friend } = penpal
  const written = mail.flatMap(item => [item, ...item.reply?.letter ? [item.reply.letter] : []])
  return {
    language: profile.language, level: profile.level, friend, likes: profile.likes, ease: easeOf(mail), day: seoulDay(now),
    words: pickWords(workspace, now).map(word => ({ text: clip(word.text, 60), meaning: clip(word.meaning, 80) })),
    memories: written.slice(-MEMORIES).map(item => clip(item.memory, 200)),
    recent: written.slice(-RECENT).map(item => clip(item.text.join('\n'), 1500)),
    reply: clip(mail.filter(item => item.reply).at(-1)?.reply?.text ?? '', 2000),
  }
}

export type Segment = { text: string; mine?: Mine; gloss?: Gloss }
/** Splits a paragraph so that each marked word can be touched. The longest match wins, and my words win over glosses. */
export function segments(paragraph: string, { mine, gloss }: Pick<Writing, 'mine' | 'gloss'>): Segment[] {
  const marks: Segment[] = [...mine.map(item => ({ text: item.as, mine: item })), ...gloss.map(item => ({ text: item.as, gloss: item }))]
    .filter(mark => mark.text).sort((a, b) => b.text.length - a.text.length)
  const out: Segment[] = []
  let plain = ''
  for (let at = 0; at < paragraph.length;) {
    const mark = marks.find(item => paragraph.startsWith(item.text, at))
    if (!mark) { plain += paragraph[at++]; continue }
    if (plain) { out.push({ text: plain }); plain = '' }
    out.push(mark)
    at += mark.text.length
  }
  if (plain) out.push({ text: plain })
  return out
}

/** The reply with each fix in place. A fix whose words are not in the text is only listed below it. */
export function corrected(text: string, fixes: Fix[]): { text: string; fix?: Fix }[] {
  let parts: { text: string; fix?: Fix }[] = [{ text }]
  for (const fix of fixes) {
    if (!fix.wrong) continue
    const index = parts.findIndex(part => !part.fix && part.text.includes(fix.wrong))
    if (index < 0) continue
    const [before, after] = [parts[index].text.slice(0, parts[index].text.indexOf(fix.wrong)), parts[index].text.slice(parts[index].text.indexOf(fix.wrong) + fix.wrong.length)]
    parts = [...parts.slice(0, index), ...before ? [{ text: before }] : [], { text: fix.wrong, fix }, ...after ? [{ text: after }] : [], ...parts.slice(index + 1)]
  }
  return parts
}

export type MonthPlan = { exam: string; monthsLeft: number; from: number; upTo: number; reached: number; lessons: number }
/** The teacher's proposal for this month. It holds still all month because it counts from what was in the book when the month began. */
export function monthPlan(words: StoredWord[], plan: Plan | undefined, today: Day): MonthPlan | null {
  if (!plan || plan.date <= today) return null
  const monthStart = `${today.slice(0, 7)}-01`
  const highest = (list: StoredWord[]) => Math.min(plan.lessons, Math.max(0, ...list.map(word => word.source?.lesson ?? 0)))
  const from = highest(words.filter(word => !word.addedAt || word.addedAt < monthStart))
  const monthsLeft = Math.max(1, Math.round((Date.parse(plan.date) - Date.parse(monthStart)) / DAY_MS / 30.4))
  return { exam: plan.exam, monthsLeft, from, upTo: Math.min(plan.lessons, from + Math.ceil((plan.lessons - from) / monthsLeft)), reached: highest(words), lessons: plan.lessons }
}
