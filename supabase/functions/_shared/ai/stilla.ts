// What 스틸라 may ask for. The rules without AI are in ../penpal.ts.
import { levels, places, times, weathers, type Correction, type Fix, type Friend, type Gloss, type HelpLine, type Level, type Mine, type Postcard, type Profile, type Writing, type WritingInput } from '../penpal.ts'
import { defineJob, field, textField, type Voice } from './core.ts'
import { voices } from './voices.ts'

const text = (description: string) => ({ type: 'string', description })
const list = (items: Record<string, unknown>, description?: string) => ({ type: 'array', items, ...(description ? { description } : {}) })
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })

const array = (value: unknown, limit: number): unknown[] | null => Array.isArray(value) && value.length <= limit ? value : null
/** Every item must pass; a browser that sends one bad item is refused as a whole. */
function every<T>(value: unknown, limit: number, read: (item: unknown) => T | null): T[] | null {
  const items = array(value, limit)?.map(read)
  return items && items.every(item => item !== null) ? items as T[] : null
}
/** A model's odd item is dropped instead: the rest of the letter is still good. */
const some = <T>(value: unknown, read: (item: unknown) => T | null): T[] => Array.isArray(value) ? value.flatMap(item => read(item) ?? []) : []
const plain = (limit: number) => (value: unknown) => typeof value === 'string' && value.length <= limit ? value : null
const optional = (body: unknown, name: string, limit: number) => textField(body, name, limit) ?? ''
const levelOf = (value: unknown): Level | null => levels.find(level => level.id === value)?.id ?? null

function readFriend(body: unknown): Friend | null {
  const name = textField(body, 'name', 40), nameKo = textField(body, 'nameKo', 40), place = textField(body, 'place', 60), placeKo = textField(body, 'placeKo', 60)
  const job = textField(body, 'job', 100), hello = textField(body, 'hello', 600), life = every(field(body, 'life'), 12, plain(300)), age = field(body, 'age')
  return name && nameKo && place && placeKo && job && hello && life?.length && typeof age === 'number' && age >= 19 && age < 100 ? { name, nameKo, age, place, placeKo, job, life, hello } : null
}

function readWriting(body: unknown): WritingInput | null {
  const language = textField(body, 'language', 40), level = levelOf(field(body, 'level')), friend = readFriend(field(body, 'friend')), day = textField(body, 'day', 10)
  const ease = (['easier', 'same', 'harder'] as const).find(item => item === field(body, 'ease'))
  const words = every(field(body, 'words'), 12, item => { const word = textField(item, 'text', 60); return word ? { text: word, meaning: optional(item, 'meaning', 80) } : null })
  const memories = every(field(body, 'memories'), 40, plain(200)), recent = every(field(body, 'recent'), 3, plain(1500))
  if (!language || !level || !friend || !day || !ease || !words || !memories || !recent) return null
  return { language, level, friend, day, ease, words, memories, recent, likes: optional(body, 'likes', 300), reply: optional(body, 'reply', 2000) }
}

/** The pen pal speaks from a sheet settled once, so every call gets the same person. */
const friendVoice = ({ friend, language }: WritingInput): Voice => ({
  who: `${friend.place}에 사는 ${friend.age}세 ${friend.name}이다. 하는 일: ${friend.job}. ${language}를 배우는 한국 사람과 펜팔을 한다.`,
  warmth: '다정하고 솔직하다. 오래 알고 지낼 친구로 쓴다. 연애 감정을 내비치지 않는다.',
  says: [friend.hello],
  does: ['자기 하루에서 일어난 작은 일 하나를 구체적으로 쓴다.', '지난 이야기를 기억하고 이어 간다.', '상대의 이야기를 하나 묻는다.'],
  never: ['가르치기, 틀린 곳을 고치거나 공부를 언급하기', '해석이나 한국어를 섞기', '단어를 배운 말이라고 알려 주기', '직접 만나자고 하거나 연락처를 주고받기'],
  facts: friend.life,
})

const EASE = { easier: '요즘 글이 조금 어려웠다. 문장을 더 짧게 끊고 쉬운 말로 쓴다.', same: '지금까지와 같은 어려움으로 쓴다.', harder: '요즘 막힘없이 읽었다. 이어지는 문장이나 새 문형을 한 군데 넣는다.' }
const context = (input: WritingInput) => [
  `오늘: ${input.day}`,
  `배우는 언어: ${input.language}, 수준: ${levels.find(level => level.id === input.level)!.hint}. ${EASE[input.ease]}`,
  input.likes && `상대가 좋아하는 것: ${input.likes}`,
  `상대가 담은 단어:\n${input.words.map(word => `- ${word.text}${word.meaning ? ` (${word.meaning})` : ''}`).join('\n') || '(아직 없음)'}`,
  input.memories.length && `지금까지의 이야기(오래된 것부터):\n${input.memories.map(line => `- ${line}`).join('\n')}`,
  input.recent.length && `최근에 내가 쓴 글:\n${input.recent.join('\n---\n')}`,
  input.reply && `상대의 마지막 답장:\n${input.reply}`,
].filter(Boolean).join('\n\n')

const WORD_RULES = `- 상대가 배우는 언어로만 쓴다. 그 수준의 기본 단어와 "상대가 담은 단어"로 쓴다.
- 담은 단어 가운데 이야기에 자연스럽게 어울리는 것만 3~6개 쓴다. 억지로 넣지 않는다. 활용해서 써도 된다.
- 수준을 넘는 새 단어는 1~3개만 쓴다.
- 최근에 쓴 글과 같은 소재, 같은 시작, 같은 맺음을 되풀이하지 않는다.
- mine: 실제로 쓴 담은 단어. word는 목록에 적힌 그대로, as는 글에 나온 모습 그대로.
- gloss: 담은 단어가 아니면서 이 수준에서 막힐 만한 말 5~12개. 한국어로 짧은 뜻을 단다. 새 단어는 fresh를 true로 한다.
- memory: 나중에 이어 쓸 수 있게 이번 글의 일을 한국어 한 문장으로 적는다.`

const writingSchema = {
  text: list({ type: 'string' }, '문단마다 하나씩'),
  mine: list(object({ word: text('목록에 적힌 단어'), as: text('글에 나온 모습') })),
  gloss: list(object({ as: text('글에 나온 모습'), base: text('사전에 나오는 꼴'), reading: text('읽는 법. 일본어는 히라가나, 필요 없으면 빈 글자'), meaning: text('한국어 뜻'), fresh: { type: 'boolean' } })),
  memory: text('한국어 한 문장'),
}
function checkWriting(json: unknown): Writing | null {
  const paragraphs = some(field(json, 'text'), item => typeof item === 'string' && item.trim() ? item.trim() : null)
  const all = paragraphs.join('\n'), memory = textField(json, 'memory', 1000)
  if (!all || all.length > 6000 || !memory) return null
  // A mark that is not in the text could never be touched.
  const stands = (body: unknown) => { const as = textField(body, 'as', 80); return as && all.includes(as) ? as : null }
  return {
    text: paragraphs, memory: memory.slice(0, 200),
    mine: some<Mine>(field(json, 'mine'), item => { const as = stands(item), word = textField(item, 'word', 60); return as && word ? { as, word } : null }),
    gloss: some<Gloss>(field(json, 'gloss'), item => {
      const as = stands(item), meaning = textField(item, 'meaning', 200)
      return as && meaning ? { as, meaning, base: textField(item, 'base', 80) ?? as, reading: optional(item, 'reading', 80), fresh: field(item, 'fresh') === true } : null
    }),
  }
}

const settings = { module: 'stilla', model: 'claude-opus-5-6', cache: false } as const

const friends = defineJob<Profile, Friend[]>({
  ...settings, effort: 'medium', maxTokens: 8000,
  voice: () => ({
    who: '외국어를 배우는 사람에게 펜팔 친구를 이어 주는 사람이다. 실제로 그 나라 어딘가에 살 법한 평범한 사람을 떠올린다.',
    warmth: '담백하다.', says: [], does: ['서로 사는 곳, 나이, 하는 일, 말씨가 뚜렷이 다른 세 사람을 떠올린다.'],
    never: ['실존 인물이나 작품 속 인물을 쓰기', '19세보다 어린 사람을 쓰기', '흔한 관광지와 틀에 박힌 직업만 고르기', '연애 상대로 그리기'],
  }),
  task: `상대에게 어울리는 펜팔 후보 세 사람을 만든다. 모두 배우는 언어를 모국어로 쓰는 나라에 산다.
- 좋아하는 것과 이어지는 사람은 한 명이면 된다. 나머지는 뜻밖의 만남이게 한다.
- life: 바뀌지 않을 사실 6~8개. 가족, 사는 집, 하루의 모양, 요즘의 고민, 작은 버릇, 앞으로 이어질 이야깃거리를 한국어로 적는다.
- hello: 그 사람이 직접 쓴 첫인사 두세 문장. 배우는 언어로만, 상대의 수준에 맞게 쓴다.
- name과 place는 그 나라의 글자로, nameKo와 placeKo는 한국어로 적는다. nameKo는 부를 이름만 적는다.`,
  schema: object({ friends: list(object({ name: text('이름'), nameKo: text('한국어로 부를 이름'), age: { type: 'integer' }, place: text('사는 곳'), placeKo: text('사는 곳, 한국어'), job: text('하는 일, 한국어'), life: list({ type: 'string' }), hello: text('첫인사') })) }),
  read: body => {
    const language = textField(body, 'language', 40), level = levelOf(field(body, 'level'))
    return language && level ? { language, level, reason: optional(body, 'reason', 300), likes: optional(body, 'likes', 300) } : null
  },
  ask: input => `배우는 언어: ${input.language}\n수준: ${levels.find(level => level.id === input.level)!.hint}\n배우는 이유: ${input.reason || '(적지 않음)'}\n좋아하는 것: ${input.likes || '(적지 않음)'}`,
  check: json => { const found = some(field(json, 'friends'), readFriend).slice(0, 3); return found.length >= 2 ? found : null },
})

const postcard = defineJob<WritingInput, Postcard>({
  ...settings, effort: 'medium', maxTokens: 6000,
  voice: friendVoice,
  task: `오늘의 엽서 한 장을 쓴다. 1분 안에 읽을 길이로, 문단 2~4개에 모두 4~7문장이다. 다음 엽서가 궁금해지게 이야기를 조금 남긴다.\n${WORD_RULES}\n- scene: 엽서 앞면의 그림. 글의 장면에 가장 가까운 것을 고른다.`,
  schema: object({ ...writingSchema, scene: object({ place: { type: 'string', enum: [...places] }, weather: { type: 'string', enum: [...weathers] }, time: { type: 'string', enum: [...times] } }) }),
  read: readWriting,
  ask: context,
  check: json => {
    const writing = checkWriting(json), scene = field(json, 'scene')
    return writing && {
      ...writing,
      scene: { place: places.find(item => item === field(scene, 'place')) ?? 'street', weather: weathers.find(item => item === field(scene, 'weather')) ?? 'clear', time: times.find(item => item === field(scene, 'time')) ?? 'day' },
    }
  },
})

const letter = defineJob<WritingInput, Writing>({
  ...settings, effort: 'medium', maxTokens: 8000,
  voice: friendVoice,
  task: `상대의 마지막 답장을 받고 긴 편지로 답한다. 문단 4~6개, 모두 12~18문장이다. 답장에 적힌 일에 먼저 마음을 보이고, 엽서에 다 못 쓴 이야기를 잇는다. 답장의 틀린 말은 모르는 척하고 뜻만 받는다.\n${WORD_RULES}`,
  schema: object(writingSchema),
  read: body => { const input = readWriting(body); return input?.reply ? input : null },
  ask: context,
  check: checkWriting,
})

const help = defineJob<{ language: string; text: string }, HelpLine[]>({
  ...settings, effort: 'low', maxTokens: 6000,
  voice: () => voices['stilla-teacher'],
  task: '학생이 펜팔 친구의 글을 읽다가 막혔다. 글을 문장마다 끊어 원문(original), 자연스러운 한국어 해석(translation), 걸릴 만한 문형 하나를 짚는 짧은 한마디(note)를 적는다. 짚을 것이 없으면 note는 빈 글자로 둔다.',
  schema: object({ lines: list(object({ original: text('원문 한 문장 그대로'), translation: text('한국어 해석'), note: text('한마디') })) }),
  read: body => { const language = textField(body, 'language', 40), source = textField(body, 'text', 6000); return language && source ? { language, text: source } : null },
  ask: input => `배우는 언어: ${input.language}\n\n${input.text}`,
  check: json => {
    const lines = some<HelpLine>(field(json, 'lines'), item => { const original = textField(item, 'original', 1000), translation = textField(item, 'translation', 1000); return original && translation ? { original, translation, note: optional(item, 'note', 500) } : null })
    return lines.length ? lines : null
  },
})

const correct = defineJob<{ language: string; level: Level; postcard: string; reply: string }, Correction>({
  ...settings, effort: 'medium', maxTokens: 6000,
  voice: () => voices['stilla-teacher'],
  task: `학생이 펜팔 친구에게 쓴 답장을 첨삭한다.
- comment: 답장에서 실제로 잘 쓴 표현 하나를 짚어 한국어 한두 문장으로 말한다. 잘 쓴 곳이 없으면 칭찬을 지어내지 않고 전하려던 뜻을 짚는다.
- fixes: 뜻이 어긋나거나 문법이 틀린 곳을 중요한 순서로 5개까지만. 취향의 차이는 고치지 않는다. 틀린 곳이 없으면 비운다.
- wrong은 답장에 적힌 그대로의 짧은 부분, right는 그 자리에 바로 바꿔 넣을 말, why는 한국어 한 문장, meaning은 right의 한국어 뜻이다.
- 답장 전체를 다시 써 주지 않는다.`,
  schema: object({ comment: text('한마디'), fixes: list(object({ wrong: text('답장에 적힌 그대로'), right: text('바꿀 말'), why: text('이유'), meaning: text('바꾼 말의 뜻') })) }),
  read: body => {
    const language = textField(body, 'language', 40), level = levelOf(field(body, 'level')), card = textField(body, 'postcard', 6000), reply = textField(body, 'reply', 2000)
    return language && level && card && reply ? { language, level, postcard: card, reply } : null
  },
  ask: input => `배우는 언어: ${input.language}, 수준: ${levels.find(level => level.id === input.level)!.hint}\n\n받은 엽서:\n${input.postcard}\n\n학생의 답장:\n${input.reply}`,
  check: json => {
    const comment = textField(json, 'comment', 1000)
    return comment ? { comment, fixes: some<Fix>(field(json, 'fixes'), item => {
      const wrong = textField(item, 'wrong', 300), right = textField(item, 'right', 300), why = textField(item, 'why', 500)
      return wrong && right && why && wrong !== right ? { wrong, right, why, meaning: optional(item, 'meaning', 200) } : null
    }).slice(0, 5) } : null
  },
})

export const POSTCARD_JOB = 'stilla-postcard'
export const stillaJobs = { 'stilla-friends': friends, [POSTCARD_JOB]: postcard, 'stilla-letter': letter, 'stilla-help': help, 'stilla-correct': correct }
