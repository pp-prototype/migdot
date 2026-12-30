import { useState } from 'react'
import { clubTotal, debtTotal, fixedTotal, guideOf, monthlyOrder, sumOf, weeklyOf, type Balances, type Program, type Role } from '../../../supabase/functions/_shared/money.ts'
import AccountForm from './AccountForm'
import { addItem, firstSetup, splitLeft, type Setup } from './accounts'
import type { Save } from './Desk'
import { money, monthsLabel, weekdays, won } from './format'
import { ItemForm, type ItemKind } from './ItemForm'
import { DreamLines, GuidePaper, Line, Paper, Rule, SplitPaper } from './Papers'
import SplitForm from './SplitForm'
import Terminal, { Feed, type Screen } from './Terminal'

/** `livingMonth`: asked by the month, kept as the weekly `essential`. */
type Draft = Setup & { payday: number; income: number; livingMonth: number; save: number; saveMonths: number; debtMonths: number }
type Step = 'hello' | 'payday' | 'income' | 'fixed' | 'club' | 'debts' | 'essential' | 'guide' | 'accounts' | 'own' | 'save' | 'saveMonths' | 'debtMonths' | 'reportDay'

/** Five questions about money, then the trainer's split at once. The dream and the first report come after it. */
export default function Opening({ today, busy, create }: { today: string; busy: boolean; create: (p: Program) => ReturnType<Save> }) {
  const [step, setStep] = useState<Step>('hello')
  const [d, setD] = useState<Draft>(() => ({ ...firstSetup(), payday: 0, income: 0, livingMonth: 0, save: 0, saveMonths: 0, debtMonths: 0 }))
  /** null: the trainer's split as it is. */
  const [own, setOwn] = useState<Balances | null>(null)
  const [wrong, setWrong] = useState('')
  const steps: Step[] = ['hello', 'payday', 'income', 'fixed', 'club', 'debts', 'essential', 'guide', 'accounts', ...(own ? ['own' as const] : []), 'save', 'saveMonths', ...(d.debts.length ? ['debtMonths' as const] : []), 'reportDay']
  const go = (by: number) => { setWrong(''); setStep(steps[Math.max(0, steps.indexOf(step) + by)]) }
  const reached = (name: Step) => steps.indexOf(step) > steps.indexOf(name)

  const { save, saveMonths, debtMonths, livingMonth, ...money0 } = d
  const essential = weeklyOf(livingMonth)
  const guided: Program = {
    ...money0, essential, version: 2, openedAt: today, reportDay: 1, play: guideOf({ ...d, essential }).play, split: { mode: 'guide', amounts: {} }, goal: { save, saveMonths: saveMonths || 1, debtMonths: debtMonths || saveMonths || 1 },
    stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0,
  }
  const order = monthlyOrder(guided)
  // Amounts of an account that was dropped again do not count.
  const mine = own && Object.fromEntries(d.accounts.map(a => [a.id, own[a.id] ?? 0]))
  const p: Program = mine ? { ...guided, split: { mode: 'own', amounts: mine }, play: monthlyOrder(guided, { split: { mode: 'own', amounts: mine } }).play } : guided

  const pad = (field: 'payday' | 'income' | 'livingMonth' | 'save' | 'saveMonths' | 'debtMonths', say: string, sub: string, [min, max]: [number, number], unit: string): Screen => ({
    say, sub: wrong || sub,
    pad: { value: d[field], max: 9_999_999_999, onChange: n => { setWrong(''); setD({ ...d, [field]: n }) }, enter: '확인', onCancel: () => go(-1),
      onEnter: () => (d[field] < min || d[field] > max ? setWrong(`${won(min)}에서 ${won(max)}${unit} 사이로 찍으세요.`) : go(1)) },
  })
  const roleOf: Record<ItemKind, 'fixed' | 'club' | 'debt'> = { fixed: 'fixed', club: 'club', debts: 'debt' }
  const billsIn = (role: Role) => d.bills.filter(b => d.accounts.find(a => a.id === b.account)?.role === role)
  const list = (kind: ItemKind, say: string, sub: string): Screen => ({
    say, sub, body: <ItemForm key={kind} kind={kind} add={item => setD(addItem(d, roleOf[kind], item))} />,
    actions: [{ label: (kind === 'debts' ? d.debts : billsIn(kind)).length ? '다 적었습니다' : '없습니다', onClick: () => go(1) }, { label: '이전', onClick: () => go(-1) }],
  })
  const g = guideOf({ ...d, essential })
  const back = { label: '이전', onClick: () => go(-1) }
  const screens: Record<Step, () => Screen> = {
    hello: () => ({ say: '생활비와 저축을 얼마로 해야 할지 모릅니까?', sub: '다섯 가지만 답하면 바로 나눠 드립니다. 그 뒤 한 주에 한 번 보고하면 실제 생활에 맞춰 고칩니다.', actions: [{ label: '개통하기', onClick: () => go(1) }] }),
    payday: () => pad('payday', '월급은 매달 며칠에 들어옵니까?', '말일이면 31을 찍으세요.', [1, 31], '일'),
    income: () => pad('income', '한 달에 얼마가 들어옵니까?', '통장에 찍히는 금액입니다.', [10_000, 999_999_999], '원'),
    fixed: () => list('fixed', '매달 꼭 나가는 고정비는 무엇입니까?', '월세, 통신, 보험처럼 금액이 정해진 것만 적으세요.'),
    club: () => list('club', '매달 내는 모임 회비가 있습니까?', '빚과 따로 셉니다.'),
    debts: () => list('debts', '갚을 빚이 있습니까?', '카드값은 다달이 다 내면 빚이 아닙니다.'),
    essential: () => pad('livingMonth', '한 달에 꼭 써야 하는 생활비는 얼마입니까?', '밥과 교통비만. 놀 돈은 교관이 정합니다.', [1000, 99_999_999], '원'),
    guide: () => ({
      say: g.short ? `월급이 매달 ${money(g.short)} 모자랍니다.` : `한 달 생활비 ${money(g.live)}, ${g.debt ? '저축과 추가 상환' : '저축'} ${money(g.rest)}입니다.`,
      sub: '이미 월급을 나누는 방식이 있으면 그 금액을 그대로 씁니다.',
      actions: [{ label: '이대로', onClick: () => { setOwn(null); setStep('accounts') } }, { label: '내 배분 넣기', onClick: () => { setOwn(own ?? order.amounts); setStep('accounts') } }, back],
    }),
    accounts: () => ({ say: '쓰는 통장과 맞추세요.', sub: wrong || '여러 개면 더하세요. 이름은 뱅크 앱과 같게 적으면 편합니다.', body: <AccountForm value={d} onChange={next => { setWrong(''); setD({ ...d, ...next }) }} />,
      actions: [{ label: '확인', onClick: () => (d.accounts.some(a => !a.name.trim()) ? setWrong('통장 이름을 적으세요.') : go(1)) }, back] }),
    own: () => ({ say: '통장마다 넣는 금액을 적으세요.', sub: splitLeft(p, p.split.amounts), body: <SplitForm p={p} own={mine ?? {}} guide={order.amounts} onChange={setOwn} />,
      actions: [{ label: '이 배분으로', onClick: () => go(1), disabled: sumOf(mine ?? {}) !== d.income }, back] }),
    save: () => pad('save', '모으고 싶은 돈은 얼마입니까?', '크게 불러도 됩니다. 재고 나서 따집니다.', [0, 9_999_999_999], '원'),
    saveMonths: () => pad('saveMonths', '몇 개월 안에 모읍니까?', '3년이면 36을 찍으세요.', [1, 600], '개월'),
    debtMonths: () => pad('debtMonths', '빚은 몇 개월 안에 갚습니까?', '1년이면 12를 찍으세요.', [1, 600], '개월'),
    reportDay: () => ({ say: '무슨 요일에 보고합니까?', sub: '바로 첫 보고를 합니다. 뱅크 앱을 준비하세요.', actions: weekdays.map((day, i) => ({ label: day, onClick: () => void create({ ...p, reportDay: i + 1 }) })) }),
  }
  const lines: [Step, string, string][] = [
    ['payday', '월급날', `매달 ${d.payday}일`], ['income', '월급', money(d.income)], ['fixed', '고정비', money(fixedTotal(guided))], ['club', '모임 회비', money(clubTotal(guided))],
    ['debts', '빚', money(debtTotal(d))], ['essential', '한 달 필수 생활비', money(d.livingMonth)],
  ]
  const items = step === 'debts' ? d.debts.map(x => ({ id: x.id, name: `${x.name}, 연 ${x.rate}%`, amount: x.balance })) : step === 'fixed' || step === 'club' ? billsIn(step).map(b => ({ id: b.id, name: `${b.name}, ${b.dom}일`, amount: b.amount })) : []
  const drop = (id: string) => setD({ ...d, bills: d.bills.filter(b => b.id !== id), debts: d.debts.filter(x => x.id !== id) })
  const asking = !reached('essential')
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
