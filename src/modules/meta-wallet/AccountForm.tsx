import { useState } from 'react'
import { accountsOf, openAccounts, roleNames, type Role } from '../../../supabase/functions/_shared/money.ts'
import { randomId } from '../../shared/lib/uuid'
import { canDrop, dropAccount, moveSalary, type Setup } from './accounts'
import s from './terminal.module.css'

const roleChoices: Role[] = ['date', 'play', 'sink', 'save', 'fixed', 'debt']
/** Envelopes that get one account each. */
const single: Role[] = ['date', 'play', 'sink']

/**
 * Names, how many accounts there are, and which bill leaves which. `keep`: a dropped account stays in past reports.
 * `needed`: envelopes with a budget, whose account cannot be dropped.
 */
export default function AccountForm({ value, onChange, keep = false, needed = [] }: { value: Setup; onChange: (next: Setup) => void; keep?: boolean; needed?: Role[] }) {
  const [picked, setRole] = useState<Role>('save')
  const open = openAccounts(value)
  const items = [...value.bills.map(b => ({ ...b, list: 'bills' as const })), ...value.debts.map(d => ({ ...d, list: 'debts' as const }))]
    .map(item => ({ ...item, choices: accountsOf(value, value.accounts.find(a => a.id === item.account)!.role) })).filter(item => item.choices.length > 1)
  const count = (r: Role) => accountsOf(value, r).length
  // One account per envelope: what left it is what that envelope spent.
  const more = roleChoices.filter(r => !single.includes(r) || !count(r))
  const role = more.includes(picked) ? picked : 'save'
  return <div className={s.item}>
    {open.map((a, i) => <div key={a.id} className={s.name}>
      <label className={s.ask}>{roleNames[a.role]}{count(a.role) > 1 && ` ${open.slice(0, i + 1).filter(x => x.role === a.role).length}`}<input value={a.name} maxLength={8} autoComplete="off" onChange={e => onChange({ ...value, accounts: value.accounts.map(x => (x.id === a.id ? { ...x, name: e.target.value } : x)) })} /></label>
      {canDrop(value, a, needed) && <button type="button" className={s.plain} aria-label={`${a.name} 통장 빼기`} onClick={() => onChange(dropAccount(value, a.id, keep))}>빼기</button>}
    </div>)}
    <div className={`${s.name} ${s.wide}`}>
      <label className={s.ask}>더할 통장의 역할<select className={s.pick} value={role} onChange={e => setRole(e.target.value as Role)}>{more.map(r => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
      <button type="button" className={s.plain} onClick={() => { onChange({ ...value, accounts: [...value.accounts, { id: randomId(), role, name: `${roleNames[role]}${count(role) ? ` ${count(role) + 1}` : ''}` }] }); if (single.includes(role)) setRole('save') }}>통장 더하기</button>
      {role === 'play' && <p className={s.note}>놀 돈 통장을 두면 놀 돈만 그 통장으로 판정합니다. 다음 월급날부터 나눠 지시합니다.</p>}
    </div>
    {items.map(item => <label key={item.id} className={s.ask}>{item.name}, 나가는 통장<select className={s.pick} value={item.account} onChange={e => {
      const account = e.target.value
      onChange(item.list === 'bills' ? { ...value, bills: value.bills.map(b => (b.id === item.id ? { ...b, account } : b)) } : { ...value, debts: value.debts.map(d => (d.id === item.id ? { ...d, account } : d)) })
    }}>{item.choices.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>)}
    <label className={`${s.ask} ${s.wide}`}>월급이 들어오는 통장<select className={s.pick} value={value.salaryAccount} onChange={e => onChange(moveSalary(value, e.target.value))}>{open.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
  </div>
}
