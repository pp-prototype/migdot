import { useCallback, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { randomId } from '../../shared/lib/uuid'
import {
  accountOf, addReport, budgetAsks, budgetOffers, cardBillsDue, envelopeId, envelopePace, envelopes, choose, confirmTransfer, daysBetween, dueDay, expected, explain, guideOf, lastReport, markAsked, measureState, missedWeeks, monthlyOrder, mustType, needsReason,
  nextPayday, openAccounts, pendingPayday, plannedBalances, playAccountAsk, playBasis, playFormula, playLeft, playNow, raiseOffer, risenBy, roleNames, setBudgets, sumOf, transferOrder, undoReport, verdictOf, weekLines, withdraw,
  type Balances, type ChoiceKind, type Envelope, type Move, type Pass, type Program, type ReportInput, type Role, type Split,
} from '../../../supabase/functions/_shared/money.ts'
import { Crt, Typed } from './Crt'
import { dateLabel, money, object, passReason, playRule, weekdays, won } from './format'
import { BalanceRow, DonePaper, OrderPaper, Paper, PassPaper, SplitPaper, StatementHead, VerdictPaper, WithdrawalPaper } from './Papers'
import { splitLeft } from './accounts'
import SplitForm from './SplitForm'
import Terminal, { Feed, type Screen } from './Terminal'
import s from './terminal.module.css'

export type Save = (make: (p: Program) => Program) => Promise<Program | null>
/**
 * A report, asked in this order: the balances of `queue`, the card bills that left since the last report (and, for a bill that left a locked account,
 * which envelope's money covered it), where money that rose in an envelope came from (with those bills taken off) and, on the report that closes the week,
 * what each envelope paid by card. `sent`: on its way, or failed.
 */
type Reporting = {
  kind: 'report'; queue: string[]; step: number; typed: Balances; draft: number | null; asked?: boolean; sent: boolean; before: Balances
  /** Worked out once the balances and card bills are in. */
  rise: { account: string; amount: number }[] | null
  moves: Move[]
  /** In cardBillsDue order; a 0 answers the question and is dropped on saving. */
  bills: { card: string; amount: number }[]
  /** A bill that left a locked account, waiting for which envelope's money paid it. */
  cover?: { card: string; account: string; amount: number }
  /** Envelope money that went to a locked account to pay a card bill: a move, so the envelope does not count it twice. */
  covers: Move[]
  /** Envelopes to ask for card money; empty between report days. */
  ask: Envelope[]
  card: Partial<Record<Envelope, number>>
}
type Mode =
  | { kind: 'rest' }
  | Reporting
  | { kind: 'withdraw'; account: string | null; amount: number; typed: boolean }
  | { kind: 'payday'; income: number; play: number; split: Split; field: 'income' | 'play' | 'split' | Budget | null; own: Balances; budgets: Partial<Program['budgets']>; later?: boolean; wrong?: boolean }
  | { kind: 'passed'; pass: Pass }
  | { kind: 'slip'; id: string }

type Budget = keyof Program['budgets']
const rest: Mode = { kind: 'rest' }
/** A new record's id and time, taken when it is saved. */
const stamp = () => ({ id: randomId(), at: Date.now() })
const isSpending = (role: Role) => (envelopes as Role[]).includes(role)

/** Accounts as buttons on the display. */
function AccountList({ p, ids, amount, onPick }: { p: Program; ids: string[]; amount: (id: string) => number; onPick: (id: string) => void }) {
  return <div className={s.list}>{ids.map(id => <button key={id} type="button" data-role={accountOf(p, id).role} onClick={() => onPick(id)}><i /><span>{accountOf(p, id).name}</span><b>{won(amount(id))}</b></button>)}</div>
}

export default function Desk({ p, today, busy, save, begin = false }: { p: Program; today: string; busy: boolean; save: Save; begin?: boolean }) {
  /** What stands on the display before anything is typed. Living is never filled in: an old number swiped by habit would pass a week nobody looked at. */
  const prefill = (from: Program, id: string, before: Balances) => before[id] ?? (isSpending(accountOf(from, id).role) ? null : expected(from, id, today) ?? 0)
  const startReport = (from: Program, before: Balances = {}): Mode => {
    const queue = mustType(from, today)
    // Card money is asked once a week, on the report that closes it; the first report and reports between are not asked.
    const closing = from.reports.length > 0 && today >= dueDay(from)
    const ask = closing ? envelopes.filter(e => envelopeId(from, e)) : []
    return { kind: 'report', queue, step: 0, typed: {}, draft: prefill(from, queue[0], before), sent: false, before, rise: null, moves: [], bills: [], covers: [], ask, card: {} }
  }
  const [mode, setMode] = useState<Mode>(() => (begin ? startReport(p) : rest))
  const navigate = useNavigate()
  const [reason, setReason] = useState('')
  // What was on the paper when the page opened does not print again.
  const [seen] = useState(() => `${p.reports.length}-${p.transfers.length}`)
  // A new report is typed out once; coming back to it after a pass or a reason shows it at once.
  const [typedFor, setTypedFor] = useState<string | null>(null)
  const onTyped = useCallback((id: string) => setTypedFor(id), [])
  /** The monthly amount typed for a budget asked once. */
  const [budget, setBudget] = useState(0)
  const planned = plannedBalances(p, today)
  const last = lastReport(p)
  /** The latest record is a report: the CRT stands where the paper comes out. */
  const onCrt = !!last && !((p.transfers.at(-1)?.at ?? 0) > last.at)

  async function finish(next: Program | null, passes: number) {
    if (!next) return
    const pass = next.passes.slice(passes).find(item => !item.skipped)
    setMode(pass ? { kind: 'passed', pass } : rest)
  }

  /* ---- a report: the envelope cards, then only what applies ---- */
  if (mode.kind === 'report') {
    const { queue, step, typed, draft, sent, before } = mode
    const id = queue[step]
    const dues = cardBillsDue(p, today)
    async function submit(m: Reporting) {
      setMode({ ...m, sent: true })
      const bills = m.bills.filter(b => b.amount > 0)
      const card = Object.fromEntries(Object.entries(m.card).filter(([, n]) => n))
      const moves = [...m.covers, ...m.moves]
      const entry: ReportInput = {
        ...stamp(), day: today, typed: m.typed,
        ...(Object.keys(card).length ? { card } : {}), ...(moves.length ? { moves } : {}), ...(bills.length ? { cardBills: bills } : {}),
      }
      await finish(await save(from => addReport(from, entry)), p.passes.length)
    }
    /** Past the balances: the next question that applies, or the report is saved. */
    function go(m: Reporting) {
      if (m.bills.length < dues.length) return setMode({ ...m, asked: false, draft: dues[m.bills.length].guess })
      // A bill that left an envelope is taken off first, so money moved in to pay it shows as a rise.
      const rise = m.rise ?? risenBy(p, m.typed, today, m.bills.filter(b => b.amount > 0))
      const next = { ...m, rise, asked: false }
      if (next.moves.length < rise.length) setMode({ ...next, draft: rise[next.moves.length].amount })
      else if (next.ask.some(e => !(e in next.card))) setMode({ ...next, draft: 0 })
      else void submit(next)
    }
    /** True when the card went through; the terminal plays its sound only then. */
    const swipe = (): boolean => {
      if (busy) return false
      if (draft === null) { setMode({ ...mode, asked: true }); return false }
      const all = { ...typed, [id]: draft }
      const next = queue[step + 1]
      if (next) setMode({ ...mode, step: step + 1, typed: all, draft: prefill(p, next, before) })
      else go({ ...mode, step: step + 1, typed: all })
      return true
    }
    const cancel = () => (p.reports.length ? setMode(rest) : setMode(startReport(p)))
    const cover = !id ? mode.cover : undefined
    const due = !id && !cover ? dues[mode.bills.length] : undefined
    const rise = !id && !cover && !due && mode.rise ? mode.rise[mode.moves.length] : undefined
    const envelope = !id && !cover && !rise && !due ? mode.ask.find(e => !(e in mode.card)) : undefined
    /** A bill written down; one that left a locked account asks next which envelope's money paid it. */
    const billed = (amount: number) => {
      const bills = [...mode.bills, { card: due!.card.id, amount }]
      if (amount > 0 && !isSpending(accountOf(p, due!.card.account).role)) setMode({ ...mode, bills, cover: { card: due!.card.id, account: due!.card.account, amount } })
      else go({ ...mode, bills })
    }
    const covered = (from: string | null) => go({ ...mode, cover: undefined, covers: from ? [...mode.covers, { from, to: cover!.account, amount: cover!.amount }] : mode.covers })
    const amountOf = (a: string) => typed[a] ?? expected(p, a, today) ?? 0
    // What rose was moved at least; more was moved when some of it was spent since.
    const moved = (from: string | null) => go({ ...mode, moves: [...mode.moves, { from, to: rise!.account, amount: Math.max(draft ?? 0, rise!.amount) }] })
    const paid = (n: number) => go({ ...mode, card: { ...mode.card, [envelope!]: n } })
    const screen: Screen = sent
      ? { say: busy ? '명세서를 뽑습니다.' : '저장하지 못했습니다. 찍은 잔액은 그대로입니다.', actions: busy ? [] : [{ label: '다시 저장', onClick: () => void submit(mode) }, { label: '취소', onClick: cancel }] }
      : id ? {
          say: `${accountOf(p, id).name} 잔액을 찍고 긁으세요.`,
          sub: mode.asked ? '봉투 통장은 잔액을 찍어야 긁힙니다.' : planned[id] !== null ? `계획 ${won(planned[id])}` : '뱅크 앱에 보이는 금액 그대로 찍으세요.',
          card: { role: accountOf(p, id).role, name: accountOf(p, id).name, note: queue.length > 1 ? `${step + 1}/${queue.length}` : '', onSwipe: swipe },
          pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n, asked: false }), onEnter: swipe, enter: '긁기', onCancel: cancel },
        }
      : cover ? {
          say: `${p.cards.find(c => c.id === cover.card)?.name ?? '카드'}값 ${won(cover.amount)}은 어느 봉투의 돈으로 냈습니까?`,
          sub: `${accountOf(p, cover.account).name} 통장에서 나갔습니다. 봉투 돈을 옮겨 메웠으면 그 봉투를, 아니면 따로 냄을 누르세요.`,
          body: <>
            <AccountList p={p} ids={openAccounts(p).filter(a => isSpending(a.role)).map(a => a.id)} amount={amountOf} onPick={a => covered(a)} />
            <button type="button" className={s.plain} onClick={() => covered(null)}>따로 냄</button>
          </>,
        }
      : rise ? {
          say: `${accountOf(p, rise.account).name} 통장이 ${won(rise.amount)} 늘었습니다. 어느 통장에서 옮겼습니까?`,
          sub: mode.asked ? '옮겨 온 통장을 누르세요. 옮긴 돈이 아니면 옮긴 돈 아님입니다.' : '옮긴 금액이 더 크면 숫자판으로 고치세요.',
          body: <>
            <AccountList p={p} ids={openAccounts(p).map(a => a.id).filter(a => a !== rise.account)} amount={amountOf} onPick={a => moved(a)} />
            <button type="button" className={s.plain} onClick={() => moved(null)}>옮긴 돈 아님</button>
          </>,
          pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n, asked: false }), onEnter: () => setMode({ ...mode, asked: true }), enter: '확인', onCancel: cancel },
        }
      : due ? {
          say: `${due.card.name}값이 얼마 나갔습니까?`,
          sub: `${accountOf(p, due.card.account).name} 통장에서 나간 금액을 찍으세요.${due.guess ? ' 보고한 카드 금액을 미리 채웠습니다.' : ''}`,
          pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n }), onEnter: () => billed(draft ?? 0), enter: '확인', onCancel: cancel },
        }
      : {
          say: `이번 주 카드로 쓴 ${object(roleNames[envelope!])} 찍으세요.`, sub: '카드로 쓴 만큼 그 봉투의 쓴 돈으로 셉니다. 카드값은 결제일 뒤 보고에서 묻습니다.',
          pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n }), onEnter: () => paid(draft ?? 0), enter: '확인', onCancel: cancel },
          body: <div className={s.choices}>
            <button type="button" className={s.plain} onClick={() => paid(0)}>없습니다</button>
            {mode.ask.length > 1 && envelope === mode.ask[0] && <button type="button" className={s.plain} onClick={() => void submit({ ...mode, card: {} })}>카드 안 썼습니다</button>}
          </div>,
        }
    return <Terminal screen={screen} busy={busy} padKey={`${step}-${mode.moves.length}-${mode.bills.length}-${mode.covers.length}-${Object.keys(mode.card).length}`} paper={<Paper label="주간 명세서">
      <Feed><StatementHead p={p} day={today} /></Feed>
      {Object.keys(typed).map(a => <Feed key={a}><BalanceRow p={p} id={a} amount={typed[a]} against={planned[a]} /></Feed>)}
    </Paper>} />
  }

  /* ---- the one big moment ---- */
  if (mode.kind === 'passed') return <Terminal busy={busy} screen={{ say: passReason(mode.pass.stage), sub: `${p.stage}단계로 갑니다.`, actions: [{ label: '확인', onClick: () => setMode(rest) }] }}
    paper={<Paper ply="yellow" label="단계 판정서"><Feed key={mode.pass.at} stamp><PassPaper p={p} pass={mode.pass} /></Feed></Paper>} />

  /* ---- taking money out of a locked account ---- */
  if (mode.kind === 'withdraw') {
    const { account, amount } = mode
    const held = account ? expected(p, account, today) ?? 0 : 0
    const name = account ? accountOf(p, account).name : ''
    const cancel = () => { setReason(''); setMode(rest) }
    async function send(e: FormEvent) {
      e.preventDefault()
      if (!account || !reason.trim()) return
      const id = randomId()
      const next = await save(from => withdraw(from, { id, at: Date.now(), day: today, account, amount, reason: reason.trim() }))
      if (next) { setReason(''); setMode({ kind: 'slip', id }) }
    }
    const card = account ? { role: accountOf(p, account).role, name, note: '잠김' } : undefined
    const screen: Screen = !account
      ? { say: '어느 통장에서 뺍니까?', sub: '봉투 통장은 신고하지 않습니다.', body: <AccountList p={p} ids={openAccounts(p).filter(a => !isSpending(a.role)).map(a => a.id)} amount={a => expected(p, a, today) ?? 0} onPick={a => setMode({ ...mode, account: a })} />, actions: [{ label: '취소', onClick: cancel, quiet: true }] }
      : !mode.typed ? { say: `${name} 통장에서 뺄 금액을 찍으세요.`, sub: `계획 잔액 ${won(held)}`, card, pad: { value: amount, max: held, onChange: n => setMode({ ...mode, amount: n }), onEnter: () => { if (amount > 0) setMode({ ...mode, typed: true }) }, enter: '확인', onCancel: cancel } }
        : { say: `${money(amount)}을 왜 뺍니까?`, card, body: <form id="reason-form" onSubmit={e => void send(e)}><label className={s.ask}>사유<input value={reason} maxLength={60} autoComplete="off" onChange={e => setReason(e.target.value)} /></label></form>,
            sub: `${dateLabel(nextPayday(p, today))} 월급에서 다시 채웁니다.`,
            actions: [{ label: '신고하기', onClick: () => document.querySelector<HTMLFormElement>('#reason-form')?.requestSubmit(), disabled: !reason.trim() }, { label: '취소', onClick: cancel }] }
    return <Terminal screen={screen} busy={busy} padKey="withdraw" wide={onCrt} paper={<Latest p={p} today={today} fresh={false} onTyped={onTyped} />} />
  }
  if (mode.kind === 'slip') {
    const slip = p.withdrawals.find(w => w.id === mode.id)
    if (slip) return <Terminal busy={busy} screen={{ say: '신고를 접수했습니다.', sub: '이제 이체하세요.', actions: [{ label: '확인', onClick: () => setMode(rest) }] }}
      paper={<Paper ply="pink" label="인출 신고서"><Feed><WithdrawalPaper p={p} w={slip} /></Feed></Paper>} />
  }

  const report = () => setMode(startReport(p))
  const latest = <Latest p={p} today={today} fresh={`${p.reports.length}-${p.transfers.length}` !== seen && typedFor !== last?.id} onTyped={onTyped} />

  /* ---- a difference asks for its reason first ---- */
  if (last && needsReason(last)) {
    const send = async (e: FormEvent) => {
      e.preventDefault()
      if (!reason.trim()) return
      // The report was already shown: the reason added to it prints at once, even if it was still being typed.
      setTypedFor(last.id)
      if (await save(from => explain(from, last.id, reason.trim()))) setReason('')
    }
    const gone = last.missing[0]
    return <Terminal busy={busy} paper={latest} wide={onCrt} screen={{
      say: last.over ? `놀 돈을 ${money(last.over)} 넘겼습니다.` : `${accountOf(p, gone.account).name} 통장이 ${money(gone.amount)} 줄었습니다.`,
      body: <form id="reason-form" onSubmit={e => void send(e)}><label className={s.ask}>어디에 썼는지 한 줄로 보고하세요.<input value={reason} maxLength={60} autoComplete="off" onChange={e => setReason(e.target.value)} /></label></form>,
      actions: [{ label: '이유 보고', onClick: () => document.querySelector<HTMLFormElement>('#reason-form')?.requestSubmit(), disabled: !reason.trim() }],
    }} />
  }

  /* ---- asked once: a budget never set, a play account never added ---- */
  const unset = budgetAsks(p)[0]
  if (unset) {
    const answer = (n: number) => void save(from => markAsked(n > 0 ? setBudgets(from, { [unset]: n }) : from, unset)).then(next => { if (next) setBudget(0) })
    return <Terminal busy={busy} paper={latest} wide={onCrt} padKey={`budget-${unset}`} screen={{
      say: `한 달 ${object(`${roleNames[unset]} 예산`)} 찍으세요.`,
      sub: `${accountOf(p, envelopeId(p, unset)!).name} 통장의 예산이 아직 없습니다. 처음 한 번만 묻고, 바꾸는 것은 월급날에 합니다. 0이면 묻지 않습니다.`,
      body: <button type="button" className={s.plain} onClick={() => answer(0)}>정하지 않기</button>,
      pad: { value: budget, onChange: setBudget, onEnter: () => answer(budget), enter: '확인', onCancel: () => answer(0) },
    }} />
  }
  if (playAccountAsk(p)) {
    const done = (then?: () => void) => void save(from => markAsked(from, 'play')).then(next => { if (next) then?.() })
    return <Terminal busy={busy} paper={latest} wide={onCrt} screen={{
      say: '놀 돈 통장이 없습니다.',
      sub: '지금은 놀 돈을 식비 통장과 함께 판정합니다. 설정에서 놀 돈 통장을 더하면 놀 돈만 그 통장으로 판정합니다. 한 번만 알립니다.',
      actions: [{ label: '설정에서 더하기', onClick: () => done(() => navigate('/meta-wallet/setup')) }, { label: '지금은 넘기기', onClick: () => done() }],
    }} />
  }

  /* ---- payday: the transfers ---- */
  const payday = pendingPayday(p, today)
  if (payday && !(mode.kind === 'payday' && mode.later)) {
    const edit = mode.kind === 'payday' ? mode : { kind: 'payday' as const, income: p.income, play: p.play, split: p.split, field: null, own: p.split.amounts, budgets: {} }
    // A budget changed here drives this payday's order and is saved with it.
    const priced = setBudgets(p, edit.budgets)
    const o = transferOrder(priced, payday, edit)
    const offers = budgetOffers(p, today)
    const raise = raiseOffer(p)
    const asking = raise !== null && edit.split.mode === 'guide' && edit.play === p.play
    const send = async () => {
      await finish(await save(from => {
        const next = setBudgets(from, edit.budgets)
        return { ...confirmTransfer(next, transferOrder(next, payday, edit), randomId(), Date.now(), today), ...(raise !== null && { raiseAsked: from.transfers.length + 1 }) }
      }), p.passes.length)
    }
    const back = () => setMode({ ...edit, field: null })
    const own = edit.split.mode === 'own'
    if (edit.field === 'split') {
      const guide = monthlyOrder(priced, { split: { mode: 'guide', amounts: {} }, play: own ? guideOf(priced).play : p.play }).amounts
      return <Terminal busy={busy} paper={<Paper ply="yellow" label="내 배분"><Feed><SplitPaper p={p} own={edit.own} guide={guide} /></Feed></Paper>} screen={{
        say: '통장마다 넣는 금액을 적으세요.', sub: splitLeft(p, edit.own), body: <SplitForm p={p} own={edit.own} guide={guide} onChange={next => setMode({ ...edit, own: next })} />,
        actions: [{ label: '이 배분으로', onClick: () => setMode({ ...edit, field: null, split: { mode: 'own', amounts: edit.own } }), disabled: sumOf(edit.own) !== p.income }, { label: '취소', onClick: back }],
      }} />
    }
    const field = edit.field
    const offer = offers.find(x => x.envelope === field)
    const budgetSay = offers.map(x => `${roleNames[x.envelope]} 예산 ${won(priced.budgets[x.envelope])}, 석 달 평균 ${won(x.average)}입니다.`).join(' ')
    // Every envelope with its own account can be budgeted here; the month's close only says which ones it would change.
    const budgetFields = (['food', 'date', 'sink'] as const).filter(e => envelopeId(p, e))
    const typedBudget = field === 'food' || field === 'date' || field === 'sink' ? edit.budgets[field] ?? priced.budgets[field] : 0
    const screen: Screen = field === 'food' || field === 'date' || field === 'sink'
      ? { say: `한 달 ${object(`${roleNames[field]} 예산`)} 찍으세요.`,
          sub: edit.wrong ? '식비 예산은 1,000원부터 찍으세요.' : offer ? `석 달 평균 ${won(offer.average)}. 이번 월급날부터 씁니다.` : '이번 월급날부터 씁니다.',
          pad: { value: typedBudget, onChange: n => setMode({ ...edit, budgets: { ...edit.budgets, [field]: n }, wrong: false }),
            onEnter: () => (field === 'food' && typedBudget < 1000 ? setMode({ ...edit, wrong: true }) : back()), enter: '확인',
            onCancel: () => setMode({ ...edit, budgets: Object.fromEntries(Object.entries(edit.budgets).filter(([key]) => key !== field)), field: null, wrong: false }) } }
      : field ? { say: field === 'income' ? '들어온 월급을 찍으세요.' : '한 주 놀 돈을 찍으세요.', sub: field === 'play' ? '다음 월급날까지 바꿀 수 없습니다.' : undefined,
          pad: { value: edit[field], onChange: n => setMode({ ...edit, [field]: n }), onEnter: back, enter: '확인', onCancel: () => setMode({ ...edit, [field]: p[field], field: null }) } }
      : { say: asking ? `석 달을 지켰습니다. 놀 돈을 한 주 ${money(raise)}으로 줄이면 저축이 10% 오릅니다.` : offers.length ? `${budgetSay} 고치세요.` : '월급날입니다. 아래대로 이체하세요.',
          sub: offers.length && !asking ? '고친 예산으로 아래 지시서가 바뀝니다. 이체를 마친 뒤 누르세요.' : '이체를 마친 뒤 누르세요.',
          actions: [{ label: '이체했습니다', onClick: () => void send(), primary: true },
            ...(asking ? [{ label: '10% 올리기', onClick: () => setMode({ ...edit, play: raise }) }] : []),
            ...budgetFields.map(e => ({ label: `${roleNames[e]} 예산`, onClick: () => setMode({ ...edit, field: e }) })),
            { label: '월급 금액', onClick: () => setMode({ ...edit, field: 'income' }) },
            ...(own ? [{ label: '내 배분 고치기', onClick: () => setMode({ ...edit, field: 'split', own: edit.split.amounts }) }, { label: '교관 권장으로', onClick: () => setMode({ ...edit, split: { mode: 'guide', amounts: edit.split.amounts }, play: guideOf(priced).play }) }]
              : [{ label: '놀 돈', onClick: () => setMode({ ...edit, field: 'play' }) }, { label: '내 배분 넣기', onClick: () => setMode({ ...edit, field: 'split', own: sumOf(edit.split.amounts) === p.income ? edit.split.amounts : monthlyOrder(priced).amounts }) }]),
            { label: '결산 보기', onClick: () => navigate('/meta-wallet/records', { state: { from: 'payday' } }) },
            { label: '아직 안 들어옴', onClick: () => setMode({ ...edit, later: true }) }] }
    return <Terminal busy={busy} screen={screen} padKey={field ?? ''} paper={<Paper label="이체 지시서"><Feed><OrderPaper p={priced} o={o} changed={edit.play !== p.play} /></Feed></Paper>} />
  }

  /* ---- measured long enough: the verdict ---- */
  if (measureState(p, today).ready) {
    const v = verdictOf(p)
    const late = today >= v.deadline
    const pick = (kind: ChoiceKind) => void save(from => choose(from, kind, today, Date.now())).then(next => {
      if (next) setMode({ kind: 'passed', pass: next.passes[0] })
    })
    const own = p.split.mode === 'own'
    const options: { kind: ChoiceKind; label: string; can: boolean }[] = v.gap <= 0 ? [{ kind: v.advice, label: '이대로 시작', can: true }]
      : v.stop ? [{ kind: 'stop', label: '이대로 시작', can: true }]
        : [{ kind: 'period', label: '1 기간', can: !!v.period }, { kind: 'amount', label: '2 금액', can: !!v.amount }, { kind: 'living', label: '3 놀 돈', can: !!v.cut }]
    if (own && v.gap > 0) options.push({ kind: 'keep', label: '내 배분 그대로', can: true })
    const shown = late ? options.filter(o => o.kind === v.advice).map(o => ({ ...o, label: own ? '내 배분 그대로' : '권장안으로 시작' })) : options
    return <Terminal busy={busy} paper={<Paper ply="yellow" label="측정 판정서"><Feed fresh><VerdictPaper p={p} /></Feed></Paper>} screen={{
      say: v.gap <= 0 ? '꿈을 이룰 여유가 있습니다.' : v.stop ? '남는 돈이 없습니다.' : `꿈까지 매달 ${money(v.gap)}이 모자랍니다.`,
      sub: v.gap <= 0 || v.stop ? '아래 판정서대로 시작합니다.' : late ? own ? '고를 기한이 지났습니다. 내 배분을 그대로 씁니다.' : '고를 기한이 지났습니다. 교관 권장안은 측정한 생활을 그대로 두는 쪽입니다.' : `하나를 고르세요. ${dateLabel(v.deadline)}이 지나면 ${own ? '내 배분을 그대로 씁니다' : '권장안으로 시작합니다'}.`,
      actions: shown.map(o => ({ label: o.label, onClick: () => pick(o.kind), disabled: !o.can })),
    }} />
  }

  /* ---- between reports ---- */
  const due = dueDay(p), missed = missedWeeks(p, today), overdue = today >= due
  const undo = undoReport(p, today)
  const measuring = p.stage === 0 ? measureState(p, today).left : null
  const food = envelopePace(p, today).find(e => e.envelope === 'food')!
  const spare = { say: '이번 주 놀 돈', amount: money(playLeft(p)), sub: <>
    {`${playRule(playBasis(p, p.play))} 월 ${money(playFormula(p).play)} · 이번 주 몫 ${money(playNow(p))}`}<br />
    {measuring !== null ? `측정 ${measuring}일 남음. 넘겨도 깎지 않습니다. ` : `월급날까지 ${food.days}일. `}식비 하루 {money(food.daily)}.
  </> }
  const all = mustType(p, today).some(a => !isSpending(accountOf(p, a).role))
  const screen: Screen = missed ? { say: `${missed}주 치 보고가 없습니다. 지금 보고하세요.`, sub: '한 번의 보고로 이어집니다.' }
    : overdue ? { say: due === today ? '보고하는 날입니다.' : `보고가 ${daysBetween(due, today)}일 늦었습니다.`, sub: all ? '이번에는 모든 통장을 찍습니다.' : '봉투 통장 잔액을 찍고 긁으세요.' } : spare
  return <Terminal busy={busy} paper={latest} wide={onCrt} screen={{
    ...screen,
    actions: [{ label: overdue ? '보고하기' : '지금 보고', onClick: report }, ...(p.choice ? [{ label: '인출 신고', onClick: () => setMode({ kind: 'withdraw', account: null, amount: 0, typed: false }) }] : [])],
  }} foot={<p className={s.under}>
    {!overdue && <span>다음 보고 {dateLabel(due)} {weekdays[p.reportDay - 1]}요일</span>}
    {undo && <button type="button" disabled={busy} onClick={() => void save(from => undoReport(from, today) ?? from).then(next => { if (next) setMode(startReport(next, Object.fromEntries(last!.checked.map(id => [id, last!.balances[id]])))) })}>오늘 보고 고치기</button>}
  </p>} />
}

/** The latest record: a transfer stays paper; a report is typed out on the CRT, the first time only. */
function Latest({ p, today, fresh, onTyped }: { p: Program; today: string; fresh: boolean; onTyped: (id: string) => void }) {
  const r = lastReport(p), t = p.transfers.at(-1)
  if (!r) return null
  if (t && t.at > r.at) return <Paper label="이체 확인서"><Feed key={t.id} fresh={fresh}><DonePaper p={p} t={t} /></Feed></Paper>
  // A reason added later prints the screen again, at once.
  return <Crt label="주간 보고"><Typed key={`${r.id}-${r.reason}`} lines={weekLines(p, r, today)} animate={fresh} onDone={() => onTyped(r.id)} /></Crt>
}
