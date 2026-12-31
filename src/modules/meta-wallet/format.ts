import { money, type playBasis } from '../../../supabase/functions/_shared/money.ts'

export { money }
const playRules = { guide: '놀 돈 (절반, 월급 10%까지)', verdict: '놀 돈 (측정 판정)', payday: '놀 돈 (월급날에 정함)' }
/** The play money line's name, by where the amount came from. */
export const playRule = (basis: ReturnType<typeof playBasis>) => (basis ? playRules[basis] : '놀 돈')
const seoulDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
export const seoulToday = () => seoulDate.format(Date.now())
const number = new Intl.NumberFormat('ko-KR')
export const won = (n: number) => number.format(n)
export const signed = (n: number) => (n ? `${n > 0 ? '+' : '−'}${number.format(Math.abs(n))}` : '0')
export const dateLabel = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`
export const monthsLabel = (n: number) => [n >= 12 && `${Math.floor(n / 12)}년`, n % 12 > 0 && `${n % 12}개월`].filter(Boolean).join(' ')
export const weekdays = ['월', '화', '수', '목', '금', '토', '일']
const passed: Record<number, string> = {
  0: '4주를 다 쟀습니다.', 1: '한 달 동안 고정비가 새지 않았습니다.', 2: '놀 돈을 4주 연속 지켰습니다.',
  3: '금리 높은 빚을 모두 갚았습니다.', 4: '한 달 치 쓰는 돈과 고정비가 저축 통장에 있습니다.',
}
export const passReason = (stage: number) => passed[stage]
/** Korean particles after a word: 을/를 and 이/가, by whether its last syllable closes on a consonant. */
const closed = (word: string) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0 }
export const object = (word: string) => `${word}${closed(word) ? '을' : '를'}`
export const subject = (word: string) => `${word}${closed(word) ? '이' : '가'}`
