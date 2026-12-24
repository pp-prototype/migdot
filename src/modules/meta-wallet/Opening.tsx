import { useState, type FormEvent } from 'react'
import type { Debt, Fixed, Program } from '../../../supabase/functions/_shared/money.ts'
import type { Save } from './Desk'
import { money, monthsLabel, weekdays, won } from './format'
import { Line, Paper, Rule } from './Papers'
import Terminal, { Feed, type Screen } from './Terminal'
import { ItemForm, type ItemKind } from './ItemForm'

type Draft = { payday: number; income: number; fixed: Fixed[]; debts: Debt[]; essential: number; save: number; saveMonths: number; debtMonths: number }
type Step = 'hello' | 'payday' | 'income' | 'fixed' | 'debts' | 'essential' | 'save' | 'saveMonths' | 'debtMonths' | 'reportDay'
const blank: Draft = { payday: 0, income: 0, fixed: [], debts: [], essential: 0, save: 0, saveMonths: 0, debtMonths: 0 }

/** One question at a time; every answer is printed. The first report follows right after. */
export default function Opening({ today, busy, create }: { today: string; busy: boolean; create: (p: Program) => ReturnType<Save> }) {
  const [step, setStep] = useState<Step>('hello')
  const [d, setD] = useState<Draft>(blank)
  const [wrong, setWrong] = useState('')
  const steps: Step[] = ['hello', 'payday', 'income', 'fixed', 'debts', 'essential', 'save', 'saveMonths', ...(d.debts.length ? ['debtMonths' as const] : []), 'reportDay']
  const go = (by: number) => { setWrong(''); setStep(steps[Math.max(0, steps.indexOf(step) + by)]) }
  const reached = (name: Step) => steps.indexOf(step) > steps.indexOf(name)

  const pad = (field: 'payday' | 'income' | 'essential' | 'save' | 'saveMonths' | 'debtMonths', say: string, sub: string, [min, max]: [number, number], unit: string): Screen => ({
    say, sub: wrong || sub,
    pad: { value: d[field], max: 9_999_999_999, onChange: n => { setWrong(''); setD({ ...d, [field]: n }) }, enter: '확인', onCancel: () => go(-1),
      onEnter: () => (d[field] < min || d[field] > max ? setWrong(`${won(min)}에서 ${won(max)}${unit} 사이로 찍으세요.`) : go(1)) },
  })
  const list = (kind: ItemKind, say: string, sub: string): Screen => {
    const items = kind === 'fixed' ? d.fixed : d.debts
    return { say, sub, body: <ItemForm kind={kind} add={item => setD(kind === 'fixed' ? { ...d, fixed: [...d.fixed, item as Fixed] } : { ...d, debts: [...d.debts, item as Debt] })} />,
      actions: [{ label: items.length ? '다 적었습니다' : '없습니다', onClick: () => go(1) }, { label: '이전', onClick: () => go(-1) }] }
  }
  function open(e: FormEvent | null, reportDay: number) {
    e?.preventDefault()
    void create({
      version: 1, openedAt: today, names: { pay: '월급', save: '저축', live: '생활비', debt: '상환·모임' }, payday: d.payday, income: d.income, reportDay,
      fixed: d.fixed, debts: d.debts, essential: d.essential, play: null, goal: { save: d.save, saveMonths: d.saveMonths, debtMonths: d.debtMonths || d.saveMonths },
      stage: 0, passes: [], choice: null, reports: [], transfers: [], withdrawals: [], raiseAsked: 0,
    })
  }
  const screens: Record<Step, () => Screen> = {
    hello: () => ({ say: '한 달에 얼마를 모을 수 있는지 압니까?', sub: '4주 동안 재고 판정합니다. 결제마다 적지 않습니다. 한 주에 한 번, 통장 네 개를 긁으면 됩니다.', actions: [{ label: '개통하기', onClick: () => go(1) }] }),
    payday: () => pad('payday', '월급은 매달 며칠에 들어옵니까?', '말일이면 31을 찍으세요.', [1, 31], '일'),
    income: () => pad('income', '한 달에 얼마가 들어옵니까?', '통장에 찍히는 금액입니다.', [10_000, 999_999_999], '원'),
    fixed: () => list('fixed', '매달 꼭 나가는 고정비는 무엇입니까?', '월세, 통신, 보험처럼 금액이 정해진 것만 적으세요.'),
    debts: () => list('debts', '갚을 빚이 있습니까?', '카드값은 다달이 다 내면 빚이 아닙니다.'),
    essential: () => pad('essential', '한 주에 꼭 써야 하는 생활비는 얼마입니까?', '밥과 교통비만. 노는 돈은 재 보고 교관이 정합니다.', [1000, 99_999_999], '원'),
    save: () => pad('save', '모으고 싶은 돈은 얼마입니까?', '크게 불러도 됩니다. 재고 나서 따집니다.', [0, 9_999_999_999], '원'),
    saveMonths: () => pad('saveMonths', '몇 개월 안에 모읍니까?', '3년이면 36을 찍으세요.', [1, 600], '개월'),
    debtMonths: () => pad('debtMonths', '빚은 몇 개월 안에 갚습니까?', '1년이면 12를 찍으세요.', [1, 600], '개월'),
    reportDay: () => ({ say: '무슨 요일에 보고합니까?', sub: '바로 첫 보고를 합니다. 뱅크 앱을 준비하세요.', actions: weekdays.map((day, i) => ({ label: day, onClick: () => open(null, i + 1) })) }),
  }
  const lines: [Step, string, string][] = [
    ['payday', '월급날', `매달 ${d.payday}일`], ['income', '월급', money(d.income)], ['fixed', '고정비', money(d.fixed.reduce((sum, f) => sum + f.amount, 0))],
    ['debts', '빚', money(d.debts.reduce((sum, x) => sum + x.balance, 0))], ['essential', '한 주 필수 생활비', money(d.essential)], ['save', '모을 돈', money(d.save)],
    ['saveMonths', '모을 기간', monthsLabel(d.saveMonths)], ['debtMonths', '갚을 기간', monthsLabel(d.debtMonths)],
  ]
  const items = step === 'fixed' ? d.fixed.map(f => ({ id: f.id, name: `${f.name}, ${f.dom}일`, amount: f.amount })) : step === 'debts' ? d.debts.map(x => ({ id: x.id, name: `${x.name}, 연 ${x.rate}%`, amount: x.balance })) : []
  const drop = (id: string) => setD({ ...d, fixed: d.fixed.filter(f => f.id !== id), debts: d.debts.filter(x => x.id !== id) })
  return <Terminal key="opening" busy={busy} padKey={step} screen={screens[step]()} paper={step !== 'hello' && <Paper label="개통 신청서">
    <Feed><h3>개통 신청서</h3><Rule /></Feed>
    {lines.filter(([name]) => reached(name) && steps.includes(name)).map(([name, label, value]) => <Feed key={name}><Line name={label} value={value} /></Feed>)}
    {items.map(item => <Feed key={item.id}><Line name={item.name} value={<>{won(item.amount)} <DropButton name={item.name} onClick={() => drop(item.id)} /></>} /></Feed>)}
  </Paper>} />
}
const DropButton = ({ name, onClick }: { name: string; onClick: () => void }) => <button type="button" aria-label={`${name} 빼기`} onClick={onClick}>빼기</button>
