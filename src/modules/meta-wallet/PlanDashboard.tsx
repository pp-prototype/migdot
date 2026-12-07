import { useState, type FormEvent } from 'react'
import type { monthPlan } from './plan'
import { amountOkay, money } from './format'
import styles from './wallet.module.css'

type Props = {
  month: string
  plan: ReturnType<typeof monthPlan>
  spent: { amount: number; approximate: boolean }
  why: string
  saveWhy: (why: string, done: () => void) => void
  saveLiving: (amount: number | null, done: () => void) => void
  addIncome: () => void
  openGuide?: () => void
}

const monthName = (month: string) => `${Number(month.slice(5))}월`
const share = (value: number, total: number) => `${total > 0 ? Math.max(0, value / total * 100) : 0}%`

export default function PlanDashboard({ month, plan, spent, why, saveWhy, saveLiving, addIncome, openGuide }: Props) {
  const [editingWhy, setEditingWhy] = useState(false)
  const [whyDraft, setWhyDraft] = useState('')
  const [editingLiving, setEditingLiving] = useState(false)
  const [livingDraft, setLivingDraft] = useState('')
  const { income, repay, save, fixed, living, free, debt, savings } = plan
  const over = living !== null ? spent.amount - living : 0
  const segments = [
    { id: 'repay', label: '상환', value: repay },
    { id: 'save', label: '저축', value: save },
    { id: 'fixed', label: '고정·필수', value: fixed },
    { id: 'living', label: '생활비', value: living ?? 0 },
  ]
  const base = Math.max(income, repay + save + fixed + (living ?? 0))

  function submitWhy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveWhy(whyDraft.trim(), () => setEditingWhy(false))
  }
  function submitLiving(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (livingDraft !== '' && !amountOkay(livingDraft)) return
    saveLiving(livingDraft === '' ? null : Number(livingDraft), () => setEditingLiving(false))
  }

  return <section className={styles.dashboard} aria-labelledby="dashboard-title">
    <div className={styles.why}>
      <p className={styles.whyLabel}>내가 계획해서 쓰는 이유</p>
      {editingWhy ? <form className={styles.whyForm} onSubmit={submitWhy}>
        <label><span className={styles.srOnly}>계획해서 쓰는 이유</span><textarea rows={2} maxLength={140} autoFocus value={whyDraft} onChange={event => setWhyDraft(event.target.value)} placeholder="예: 카드값을 다 갚고 내년 여름엔 빚 없이 여행 가기" /></label>
        <div className={styles.entryOptions}><button className={styles.primary}>저장</button><button type="button" className={styles.secondary} onClick={() => setEditingWhy(false)}>취소</button></div>
      </form> : why
        ? <blockquote>{why}<button className={styles.heroLink} onClick={() => { setWhyDraft(why); setEditingWhy(true) }}>고치기</button></blockquote>
        : <button className={styles.whyEmpty} onClick={() => { setWhyDraft(''); setEditingWhy(true) }}>아끼는 이유를 한 줄로 적어 두세요. 사기 전에 확인할 때도 보여요</button>}
    </div>

    <div className={styles.dashboardBody}>
      <div className={styles.panelHeading}>
        <h2 id="dashboard-title">{monthName(month)}에 지킬 돈</h2>
        {income > 0 && <p className={styles.detail}>입금 {money(income)}</p>}
      </div>

      {income > 0 ? <>
        <div className={styles.split} role="img" aria-label={`${monthName(month)} 입금 ${money(income)} 중 ${segments.filter(item => item.value).map(item => `${item.label} ${money(item.value)}`).join(', ')}${free !== null ? `, 남는 돈 ${money(free)}` : ''}`}>
          {segments.map(item => item.value > 0 && <span key={item.id} className={styles[`seg_${item.id}`]} style={{ width: share(item.value, base) }} />)}
        </div>
        <ul className={styles.legend}>
          {segments.map(item => <li key={item.id}><i className={styles[`seg_${item.id}`]} aria-hidden="true" />{item.label}</li>)}
          {free !== null && free > 0 && <li><i className={styles.seg_free} aria-hidden="true" />남는 돈 {money(free)}</li>}
        </ul>
        {free !== null && free < 0 && <p className={styles.alert}>계획한 돈이 입금보다 {money(-free)} 많아요</p>}
      </> : <p className={styles.detail}>{monthName(month)} 입금 일정을 넣으면 월급이 어디로 나뉘는지 보여 줘요 {openGuide ? <button className={styles.ghost} onClick={openGuide}>오늘 탭 시작하기에서 채우기</button> : <button className={styles.ghost} onClick={addIncome}>입금 추가</button>}</p>}

      <div className={styles.keep}>
        <div>
          <h3><i className={styles.seg_repay} aria-hidden="true" />상환</h3>
          <strong>{money(repay)}</strong>
          <p>{debt.remaining > 0
            ? debt.months !== null ? `남은 부채 ${money(debt.remaining)} · 이 속도면 ${debt.months}개월 뒤 0원` : `남은 부채 ${money(debt.remaining)} · 이번 달 상환 일정 없음`
            : '부채·카드·대출을 넣으면 갚는 데 걸릴 기간을 보여 줘요'}</p>
        </div>
        <div>
          <h3><i className={styles.seg_save} aria-hidden="true" />저축</h3>
          <strong>{money(save)}</strong>
          <p>{savings.goal > 0
            ? savings.months !== null ? `목표 ${money(savings.goal)}까지 ${money(savings.goal - savings.balance)} · 이 속도면 ${savings.months}개월` : savings.balance >= savings.goal ? `목표 ${money(savings.goal)}에 닿았어요` : `목표까지 ${money(savings.goal - savings.balance)} · 이번 달 저축 일정 없음`
            : '저축 계좌에 목표를 넣으면 닿는 시기를 보여 줘요'}</p>
        </div>
        <div>
          <h3><i className={styles.seg_living} aria-hidden="true" />생활비</h3>
          {editingLiving ? <form className={styles.inlineForm} onSubmit={submitLiving}>
            <label><span className={styles.srOnly}>{monthName(month)} 생활비 한도 (원)</span><input type="number" inputMode="numeric" min="0" max="100000000" autoFocus value={livingDraft} onChange={event => setLivingDraft(event.target.value)} placeholder="비우면 한도 없음" /></label>
            <button className={styles.submit}>저장</button>
          </form> : <strong>{living === null ? '한도 없음' : money(living)}</strong>}
          <p>{living === null ? '한도를 정하면 상환·저축을 지키는 선이 생겨요'
            : over > 0 ? `${spent.approximate ? '약 ' : ''}${money(spent.amount)} 썼어요. 넘긴 ${money(over)}은 상환·저축이나 남는 돈에서 빠져요`
            : `${spent.approximate ? '약 ' : ''}${money(spent.amount)} 썼어요 · ${money(-over)} 남았어요`}</p>
          {!editingLiving && <button className={styles.ghost} onClick={() => { setLivingDraft(living === null ? '' : String(living)); setEditingLiving(true) }}>{living === null ? '한도 정하기' : '한도 바꾸기'}</button>}
        </div>
      </div>
    </div>
  </section>
}
