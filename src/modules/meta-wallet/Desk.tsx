import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { randomId } from '../../shared/lib/uuid'
import {
  accountOf, addReport, envelopeId, envelopes, choose, confirmTransfer, dailyMoney, daysBetween, dueDay, expected, explain, guideOf, lastClosing, lastReport, measureState, missedWeeks, monthlyOrder, mustType, needsReason,
  nextPayday, openAccounts, pendingPayday, playId, plannedBalances, playLeft, raiseOffer, sumOf, transferOrder, undoReport, verdictOf, withdraw,
  type Balances, type ChoiceKind, type Pass, type Program, type Role, type Split,
} from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money, passReason, weekdays, won } from './format'
import { BalanceRow, DonePaper, OrderPaper, Paper, PassPaper, SplitPaper, Statement, StatementHead, VerdictPaper, WithdrawalPaper } from './Papers'
import { splitLeft } from './accounts'
import SplitForm from './SplitForm'
import Terminal, { Feed, type Screen } from './Terminal'
import s from './terminal.module.css'

export type Save = (make: (p: Program) => Program) => Promise<Program | null>
type Mode =
  | { kind: 'rest' }
  /** `queue`: cards to swipe; past its end the rest is confirmed at once. `sent`: on its way, or failed. */
  /** `card`: living money paid by card this week; null until asked. */
  | { kind: 'report'; queue: string[]; step: number; typed: Balances; draft: number | null; asked?: boolean; sent: boolean; before: Balances; card: number | null }
  | { kind: 'withdraw'; account: string | null; amount: number; typed: boolean }
  | { kind: 'payday'; income: number; play: number; split: Split; field: 'income' | 'play' | 'split' | null; own: Balances; later?: boolean }
  | { kind: 'passed'; pass: Pass }
  | { kind: 'slip'; id: string }

const rest: Mode = { kind: 'rest' }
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
    return { kind: 'report', queue, step: 0, typed: {}, draft: prefill(from, queue[0], before), sent: false, before, card: closing ? null : 0 }
  }
  const [mode, setMode] = useState<Mode>(() => (begin ? startReport(p) : rest))
  const navigate = useNavigate()
  const [reason, setReason] = useState('')
  // What was on the paper when the page opened does not print again.
  const [seen] = useState(() => `${p.reports.length}-${p.transfers.length}`)
  const planned = plannedBalances(p, today)
  const last = lastReport(p)

  async function finish(next: Program | null, passes: number) {
    if (!next) return
    const pass = next.passes.slice(passes).find(item => !item.skipped)
    setMode(pass ? { kind: 'passed', pass } : rest)
  }

  /* ---- a report: the living card, then the others at once ---- */
  if (mode.kind === 'report') {
    const { queue, step, typed, draft, sent, before, card: cardSoFar } = mode
    const id = queue[step]
    const others = openAccounts(p).map(a => a.id).filter(a => !(a in typed))
    async function submit(all: Balances, card = cardSoFar ?? 0) {
      setMode({ ...mode, step: queue.length, typed: all, card, sent: true } as Mode)
      const entry = { id: randomId(), at: Date.now(), day: today, typed: all, ...(card ? { card: { food: card } } : {}) }
      await finish(await save(from => addReport(from, entry)), p.passes.length)
    }
    /** True when the card went through; the terminal plays its sound only then. */
    const swipe = (): boolean => {
      if (busy) return false
      if (draft === null) { setMode({ ...mode, asked: true }); return false }
      const all = { ...typed, [id]: draft }
      const next = queue[step + 1]
      if (next || others.length > 1 || mode.card === null) setMode({ ...mode, step: step + 1, typed: all, draft: next ? prefill(p, next, before) : 0 })
      else void submit(all)
      return true
    }
    const cancel = () => (p.reports.length ? setMode(rest) : setMode(startReport(p)))
    const screen: Screen = sent
      ? { say: busy ? '명세서를 뽑습니다.' : '저장하지 못했습니다. 찍은 잔액은 그대로입니다.', actions: busy ? [] : [{ label: '다시 저장', onClick: () => void submit(typed) }, { label: '취소', onClick: cancel }] }
      : !id && mode.card === null ? {
          say: '이번 주 카드로 쓴 생활비를 찍으세요.', sub: '카드값이 나갈 때 잔액으로 판정합니다. 여기서는 남기기만 합니다.',
          pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n }), onEnter: () => (others.length ? setMode({ ...mode, card: draft ?? 0, draft: 0 }) : void submit(typed, draft ?? 0)), enter: '긁기', onCancel: cancel },
          body: <button type="button" className={s.plain} onClick={() => (others.length ? setMode({ ...mode, card: 0, draft: 0 }) : void submit(typed, 0))}>없습니다</button>,
        }
      : !id ? {
          say: '나머지는 계획대로입니까?', sub: '다른 통장만 눌러서 찍으세요.',
          body: <AccountList p={p} ids={others} amount={a => expected(p, a, today) ?? 0} onPick={a => setMode({ ...mode, queue: [...queue, a], draft: prefill(p, a, before) })} />,
          actions: [{ label: '계획대로입니다', onClick: () => void submit(typed) }, { label: '취소', onClick: cancel }],
        }
        : {
            say: `${accountOf(p, id).name} 잔액을 찍고 긁으세요.`,
            sub: mode.asked ? '생활비는 잔액을 찍어야 긁힙니다.' : planned[id] !== null ? `계획 ${won(planned[id])}` : '뱅크 앱에 보이는 금액 그대로 찍으세요.',
            card: { role: accountOf(p, id).role, name: accountOf(p, id).name, note: queue.length > 1 ? `${step + 1}/${queue.length}` : '', onSwipe: swipe },
            pad: { value: draft ?? 0, onChange: n => setMode({ ...mode, draft: n, asked: false }), onEnter: swipe, enter: '긁기', onCancel: cancel },
          }
    return <Terminal screen={screen} busy={busy} padKey={`${step}`} paper={<Paper label="주간 명세서">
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
      ? { say: '어느 통장에서 뺍니까?', sub: playId(p) ? '생활비와 놀 돈은 신고하지 않습니다.' : '생활비는 신고하지 않습니다.', body: <AccountList p={p} ids={openAccounts(p).filter(a => !isSpending(a.role)).map(a => a.id)} amount={a => expected(p, a, today) ?? 0} onPick={a => setMode({ ...mode, account: a })} />, actions: [{ label: '취소', onClick: cancel, quiet: true }] }
      : !mode.typed ? { say: `${name} 통장에서 뺄 금액을 찍으세요.`, sub: `계획 잔액 ${won(held)}`, card, pad: { value: amount, max: held, onChange: n => setMode({ ...mode, amount: n }), onEnter: () => { if (amount > 0) setMode({ ...mode, typed: true }) }, enter: '확인', onCancel: cancel } }
        : { say: `${money(amount)}을 왜 뺍니까?`, card, body: <form id="reason-form" onSubmit={e => void send(e)}><label className={s.ask}>사유<input value={reason} maxLength={60} autoComplete="off" onChange={e => setReason(e.target.value)} /></label></form>,
            sub: `${dateLabel(nextPayday(p, today))} 월급에서 다시 채웁니다.`,
            actions: [{ label: '신고하기', onClick: () => document.querySelector<HTMLFormElement>('#reason-form')?.requestSubmit(), disabled: !reason.trim() }, { label: '취소', onClick: cancel }] }
    return <Terminal screen={screen} busy={busy} padKey="withdraw" paper={<Latest p={p} fresh={false} />} />
  }
  if (mode.kind === 'slip') {
    const slip = p.withdrawals.find(w => w.id === mode.id)
    if (slip) return <Terminal busy={busy} screen={{ say: '신고를 접수했습니다.', sub: '이제 이체하세요.', actions: [{ label: '확인', onClick: () => setMode(rest) }] }}
      paper={<Paper ply="pink" label="인출 신고서"><Feed><WithdrawalPaper p={p} w={slip} /></Feed></Paper>} />
  }

  const report = () => setMode(startReport(p))
  const latest = <Latest p={p} fresh={`${p.reports.length}-${p.transfers.length}` !== seen} />

  /* ---- a difference asks for its reason first ---- */
  if (last && needsReason(last)) {
    const send = async (e: FormEvent) => {
      e.preventDefault()
      if (!reason.trim()) return
      if (await save(from => explain(from, last.id, reason.trim()))) setReason('')
    }
    const gone = last.missing[0]
    return <Terminal busy={busy} paper={latest} screen={{
      say: last.over ? `놀 돈을 ${money(last.over)} 넘겼습니다.` : `${accountOf(p, gone.account).name} 통장이 ${money(gone.amount)} 줄었습니다.`,
      body: <form id="reason-form" onSubmit={e => void send(e)}><label className={s.ask}>어디에 썼는지 한 줄로 보고하세요.<input value={reason} maxLength={60} autoComplete="off" onChange={e => setReason(e.target.value)} /></label></form>,
      actions: [{ label: '이유 보고', onClick: () => document.querySelector<HTMLFormElement>('#reason-form')?.requestSubmit(), disabled: !reason.trim() }],
    }} />
  }

  /* ---- payday: the transfers ---- */
  const payday = pendingPayday(p, today)
  if (payday && !(mode.kind === 'payday' && mode.later)) {
    const edit = mode.kind === 'payday' ? mode : { kind: 'payday' as const, income: p.income, play: p.play, split: p.split, field: null, own: p.split.amounts }
    const o = transferOrder(p, payday, edit)
    const raise = raiseOffer(p)
    const asking = raise !== null && edit.split.mode === 'guide' && edit.play === p.play
    const send = async () => { await finish(await save(from => ({ ...confirmTransfer(from, o, randomId(), Date.now(), today), ...(raise !== null && { raiseAsked: from.transfers.length + 1 }) })), p.passes.length) }
    const back = () => setMode({ ...edit, field: null })
    const own = edit.split.mode === 'own'
    if (edit.field === 'split') {
      const guide = monthlyOrder(p, { split: { mode: 'guide', amounts: {} }, play: own ? guideOf(p).play : p.play }).amounts
      return <Terminal busy={busy} paper={<Paper ply="yellow" label="내 배분"><Feed><SplitPaper p={p} own={edit.own} guide={guide} /></Feed></Paper>} screen={{
        say: '통장마다 넣는 금액을 적으세요.', sub: splitLeft(p, edit.own), body: <SplitForm p={p} own={edit.own} guide={guide} onChange={next => setMode({ ...edit, own: next })} />,
        actions: [{ label: '이 배분으로', onClick: () => setMode({ ...edit, field: null, split: { mode: 'own', amounts: edit.own } }), disabled: sumOf(edit.own) !== p.income }, { label: '취소', onClick: back }],
      }} />
    }
    const field = edit.field
    const screen: Screen = field
      ? { say: field === 'income' ? '들어온 월급을 찍으세요.' : '한 주 놀 돈을 찍으세요.', sub: field === 'play' ? '다음 월급날까지 바꿀 수 없습니다.' : undefined,
          pad: { value: edit[field], onChange: n => setMode({ ...edit, [field]: n }), onEnter: back, enter: '확인', onCancel: () => setMode({ ...edit, [field]: p[field], field: null }) } }
      : { say: asking ? `석 달을 지켰습니다. 놀 돈을 한 주 ${money(raise)}으로 줄이면 저축이 10% 오릅니다.` : '월급날입니다. 아래대로 이체하세요.',
          sub: '이체를 마친 뒤 누르세요.',
          actions: [{ label: '이체했습니다', onClick: () => void send() },
            ...(asking ? [{ label: '10% 올리기', onClick: () => setMode({ ...edit, play: raise }) }] : []),
            { label: '월급 금액', onClick: () => setMode({ ...edit, field: 'income' }) },
            ...(own ? [{ label: '내 배분 고치기', onClick: () => setMode({ ...edit, field: 'split', own: edit.split.amounts }) }, { label: '교관 권장으로', onClick: () => setMode({ ...edit, split: { mode: 'guide', amounts: edit.split.amounts }, play: guideOf(p).play }) }]
              : [{ label: '놀 돈', onClick: () => setMode({ ...edit, field: 'play' }) }, { label: '내 배분 넣기', onClick: () => setMode({ ...edit, field: 'split', own: sumOf(edit.split.amounts) === p.income ? edit.split.amounts : monthlyOrder(p).amounts }) }]),
            { label: '결산 보기', onClick: () => navigate('/meta-wallet/records', { state: { from: 'payday' } }) },
            { label: '아직 안 들어옴', onClick: () => setMode({ ...edit, later: true }) }] }
    return <Terminal busy={busy} screen={screen} padKey={field ?? ''} paper={<Paper label="이체 지시서"><Feed><OrderPaper p={p} o={o} /></Feed></Paper>} />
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
  const daily = dailyMoney(p, today)
  const undo = undoReport(p, today)
  const measuring = p.stage === 0 ? measureState(p, today).left : null
  const fun = playId(p)
  const split = fun && last && fun in last.balances ? `${accountOf(p, fun).name} 통장 ${money(last.balances[fun])} · ${accountOf(p, envelopeId(p, 'food')!).name} 통장 ${money(last.balances[envelopeId(p, 'food')!])}. ` : ''
  const spare = { say: '이번 주 놀 돈', amount: money(playLeft(p)), sub: split + (measuring !== null ? `측정 ${measuring}일 남음. 넘겨도 깎지 않습니다. 생활비는 하루 ${money(daily.amount)}.` : `월급날까지 ${daily.days}일. 생활비는 하루 ${money(daily.amount)}.`) }
  const screen: Screen = missed ? { say: `${missed}주 치 보고가 없습니다. 지금 보고하세요.`, sub: '한 번의 보고로 이어집니다.' }
    : overdue ? { say: due === today ? '보고하는 날입니다.' : `보고가 ${daysBetween(due, today)}일 늦었습니다.`, sub: mustType(p, today).length > 1 ? '이번에는 모든 통장을 찍습니다.' : '생활비 잔액을 찍고 긁으세요.' } : spare
  return <Terminal busy={busy} paper={latest} screen={{
    ...screen,
    actions: [{ label: overdue ? '보고하기' : '지금 보고', onClick: report }, ...(p.choice ? [{ label: '인출 신고', onClick: () => setMode({ kind: 'withdraw', account: null, amount: 0, typed: false }) }] : [])],
  }} foot={<p className={s.under}>
    {!overdue && <span>다음 보고 {dateLabel(due)} {weekdays[p.reportDay - 1]}요일</span>}
    {undo && <button type="button" disabled={busy} onClick={() => void save(from => undoReport(from, today) ?? from).then(next => { if (next) setMode(startReport(next, Object.fromEntries(last!.checked.map(id => [id, last!.balances[id]])))) })}>오늘 보고 고치기</button>}
  </p>} />
}

function Latest({ p, fresh }: { p: Program; fresh: boolean }) {
  const r = lastReport(p), t = p.transfers.at(-1)
  if (!r) return null
  if (t && t.at > r.at) return <Paper label="이체 확인서"><Feed key={t.id} fresh={fresh}><DonePaper p={p} t={t} /></Feed></Paper>
  return <Paper label="주간 명세서"><Feed key={r.id} fresh={fresh}><Statement p={p} r={r} latest={r === (lastClosing(p) ?? r) || !p.choice} /></Feed></Paper>
}
