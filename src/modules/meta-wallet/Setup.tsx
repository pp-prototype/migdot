import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { roles, type Debt, type Fixed, type Program, type Role } from '../../../supabase/functions/_shared/money.ts'
import type { Save } from './Desk'
import { money, weekdays, won } from './format'
import { ItemForm } from './ItemForm'
import { Line, Paper, Rule } from './Papers'
import s from './terminal.module.css'

const what: Record<Role, string> = { pay: '고정비만 남기는 통장', save: '모으는 통장', live: '쓰는 통장', debt: '갚는 통장' }
const digits = (text: string) => Number(text.replace(/\D/g, ''))

export default function Setup({ p, busy, save }: { p: Program; busy: boolean; save: Save }) {
  const [said, setSaid] = useState('')
  const [names, setNames] = useState(p.names)
  const [basic, setBasic] = useState({ payday: String(p.payday), income: String(p.income), save: String(p.goal.save), saveMonths: String(p.goal.saveMonths), debtMonths: String(p.goal.debtMonths) })
  const put = async (change: (from: Program) => Program, message: string) => { setSaid(''); if (await save(change)) setSaid(message) }
  function saveBasic(e: FormEvent) {
    e.preventDefault()
    const [payday, income, saveTo, saveMonths, debtMonths] = [basic.payday, basic.income, basic.save, basic.saveMonths, basic.debtMonths].map(digits)
    if (payday < 1 || payday > 31) return setSaid('월급날은 1에서 31 사이로 적으세요.')
    if (income < 10_000) return setSaid('월급을 숫자로 적으세요.')
    if (saveMonths < 1 || debtMonths < 1 || saveMonths > 600 || debtMonths > 600) return setSaid('기간은 1에서 600개월 사이로 적으세요.')
    void put(from => ({ ...from, payday, income, goal: { save: saveTo, saveMonths, debtMonths } }), '고쳤습니다. 다음 월급날 지시부터 반영합니다.')
  }
  const field = (key: keyof typeof basic, label: string) => <label className={s.ask}>{label}<input inputMode="numeric" maxLength={12} value={basic[key]} onChange={e => setBasic({ ...basic, [key]: e.target.value })} /></label>
  const drop = (name: string, onClick: () => void) => <button type="button" className={s.plain} disabled={busy} aria-label={`${name} 빼기`} onClick={onClick}>빼기</button>
  return <div className={s.sheet}><Paper label="설정">
    <h2>설정</h2>
    <p role="status" className={s.said}>{said}</p>
    <Line name="한 주 놀 돈" value={p.play === null ? '재는 중' : money(p.play)} />
    <p className={s.note}>놀 돈은 월급날에만 바꿉니다.</p>
    <Rule />
    <h3>보고하는 요일</h3>
    <div className={s.days} role="group" aria-label="보고하는 요일">{weekdays.map((day, i) => <button key={day} type="button" disabled={busy} aria-pressed={p.reportDay === i + 1} onClick={() => void put(from => ({ ...from, reportDay: i + 1 }), `${day}요일에 보고합니다.`)}>{day}</button>)}</div>
    <p className={s.note}>보고일과 월급날에만 부릅니다. <Link to="/notifications">알림 시각 바꾸기</Link></p>
    <Rule />
    <form onSubmit={e => { e.preventDefault(); void put(from => ({ ...from, names: Object.fromEntries(roles.map(r => [r, names[r].trim() || from.names[r]])) as Program['names'] }), '이름을 고쳤습니다.') }}>
      <h3>통장 이름</h3>
      <div className={s.item}>{roles.map(role => <label key={role} className={s.ask}>{what[role]}<input value={names[role]} maxLength={8} onChange={e => setNames({ ...names, [role]: e.target.value })} /></label>)}
        <button className={s.plain} disabled={busy} aria-label="통장 이름 고치기">고치기</button></div>
    </form>
    <Rule />
    <form onSubmit={saveBasic}><h3>월급과 꿈</h3><div className={s.item}>{field('payday', '월급날 (일)')}{field('income', '월급 (원)')}{field('save', '모을 돈 (원)')}{field('saveMonths', '모을 기간 (개월)')}{p.debts.length > 0 && field('debtMonths', '갚을 기간 (개월)')}
      <button className={s.plain} disabled={busy} aria-label="월급과 꿈 고치기">고치기</button></div></form>
    <Rule />
    <h3>고정비</h3>
    {p.fixed.map(f => <div key={f.id} className={s.entry}><Line name={`${f.name}, ${f.dom}일`} value={won(f.amount)} />{drop(f.name, () => void put(from => ({ ...from, fixed: from.fixed.filter(x => x.id !== f.id) }), `${f.name}, 뺐습니다.`))}</div>)}
    <ItemForm kind="fixed" add={item => void put(from => ({ ...from, fixed: [...from.fixed, item as Fixed] }), `${item.name}, 더했습니다.`)} />
    <Rule />
    <h3>빚</h3>
    {p.debts.map(d => <DebtEntry key={`${d.id}${d.balance}`} d={d} busy={busy} save={balance => void put(from => ({ ...from, debts: from.debts.map(x => (x.id === d.id ? { ...x, balance } : x)) }), `${d.name}, 남은 금액을 고쳤습니다.`)} drop={drop(d.name, () => void put(from => ({ ...from, debts: from.debts.filter(x => x.id !== d.id) }), `${d.name}, 뺐습니다.`))} />)}
    <ItemForm kind="debts" add={item => void put(from => ({ ...from, debts: [...from.debts, item as Debt] }), `${item.name}, 더했습니다.`)} />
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
