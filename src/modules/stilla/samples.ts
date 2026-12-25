import { seoulDay, type Correction, type Friend, type HelpLine, type Mail, type Penpal, type Postcard, type StoredWord, type Writing } from '../../../supabase/functions/_shared/penpal.ts'
import type { Workspace } from './workspace'

const blank: Workspace = { words: [], examples: [], connections: [], reviews: [], session: null }

/** The local preview: written by hand, never by a model. */
export const sampleStages = [{ id: 'new', label: '처음' }, { id: 'waiting', label: '엽서가 온 날' }, { id: 'replied', label: '답장한 뒤' }] as const
export type SampleStage = typeof sampleStages[number]['id']

const friends: Friend[] = [
  { name: '湊', nameKo: '미나토', age: 27, place: '広島県尾道市', placeKo: '오노미치', job: '자전거 가게에서 일하는 수리공', life: ['비탈 위 낡은 집에서 할머니와 산다.', '비가 오면 가게를 일찍 닫고 찻집에 간다.', '배를 고쳐 섬을 도는 것이 꿈이다.'], hello: 'はじめまして。尾道の自転車屋で働いています。坂の多い町です。あなたの町には、海がありますか。' },
  { name: '佐和子', nameKo: '사와코', age: 58, place: '岩手県遠野市', placeKo: '도노', job: '작은 마을 도서관 사서', life: ['겨울마다 옛이야기를 듣고 받아 적는다.', '개 두 마리와 산다.'], hello: 'こんにちは。山の中の図書館にいます。冬は雪で、だれも来ない日があります。そんな日に手紙を書きます。' },
  { name: '凛', nameKo: '린', age: 23, place: '北海道釧路市', placeKo: '구시로', job: '새벽 생선 시장에서 일하며 밴드를 하는 사람', life: ['새벽 세 시에 일어난다.', '밴드의 다음 공연 곡을 아직 못 정했다.'], hello: 'どうも、凛です！朝三時に起きて魚を運んでいます。夜は歌います。好きな音楽は何ですか。' },
]

const words: Omit<StoredWord, 'language'>[] = [
  { id: 'w1', text: '覚える', pronunciation: 'おぼえる', meaning: '기억하다, 외우다', source: { lesson: 3, page: 22 } },
  { id: 'w2', text: '葉書', pronunciation: 'はがき', meaning: '엽서', source: { lesson: 4, page: 31 } },
  { id: 'w3', text: '静か', pronunciation: 'しずか', meaning: '조용함', source: { lesson: 5, page: 40 } },
  { id: 'w4', text: '景色', pronunciation: 'けしき', meaning: '경치', source: { lesson: 6, page: 48 } },
  { id: 'w5', text: '直す', pronunciation: 'なおす', meaning: '고치다', source: { place: '애니메이션' } },
]

const today: Postcard = {
  text: ['こんにちは。尾道は朝から雨です。', '駅の前の喫茶店で、この葉書を書いています。となりのおじいさんが、窓の外を見ながら「雨の日は景色が近い」と言いました。', '意味はよく分かりませんでしたが、なぜか一日中覚えていました。', 'あなたの町の雨は、どんな音がしますか。'],
  mine: [{ word: '葉書', as: '葉書' }, { word: '景色', as: '景色' }, { word: '覚える', as: '覚えて' }],
  gloss: [
    { as: '喫茶店', base: '喫茶店', reading: 'きっさてん', meaning: '찻집', fresh: true }, { as: 'となり', base: 'となり', reading: '', meaning: '옆', fresh: false },
    { as: '窓の外', base: '窓の外', reading: 'まどのそと', meaning: '창밖', fresh: false }, { as: '見ながら', base: '見る', reading: 'みる', meaning: '보다. 見ながら는 보면서', fresh: false },
    { as: '意味', base: '意味', reading: 'いみ', meaning: '뜻', fresh: false }, { as: '一日中', base: '一日中', reading: 'いちにちじゅう', meaning: '하루 종일', fresh: true },
    { as: '音', base: '音', reading: 'おと', meaning: '소리', fresh: false },
  ],
  memory: '비 오는 날 찻집에서 옆자리 할아버지의 "비 오는 날은 경치가 가깝다"는 말을 들었다.',
  scene: { place: 'harbor', weather: 'rain', time: 'morning' },
}
const before: Postcard[] = [
  { text: ['はじめての葉書です。店の前から海が見えます。', '今日は古い自転車を直しました。三十年前の赤い自転車です。', 'あなたは、古い物が好きですか。'], mine: [{ word: '葉書', as: '葉書' }, { word: '直す', as: '直しました' }], gloss: [{ as: '自転車', base: '自転車', reading: 'じてんしゃ', meaning: '자전거', fresh: false }], memory: '삼십 년 된 빨간 자전거를 고쳤다.', scene: { place: 'street', weather: 'clear', time: 'day' } },
  { text: ['夜の駅は静かです。', '最後の電車を見てから、坂を上って帰りました。', '祖母がまだ起きていて、お茶をくれました。'], mine: [{ word: '静か', as: '静か' }], gloss: [{ as: '最後', base: '最後', reading: 'さいご', meaning: '마지막', fresh: false }, { as: '祖母', base: '祖母', reading: 'そぼ', meaning: '할머니', fresh: true }], memory: '막차를 보고 돌아오니 할머니가 차를 내주었다.', scene: { place: 'station', weather: 'cloudy', time: 'night' } },
]
const letter: Writing = {
  text: ['手紙をありがとう。静かな雨の音、いいですね。読みながら、その町を歩いているような気持ちになりました。', 'きのう、あのおじいさんにまた会いました。昔は船を直す人だったそうです。「景色が近い」の意味を聞いたら、笑って、港の古い船を見せてくれました。', '小さい船です。もう十年も動いていません。でも、わたしはその船を直したいと思いました。', '次の葉書で、船の名前を教えます。'],
  mine: [{ word: '静か', as: '静かな' }, { word: '直す', as: '直す' }, { word: '景色', as: '景色' }, { word: '葉書', as: '葉書' }],
  gloss: [{ as: '気持ち', base: '気持ち', reading: 'きもち', meaning: '기분, 마음', fresh: false }, { as: '港', base: '港', reading: 'みなと', meaning: '항구', fresh: false }, { as: '動いて', base: '動く', reading: 'うごく', meaning: '움직이다', fresh: false }],
  memory: '할아버지가 예전에 배를 고치던 사람임을 알았고, 십 년 멈춘 작은 배를 고치고 싶어졌다.',
}
const help: HelpLine[] = [
  { original: 'こんにちは。尾道は朝から雨です。', translation: '안녕하세요. 오노미치는 아침부터 비가 와요.', note: '' },
  { original: '駅の前の喫茶店で、この葉書を書いています。', translation: '역 앞 찻집에서 이 엽서를 쓰고 있어요.', note: '～ています는 지금 하고 있는 일을 말해요.' },
  { original: 'となりのおじいさんが、窓の外を見ながら「雨の日は景色が近い」と言いました。', translation: '옆자리 할아버지가 창밖을 보면서 "비 오는 날은 경치가 가깝다"고 말했어요.', note: '～ながら는 두 가지를 함께 할 때 써요.' },
  { original: '意味はよく分かりませんでしたが、なぜか一日中覚えていました。', translation: '뜻은 잘 몰랐지만 왠지 하루 종일 기억하고 있었어요.', note: '' },
  { original: 'あなたの町の雨は、どんな音がしますか。', translation: '당신 동네의 비는 어떤 소리가 나나요?', note: '소리, 냄새, 맛에는 がします를 써요.' },
]
const correction: Correction = {
  comment: '「音がします」를 엽서에서 가져와 바로 썼네요. 비 소리를 전하려는 마음이 잘 보여요.',
  fixes: [{ wrong: '静か音', right: '静かな音', why: '静か가 뒤의 말을 꾸밀 때는 な가 붙어요.', meaning: '조용한 소리' }],
}

export function sampleWorkspace(stage: SampleStage, now: number): Workspace {
  if (stage === 'new') return blank
  const ago = (days: number) => seoulDay(now - days * 86_400_000)
  const mail: Mail[] = before.map((card, index) => ({ ...card, id: `m${index}`, day: ago(3 - index), readAt: now }))
  if (stage === 'replied') mail.push({ ...today, id: 'm2', day: ago(0), readAt: now, help, reply: { text: 'わたしの町の雨は、とても静か音がします。コーヒーを飲みながら聞きます。', at: now, correction, letter } })
  const penpal: Penpal = { profile: { language: '일본어', level: 'a2', reason: '자막 없이 보고 싶어서', likes: '기차 여행' }, friend: friends[0], mail, plan: { exam: 'JLPT N2', date: seoulDay(now + 190 * 86_400_000), lessons: 24 } }
  return { ...blank, words: words.map((word, index) => ({ ...word, language: '일본어', addedAt: ago(40 - index * 8) })), penpal }
}

const answers: Record<string, unknown> = {
  'stilla-friends': friends, 'stilla-postcard': today, 'stilla-letter': letter, 'stilla-help': help,
  'stilla-correct': { comment: '체험에서는 답장을 읽지 않아요. 실제로 쓰면 고칠 곳을 여기에 짚어 줘요.', fixes: [] },
}
export const sampleAnswer = async <Answer>(job: string) => answers[job] as Answer
