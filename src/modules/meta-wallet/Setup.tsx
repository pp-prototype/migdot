import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { accountOf, billsOf, freshAsks, openAccounts, roleNames, type Card, type Debt, type Program, type Role } from '../../../supabase/functions/_shared/money.ts'
import AccountForm from './AccountForm'
import { addItem, type Setup as Accounts } from './accounts'
import { randomId } from '../../shared/lib/uuid'
import type { Save } from './Desk'
import { money, weekdays, won } from './format'
import { ItemForm } from './ItemForm'
import { Line, Paper, Rule } from './Papers'
import s from './terminal.module.css'

const digits = (text: string) => Number(text.replace(/\D/g, ''))

export default function Setup({ p, busy, save }: { p: Program; busy: boolean; save: Save }) {
  const [said, setSaid] = useState('')
  const [draft, setDraft] = useState<Accounts>({ accounts: p.accounts, salaryAccount: p.salaryAccount, bills: p.bills, debts: p.debts })
  const [basic, setBasic] = useState({ payday: String(p.payday), income: String(p.income), save: String(p.goal.save), saveMonths: String(p.goal.saveMonths), debtMonths: String(p.goal.debtMonths) })
  const put = async (change: (from: Program) => Program, message: string) => {
    setSaid('')
    const next = await save(change)
    if (!next) return
    setDraft({ accounts: next.accounts, salaryAccount: next.salaryAccount, bills: next.bills, debts: next.debts })
    setSaid(message)
  }
  function saveAccounts(e: FormEvent) {
    e.preventDefault()
    if (draft.accounts.some(a => !a.name.trim())) return setSaid('통장 이름을 적으세요.')
    // A card paid from a dropped account is paid from the salary account until it is changed.
    const open = new Set(openAccounts(draft).map(a => a.id))
    // A date or sink account added with a 0 budget is asked about once on the desk.
    void put(from => freshAsks(from, { ...from, ...draft, cards: from.cards.map(c => (open.has(c.account) ? c : { ...c, account: draft.salaryAccount })) }), '통장을 고쳤습니다.')
  }
  function saveBasic(e: FormEvent) {
    e.preventDefault()
    const [payday, income, saveTo, saveMonths, debtMonths] = [basic.payday, basic.income, basic.save, basic.saveMonths, basic.debtMonths].map(digits)
    if (payday < 1 || payday > 31) return setSaid('월급날은 1에서 31 사이로 적으세요.')
    if (income < 10_000) return setSaid('월급을 숫자로 적으세요.')
    if (saveMonths < 1 || debtMonths < 1 || saveMonths > 600 || debtMonths > 600) return setSaid('기간은 1에서 600개월 사이로 적으세요.')
    void put(from => ({ ...from, payday, income, goal: { save: saveTo, saveMonths, debtMonths } }), '고쳤습니다. 다음 월급날 지시부터 반영합니다.')
  }
  const field = (key: keyof typeof basic, label: string) => <label className={s.ask}>{label}<input inputMode="numeric" maxLength={12} value={basic[key]} onChange={e => setBasic({ ...basic, [key]: e.target.value })} /></label>
  const needed: Role[] = (['date', 'sink'] as const).filter(role => p.budgets[role] > 0)
  const drop = (name: string, onClick: () => void) => <button type="button" className={s.plain} disabled={busy} aria-label={`${name} 빼기`} onClick={onClick}>빼기</button>
  return <div className={s.sheet}><Paper label="설정">
    <h2>설정</h2>
    <p role="status" className={s.said}>{said}</p>
    <Line name="한 주 놀 돈" value={money(p.play)} />
    <p className={s.note}>놀 돈과 배분은 월급날에만 바꿉니다.</p>
    <Rule />
    <h3>예산</h3>
    {(['food', 'date', 'sink'] as const).map(role => <Line key={role} name={`${roleNames[role]} 한 달`} value={won(p.budgets[role])} />)}
    <p className={s.note}>예산은 월급날에만 바꿀 수 있습니다. 월급날 단말기에서 식비·데이트비·모아쓰기 예산을 고칩니다. 통장은 있는데 0원인 데이트비·모아쓰기 예산은 단말기를 열 때 한 번 묻습니다.</p>
    <Rule />
    <h3>보고하는 요일</h3>
    <div className={s.days} role="group" aria-label="보고하는 요일">{weekdays.map((day, i) => <button key={day} type="button" disabled={busy} aria-pressed={p.reportDay === i + 1} onClick={() => void put(from => ({ ...from, reportDay: i + 1 }), `${day}요일에 보고합니다.`)}>{day}</button>)}</div>
    <p className={s.note}>보고일과 월급날에만 부릅니다. <Link to="/notifications">알림 시각 바꾸기</Link></p>
    <Rule />
    <form onSubmit={saveAccounts}><h3>통장</h3>
      <AccountForm keep value={draft} needed={needed} onChange={setDraft} />
      <button className={`${s.plain} ${s.save}`} disabled={busy} aria-label="통장 고치기">고치기</button></form>
    <Rule />
    <form onSubmit={saveBasic}><h3>월급과 꿈</h3><div className={s.item}>{field('payday', '월급날 (일)')}{field('income', '월급 (원)')}{field('save', '모을 돈 (원)')}{field('saveMonths', '모을 기간 (개월)')}{p.debts.length > 0 && field('debtMonths', '갚을 기간 (개월)')}
      <button className={s.plain} disabled={busy} aria-label="월급과 꿈 고치기">고치기</button></div></form>
    <Rule />
    {(['fixed', 'club'] as const).map(role => <div key={role}>
      <h3>{role === 'fixed' ? '고정비' : '모임 회비'}</h3>
      {billsOf(p, role === 'club' ? 'dues' : 'fixed').map(b => <div key={b.id} className={s.entry}><Line name={`${b.name}, ${b.dom}일`} value={won(b.amount)} />{drop(b.name, () => void put(from => ({ ...from, bills: from.bills.filter(x => x.id !== b.id) }), `${b.name}, 뺐습니다.`))}</div>)}
      <ItemForm kind={role} add={item => void put(from => addItem(from, role === 'club' ? 'dues' : 'fixed', item), `${item.name}, 더했습니다.`)} />
      <Rule />
    </div>)}
    <h3>카드</h3>
    {p.cards.map(c => <div key={c.id} className={s.entry}><Line name={`${c.name}, ${c.dom}일`} value={`${accountOf(p, c.account).name} 통장`} />{drop(c.name, () => void put(from => ({ ...from, cards: from.cards.filter(x => x.id !== c.id) }), `${c.name}, 뺐습니다.`))}</div>)}
    <CardForm p={p} busy={busy} add={card => void put(from => ({ ...from, cards: [...from.cards, card] }), `${card.name}, 더했습니다.`)} />
    <Rule />
    <h3>빚</h3>
    {p.debts.map(d => <DebtEntry key={`${d.id}${d.balance}`} d={d} busy={busy} save={balance => void put(from => ({ ...from, debts: from.debts.map(x => (x.id === d.id ? { ...x, balance } : x)) }), `${d.name}, 남은 금액을 고쳤습니다.`)} drop={drop(d.name, () => void put(from => ({ ...from, debts: from.debts.filter(x => x.id !== d.id) }), `${d.name}, 뺐습니다.`))} />)}
    <ItemForm kind="debts" add={item => void put(from => addItem(from, 'debt', item), `${item.name}, 더했습니다.`)} />
  </Paper></div>
}

/** Payments lower the balance by estimate; the bank's number replaces it here. */
function DebtEntry({ d, busy, save, drop }: { d: Debt; busy: boolean; save: (balance: number) => void; drop: ReactNode }) {
  const [value, setValue] = useState(String(d.balance))
  return <form className={s.debt} onSubmit={e => { e.preventDefault(); save(digits(value)) }}>
    <Line name={d.name} value={`연 ${d.rate}%, 매달 ${won(d.min)}`} />
    <label className={s.ask}>남은 금액 (원)<input inputMode="numeric" maxLength={12} value={value} onChange={e => setValue(e.target.value)} /></label>
    <span><button className={s.plain} disabled={busy} aria-label={`${d.name} 남은 금액 고치기`}>고치기</button>{drop}</span>
  </form>
}

/** A credit card: its bill leaves one of the accounts on its payment day. */
function CardForm({ p, busy, add }: { p: Program; busy: boolean; add: (card: Card) => void }) {
  const open = openAccounts(p)
  const [v, setV] = useState({ name: '', account: open[0].id, dom: '' })
  const [wrong, setWrong] = useState('')
  const account = open.some(a => a.id === v.account) ? v.account : open[0].id
  function submit(e: FormEvent) {
    e.preventDefault()
    const name = v.name.trim(), dom = digits(v.dom)
    if (!name) return setWrong('카드 이름을 적으세요.')
    if (dom < 1 || dom > 31) return setWrong('결제일은 1에서 31 사이로 적으세요.')
    setWrong('')
    add({ id: randomId(), name, account, dom })
    setV({ name: '', account, dom: '' })
  }
  return <form className={s.item} onSubmit={submit}>
    <label className={s.ask}>카드 이름<input value={v.name} maxLength={12} autoComplete="off" onChange={e => setV({ ...v, name: e.target.value })} /></label>
    <label className={s.ask}>결제일 (일)<input value={v.dom} inputMode="numeric" maxLength={2} autoComplete="off" onChange={e => setV({ ...v, dom: e.target.value })} /></label>
    <label className={`${s.ask} ${s.wide}`}>카드값이 나가는 통장<select className={s.pick} value={account} onChange={e => setV({ ...v, account: e.target.value })}>{open.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <button type="submit" className={s.plain} disabled={busy}>카드 더하기</button>
    {wrong && <p role="alert">{wrong}</p>}
  </form>
}
