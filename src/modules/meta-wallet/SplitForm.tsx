import { openAccounts, type Balances, type Program } from '../../../supabase/functions/_shared/money.ts'
import { won } from './format'
import s from './terminal.module.css'

const digits = (text: string) => Math.min(9_999_999_999, Number(text.replace(/\D/g, '')))
/** The user's own way of dividing the salary, account by account. */
export default function SplitForm({ p, own, guide, onChange }: { p: Program; own: Balances; guide: Balances; onChange: (own: Balances) => void }) {
  return <div className={s.item}>{openAccounts(p).map(a => <label key={a.id} className={s.ask}><span>{a.name} <small>권장 {won(guide[a.id] ?? 0)}</small></span>
    <input inputMode="numeric" maxLength={13} autoComplete="off" value={won(own[a.id] ?? 0)} onFocus={e => e.target.select()} onChange={e => onChange({ ...own, [a.id]: digits(e.target.value) })} /></label>)}</div>
}
