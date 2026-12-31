import { useState } from 'react'
import { accountsOf, billsOf, debtTotal, duesTotal, fixedTotal, guideOf, monthlyOrder, playFormula, sumOf, type Balances, type Program, type Role } from '../../../supabase/functions/_shared/money.ts'
import AccountForm from './AccountForm'
import { addItem, firstSetup, openFor, splitLeft, type Setup } from './accounts'
import type { Save } from './Desk'
import { money, monthsLabel, weekdays, won } from './format'
import { ItemForm, type ItemKind } from './ItemForm'
import { DreamLines, GuidePaper, Line, Paper, Rule, SplitPaper } from './Papers'
import SplitForm from './SplitForm'
import Terminal, { Feed, type Screen } from './Terminal'

/** The three envelope budgets are asked by the month. */
type Draft = Setup & { payday: number; income: number; food: number; date: number; sink: number; save: number; saveMonths: number; debtMonths: number }
/** The account a budget opened, taken back when the budget goes back to 0. */
type Opened = Partial<Record<'date' | 'sink', string>>
type Step = 'hello' | 'payday' | 'income' | 'fixed' | 'club' | 'debts' | 'food' | 'date' | 'sink' | 'guide' | 'accounts' | 'own' | 'save' | 'saveMonths' | 'debtMonths' | 'reportDay'

/** Eight questions about money, then the trainer's split at once. The dream and the first report come after it. */
export default function Opening({ today, busy, create }: { today: string; busy: boolean; create: (p: Program) => ReturnType<Save> }) {
  const [step, setStep] = useState<Step>('hello')
  const [d, setD] = useState<Draft>(() => ({ ...firstSetup(), payday: 0, income: 0, food: 0, date: 0, sink: 0, save: 0, saveMonths: 0, debtMonths: 0 }))
  /** null: the trainer's split as it is. */
  const [own, setOwn] = useState<Balances | null>(null)
  const [wrong, setWrong] = useState('')
  const [opened, setOpened] = useState<Opened>({})
  const steps: Step[] = ['hello', 'payday', 'income', 'fixed', 'club', 'debts', 'food', 'date', 'sink', 'guide', 'accounts', ...(own ? ['own' as const] : []), 'save', 'saveMonths', ...(d.debts.length ? ['debtMonths' as const] : []), 'reportDay']
  const go = (by: number) => { setWrong(''); setStep(steps[Math.max(0, steps.indexOf(step) + by)]) }
  const reached = (name: Step) => steps.indexOf(step) > steps.indexOf(name)

  const { save, saveMonths, debtMonths, food, date, sink, ...money0 } = d
  const budgets = { food, date, sink }
  const guided: Program = {
    ...money0, budgets, cards: [], version: 3, openedAt: today, reportDay: 1, play: guideOf({ ...d, budgets }).play, split: { mode: 'guide', amounts: {} }, goal: { save, saveMonths: saveMonths || 1, debtMonths: debtMonths || saveMonths || 1 },
    stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0,
    // Opening asked the budgets: an envelope whose account is open by now is answered. One added later with a 0 budget is asked on the desk.
    // Play money gets its account here if wanted, so the play-account line is not shown.
    asked: { ...Object.fromEntries((['date', 'sink'] as const).filter(e => accountsOf(d, e).length).map(e => [e, true])), play: true },
  }
  const order = monthlyOrder(guided)
  // Amounts of an account that was dropped again do not count.
  const mine = own && Object.fromEntries(d.accounts.map(a => [a.id, own[a.id] ?? 0]))
  const p: Program = mine ? { ...guided, split: { mode: 'own', amounts: mine }, play: monthlyOrder(guided, { split: { mode: 'own', amounts: mine } }).play } : guided

  const pad = (field: 'payday' | 'income' | 'food' | 'date' | 'sink' | 'save' | 'saveMonths' | 'debtMonths', say: string, sub: string, [min, max]: [number, number], unit: string): Screen => ({
    say, sub: wrong || sub,
    pad: { value: d[field], max: 9_999_999_999, onChange: n => { setWrong(''); setD({ ...d, [field]: n }) }, enter: '확인', onCancel: () => go(-1),
      onEnter: () => {
        if (d[field] < min || d[field] > max) return setWrong(`${won(min)}에서 ${won(max)}${unit} 사이로 찍으세요.`)
        if (field === 'date' || field === 'sink') { const [next, by] = budgetAccount(d, opened, field); setD(next); setOpened(by) }
        go(1)
      } },
  })
  const roleOf: Record<ItemKind, 'fixed' | 'dues' | 'debt'> = { fixed: 'fixed', club: 'dues', debts: 'debt' }
  const billsIn = (kind: 'fixed' | 'club') => billsOf(d, kind === 'club' ? 'dues' : 'fixed')
  const list = (kind: ItemKind, say: string, sub: string): Screen => ({
    say, sub, body: <ItemForm key={kind} kind={kind} add={item => setD(addItem(d, roleOf[kind], item))} />,
    actions: [{ label: (kind === 'debts' ? d.debts : billsIn(kind)).length ? '다 적었습니다' : '없습니다', onClick: () => go(1) }, { label: '이전', onClick: () => go(-1) }],
  })
  const g = guideOf({ ...d, budgets })
  const needed: Role[] = (['date', 'sink'] as const).filter(role => budgets[role] > 0)
  const back = { label: '이전', onClick: () => go(-1) }
  const screens: Record<Step, () => Screen> = {
    hello: () => ({ say: '생활비와 저축을 얼마로 해야 할지 모릅니까?', sub: '여덟 가지만 답하면 바로 나눠 드립니다. 그 뒤 한 주에 한 번 보고하면 실제 생활에 맞춰 고칩니다.', actions: [{ label: '개통하기', onClick: () => go(1) }] }),
    payday: () => pad('payday', '월급은 매달 며칠에 들어옵니까?', '말일이면 31을 찍으세요.', [1, 31], '일'),
    income: () => pad('income', '한 달에 얼마가 들어옵니까?', '통장에 찍히는 금액입니다.', [10_000, 999_999_999], '원'),
    fixed: () => list('fixed', '매달 꼭 나가는 고정비는 무엇입니까?', '월세, 통신, 보험처럼 금액이 정해진 것만 적으세요.'),
    club: () => list('club', '매달 내는 모임 회비가 있습니까?', '빚과 따로 셉니다.'),
    debts: () => list('debts', '갚을 빚이 있습니까?', '카드값은 다달이 다 내면 빚이 아닙니다.'),
    food: () => pad('food', '한 달 식비는 얼마입니까?', '밥, 장보기, 교통비. 식비 통장에서 씁니다.', [1000, 99_999_999], '원'),
    date: () => pad('date', '한 달 데이트비는 얼마입니까?', '없으면 0. 넣으면 데이트비 통장을 엽니다.', [0, 99_999_999], '원'),
    sink: () => pad('sink', '한 달 모아쓰기는 얼마입니까?', '옷, 선물처럼 몇 달에 한 번 크게 쓰는 돈입니다. 없으면 0. 넣으면 모아쓰기 통장을 엽니다.', [0, 99_999_999], '원'),
    guide: () => ({
      say: g.short ? `월급이 매달 ${money(g.short)} 모자랍니다.` : `놀 돈 한 주 ${money(g.play)}, ${g.debt ? '저축과 추가 상환' : '저축'} 한 달 ${money(playFormula(guided).save)}입니다.`,
      sub: '이미 월급을 나누는 방식이 있으면 그 금액을 그대로 씁니다.',
      actions: [{ label: '이대로', onClick: () => { setOwn(null); setStep('accounts') } }, { label: '내 배분 넣기', onClick: () => { setOwn(own ?? order.amounts); setStep('accounts') } }, back],
    }),
    accounts: () => ({ say: '쓰는 통장과 맞추세요.', sub: wrong || '여러 개면 더하세요. 이름은 뱅크 앱과 같게 적으면 편합니다.', body: <AccountForm value={d} needed={needed} onChange={next => { setWrong(''); setD({ ...d, ...next }) }} />,
      actions: [{ label: '확인', onClick: () => (d.accounts.some(a => !a.name.trim()) ? setWrong('통장 이름을 적으세요.') : go(1)) }, back] }),
    own: () => ({ say: '통장마다 넣는 금액을 적으세요.', sub: splitLeft(p, p.split.amounts), body: <SplitForm p={p} own={mine ?? {}} guide={order.amounts} onChange={setOwn} />,
      actions: [{ label: '이 배분으로', onClick: () => go(1), disabled: sumOf(mine ?? {}) !== d.income }, back] }),
    save: () => pad('save', '모으고 싶은 돈은 얼마입니까?', '크게 불러도 됩니다. 재고 나서 따집니다.', [0, 9_999_999_999], '원'),
    saveMonths: () => pad('saveMonths', '몇 개월 안에 모읍니까?', '3년이면 36을 찍으세요.', [1, 600], '개월'),
    debtMonths: () => pad('debtMonths', '빚은 몇 개월 안에 갚습니까?', '1년이면 12를 찍으세요.', [1, 600], '개월'),
    reportDay: () => ({ say: '무슨 요일에 보고합니까?', sub: '바로 첫 보고를 합니다. 뱅크 앱을 준비하세요.', actions: weekdays.map((day, i) => ({ label: day, onClick: () => void create({ ...p, reportDay: i + 1 }) })) }),
  }
  const lines: [Step, string, string][] = [
    ['payday', '월급날', `매달 ${d.payday}일`], ['income', '월급', money(d.income)], ['fixed', '고정비', money(fixedTotal(guided))], ['club', '모임 회비', money(duesTotal(guided))],
    ['debts', '빚', money(debtTotal(d))], ['food', '식비 한 달', money(d.food)], ['date', '데이트비 한 달', money(d.date)], ['sink', '모아쓰기 한 달', money(d.sink)],
  ]
  const items = step === 'debts' ? d.debts.map(x => ({ id: x.id, name: `${x.name}, 연 ${x.rate}%`, amount: x.balance })) : step === 'fixed' || step === 'club' ? billsIn(step).map(b => ({ id: b.id, name: `${b.name}, ${b.dom}일`, amount: b.amount })) : []
  const drop = (id: string) => setD({ ...d, bills: d.bills.filter(b => b.id !== id), debts: d.debts.filter(x => x.id !== id) })
  const asking = !reached('sink')
  const paper = step === 'hello' ? null : asking ? <Paper label="개통 신청서">
    <Feed><h3>개통 신청서</h3><Rule /></Feed>
    {lines.filter(([name]) => reached(name)).map(([name, label, value]) => <Feed key={name}><Line name={label} value={value} /></Feed>)}
    {items.map(item => <Feed key={item.id}><Line name={item.name} value={<>{won(item.amount)} <button type="button" aria-label={`${item.name} 빼기`} onClick={() => drop(item.id)}>빼기</button></>} /></Feed>)}
  </Paper> : <Paper key="split" ply="yellow" label="배분표">
    <Feed key={own && reached('accounts') ? 'own' : 'guide'}>{mine && reached('accounts') ? <SplitPaper p={p} own={mine} guide={order.amounts} /> : <GuidePaper p={guided} o={order} />}</Feed>
    {step === 'reportDay' && <Feed key="dream">
      <Line name="모을 돈" value={money(d.save)} /><Line name="모을 기간" value={monthsLabel(d.saveMonths)} />
      <DreamLines p={p} amounts={mine ?? order.amounts} /></Feed>}
  </Paper>
  return <Terminal key="opening" busy={busy} padKey={step} screen={screens[step]()} paper={paper} />
}

/** A budget above 0 opens its envelope's account; back at 0, the account it opened goes again unless the salary arrives there. */
function budgetAccount(d: Draft, opened: Opened, role: 'date' | 'sink'): [Draft, Opened] {
  const was = opened[role]
  if (d[role] > 0) {
    const next = openFor(d, role, d[role])
    return next === d ? [d, opened] : [next, { ...opened, [role]: next.accounts.at(-1)!.id }]
  }
  if (!was || was === d.salaryAccount || !d.accounts.some(a => a.id === was)) return [d, opened]
  return [{ ...d, accounts: d.accounts.filter(a => a.id !== was) }, { ...opened, [role]: undefined }]
}
