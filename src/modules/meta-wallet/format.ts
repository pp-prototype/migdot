import type { Spend } from './journal'

export const won = new Intl.NumberFormat('ko-KR')
export const money = (amount: number) => `${won.format(amount)}원`
const seoulDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
export const currentSeoulDay = () => seoulDate.format(Date.now())
export function offsetDate(today: string, days: number) {
  const date = new Date(today)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export const dayDistance = (today: string, date: string) => (Date.parse(date) - Date.parse(today)) / 86_400_000
export const dateLabel = (date: string) => new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', timeZone: 'UTC',
}).format(new Date(date))
export const amountOkay = (value: string) => value !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100_000_000
export const spendText = (item: Spend) => item.amount === null ? '메모만' : `${item.approximate ? '약 ' : ''}${money(item.amount)}`
