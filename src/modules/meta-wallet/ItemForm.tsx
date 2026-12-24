import { useState, type FormEvent } from 'react'
import { randomId } from '../../shared/lib/uuid'
import type { Bill, Debt } from '../../../supabase/functions/_shared/money.ts'
import s from './terminal.module.css'

export type ItemKind = 'fixed' | 'club' | 'debts'
/** The account is chosen by the caller. */
export type Item = Omit<Bill, 'account'> | Omit<Debt, 'account'>
const digits = (text: string) => Number(text.replace(/[^\d.]/g, ''))

/** One fixed cost or one debt. Used while opening and in the settings. */
export function ItemForm({ kind, add }: { kind: ItemKind; add: (item: Item) => void }) {
  const [v, setV] = useState({ name: '', amount: '', rate: '', min: '', dom: '' })
  const [wrong, setWrong] = useState('')
  const set = (key: keyof typeof v) => (e: { target: { value: string } }) => { setWrong(''); setV({ ...v, [key]: e.target.value }) }
  function submit(e: FormEvent) {
    e.preventDefault()
    const name = v.name.trim(), amount = digits(v.amount), dom = digits(v.dom), rate = digits(v.rate || '0'), min = digits(v.min)
    if (!name) return setWrong('이름을 적으세요.')
    if (!Number.isSafeInteger(amount) || amount <= 0) return setWrong('금액을 숫자로 적으세요.')
    if (kind === 'debts' && !(rate >= 0 && rate <= 100)) return setWrong('금리는 0에서 100 사이로 적으세요.')
    if (kind === 'debts' && (!Number.isSafeInteger(min) || min <= 0)) return setWrong('한 달 납부액을 적으세요.')
    if (!Number.isInteger(dom) || dom < 1 || dom > 31) return setWrong('나가는 날은 1에서 31 사이로 적으세요.')
    add(kind !== 'debts' ? { id: randomId(), name, amount, dom } : { id: randomId(), name, balance: amount, rate, min, dom })
    setV({ name: '', amount: '', rate: '', min: '', dom: '' })
  }
  const field = (key: keyof typeof v, label: string, numeric = true) => <label className={s.ask}>{label}<input value={v[key]} onChange={set(key)} maxLength={20} autoComplete="off" inputMode={numeric ? key === 'rate' ? 'decimal' : 'numeric' : undefined} /></label>
  return <form className={s.item} onSubmit={submit}>
    {field('name', '이름', false)}
    {field('amount', kind === 'fixed' ? '금액 (원)' : kind === 'club' ? '회비 (원)' : '남은 금액 (원)')}
    {kind === 'debts' && <>{field('rate', '금리 (연 %)')}{field('min', '한 달 납부액 (원)')}</>}
    {field('dom', '나가는 날 (일)')}
    <button type="submit" className={s.plain}>더하기</button>
    {wrong && <p role="alert">{wrong}</p>}
  </form>
}
