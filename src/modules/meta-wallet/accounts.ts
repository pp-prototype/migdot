import { accountsOf, roleNames, sumOf, type Account, type Balances, type Bill, type Debt, type Program, type Role } from '../../../supabase/functions/_shared/money.ts'
import { randomId } from '../../shared/lib/uuid'
import { money } from './format'

/** The part of a program that says which account does what. */
export type Setup = Pick<Program, 'accounts' | 'salaryAccount' | 'bills' | 'debts'>
export const defaultNames: Record<Role, string> = roleNames

export function firstSetup(): Setup {
  const accounts = (['fixed', 'food', 'save'] as Role[]).map((role): Account => ({ id: randomId(), role, name: defaultNames[role] }))
  return { accounts, salaryAccount: accounts[0].id, bills: [], debts: [] }
}
/** Adds a bill or a debt to the first account with that job, and opens one when there is none. Dues leave the salary account. */
export function addItem<T extends Setup>(s: T, role: 'fixed' | 'dues' | 'debt', item: Omit<Bill, 'account'> | Omit<Debt, 'account'>): T {
  if (role === 'dues') return { ...s, bills: [...s.bills, { ...item as Bill, account: s.salaryAccount, dues: true }] }
  const found = accountsOf(s, role)[0]
  const account = found ?? { id: randomId(), role, name: defaultNames[role] }
  const next = found ? s : { ...s, accounts: [...s.accounts, account] }
  return role === 'debt' ? { ...next, debts: [...s.debts, { ...item as Debt, account: account.id }] } : { ...next, bills: [...s.bills, { ...item as Bill, account: account.id }] }
}
/** Opens the envelope's account when it has a budget, so the order puts the money where the guide counts it. */
export function openFor<T extends Setup>(s: T, role: 'date' | 'sink', budget: number): T {
  if (budget <= 0 || accountsOf(s, role).length) return s
  return { ...s, accounts: [...s.accounts, { id: randomId(), role, name: defaultNames[role] }] }
}
/** `needed`: roles with a budget, whose last account stays. */
export function canDrop(s: Setup, account: Account, needed: Role[] = []): boolean {
  if (account.role === 'food' || account.id === s.salaryAccount) return false
  const same = accountsOf(s, account.role).length
  if (same === 1 && needed.includes(account.role)) return false
  const used = s.bills.some(b => b.account === account.id) || s.debts.some(d => d.account === account.id && d.balance > 0)
  return same > 1 || (account.role !== 'save' && !used)
}
/** Its bills and debts move to another account with the same job. `keep`: past reports still name it. */
export function dropAccount<T extends Setup>(s: T, id: string, keep: boolean): T {
  const gone = s.accounts.find(a => a.id === id)!
  const other = accountsOf(s, gone.role).find(a => a.id !== id)?.id ?? id
  const move = <I extends { account: string }>(items: I[]) => items.map(i => (i.account === id ? { ...i, account: other } : i))
  return { ...s, accounts: keep ? s.accounts.map(a => (a.id === id ? { ...a, closed: true } : a)) : s.accounts.filter(a => a.id !== id), bills: move(s.bills), debts: move(s.debts) }
}
/** The salary arrives somewhere else now: the dues, which leave the salary account, go with it. */
export function moveSalary<T extends Setup>(s: T, id: string): T {
  return { ...s, salaryAccount: id, bills: s.bills.map(b => (b.dues && b.account === s.salaryAccount ? { ...b, account: id } : b)) }
}
/** What is still to be handed out, in words. */
export const splitLeft = (p: Program, own: Balances) => {
  const left = p.income - sumOf(own)
  return left ? `${money(Math.abs(left))}${left > 0 ? '이 남았습니다. 어느 통장에 넣습니까?' : '이 월급보다 많습니다.'}` : '월급과 딱 맞습니다.'
}
