import { useState, type FormEvent } from 'react'
import { randomId } from '../../shared/lib/uuid'
import {
  addReport, choose, confirmTransfer, dailyMoney, daysBetween, dueDay, explain, lastClosing, lastReport, lockedRoles, measureState, missedWeeks, needsReason,
  nextPayday, pendingPayday, plannedBalances, playLeft, raiseOffer, roles, salaryDue, transferOrder, undoReport, verdictOf, withdraw,
  type Balances, type ChoiceKind, type Pass, type Program, type Role,
} from '../../../supabase/functions/_shared/money.ts'
import { dateLabel, money, passReason, weekdays, won } from './format'
import { BalanceRow, DonePaper, OrderPaper, Paper, PassPaper, Statement, StatementHead, VerdictPaper, WithdrawalPaper } from './Papers'
import Terminal, { Feed, type Screen } from './Terminal'
import s from './terminal.module.css'

export type Save = (make: (p: Program) => Program) => Promise<Program | null>
type Mode =
  | { kind: 'rest' }
  | { kind: 'report'; step: number; amounts: Balances; income: number; salary: boolean }
  | { kind: 'withdraw'; role: Role | null; amount: number; typed: boolean }
  | { kind: 'payday'; income: number; play: number; field: 'income' | 'play' | null; later?: boolean }
  | { kind: 'passed'; pass: Pass }
  | { kind: 'slip'; id: string }

const rest: Mode = { kind: 'rest' }

export default function Desk({ p, today, busy, save, begin = false }: { p: Program; today: string; busy: boolean; save: Save; begin?: boolean }) {
  const startReport = (from: Program): Mode => ({
    kind: 'report', step: salaryDue(from, today) ? -1 : 0, salary: salaryDue(from, today), income: from.income,
    amounts: lastReport(from)?.balances ?? { pay: 0, save: 0, live: 0, debt: 0 },
  })
  const [mode, setMode] = useState<Mode>(() => (begin ? startReport(p) : rest))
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

  /* ---- a report: four cards, one after another ---- */
  if (mode.kind === 'report') {
    const { step, amounts } = mode
    const done = step >= roles.length
    const role = roles[Math.min(step, roles.length - 1)]
    const against = (r: Role) => (planned ? planned[r] : last?.balances[r] ?? null)
    async function submit() {
      const entry = { id: randomId(), at: Date.now(), day: today, balances: amounts, income: mode.kind === 'report' && mode.salary ? mode.income : 0 }
      await finish(await save(from => addReport(from, entry)), p.passes.length)
    }
    const swipe = () => {
      if (busy) return
      setMode({ ...mode, step: step + 1 })
      if (step === roles.length - 1) void submit()
    }
    const cancel = () => (p.reports.length ? setMode(rest) : setMode(startReport(p)))
    const screen: Screen = step < 0
      ? { say: '들어온 월급을 찍으세요.', sub: '아직이면 0을 찍으세요.', pad: { value: mode.income, onChange: income => setMode({ ...mode, income }), onEnter: () => setMode({ ...mode, step: 0 }), enter: '확인', onCancel: cancel } }
      : done ? { say: busy ? '명세서를 뽑습니다.' : '저장하지 못했습니다. 찍은 잔액은 그대로입니다.', actions: busy ? [] : [{ label: '다시 저장', onClick: () => void submit() }, { label: '취소', onClick: cancel }] }
        : {
            say: `${p.names[role]} 잔액을 찍고 긁으세요.`,
            sub: planned && planned[role] !== null ? `계획 ${won(planned[role]!)}` : last ? `지난번 ${won(last.balances[role])}` : '뱅크 앱에 보이는 금액 그대로 찍으세요.',
            card: { role, name: p.names[role], note: `${step + 1}/${roles.length}`, onSwipe: swipe },
            pad: { value: amounts[role], onChange: n => setMode({ ...mode, amounts: { ...amounts, [role]: n } }), onEnter: swipe, enter: '긁기', onCancel: cancel },
          }
    return <Terminal screen={screen} busy={busy} padKey={String(step)} paper={<Paper label="주간 명세서">
      <Feed><StatementHead p={p} day={today} /></Feed>
      {roles.slice(0, Math.max(0, step)).map(r => <Feed key={r}><BalanceRow p={p} role={r} amount={amounts[r]} against={against(r)} /></Feed>)}
    </Paper>} />
  }

  /* ---- the one big moment ---- */
  if (mode.kind === 'passed') return <Terminal busy={busy} screen={{ say: passReason(mode.pass.stage), sub: `${p.stage}단계로 갑니다.`, actions: [{ label: '확인', onClick: () => setMode(rest) }] }}
    paper={<Paper ply="yellow" label="단계 판정서"><Feed key={mode.pass.at}><PassPaper p={p} pass={mode.pass} /></Feed></Paper>} />

  /* ---- taking money out of a locked account ---- */
  if (mode.kind === 'withdraw') {
    const { role, amount } = mode
    const held = role && last ? last.balances[role] : 0
    const cancel = () => { setReason(''); setMode(rest) }
    async function send(e: FormEvent) {
      e.preventDefault()
      if (!role || !reason.trim()) return
      const id = randomId()
      const next = await save(from => withdraw(from, { id, at: Date.now(), day: today, role, amount, reason: reason.trim() }))
      if (next) { setReason(''); setMode({ kind: 'slip', id }) }
    }
    const card = role ? { role, name: p.names[role], note: '잠김' } : undefined
    const screen: Screen = !role
      ? { say: '어느 통장에서 뺍니까?', sub: '생활비는 신고하지 않습니다.', actions: [...lockedRoles.map(r => ({ label: p.names[r], onClick: () => setMode({ ...mode, role: r }) })), { label: '취소', onClick: cancel }] }
      : !mode.typed ? { say: `${p.names[role]} 통장에서 뺄 금액을 찍으세요.`, sub: `지금 ${won(held)}`, card, pad: { value: amount, max: held, onChange: n => setMode({ ...mode, amount: n }), onEnter: () => { if (amount > 0) setMode({ ...mode, typed: true }) }, enter: '확인', onCancel: cancel } }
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
      say: last.over ? `놀 돈을 ${money(last.over)} 넘겼습니다.` : `${p.names[gone.role]} 통장이 ${money(gone.amount)} 줄었습니다.`,
      body: <form id="reason-form" onSubmit={e => void send(e)}><label className={s.ask}>어디에 썼는지 한 줄로 보고하세요.<input value={reason} maxLength={60} autoComplete="off" onChange={e => setReason(e.target.value)} /></label></form>,
      actions: [{ label: '이유 보고', onClick: () => document.querySelector<HTMLFormElement>('#reason-form')?.requestSubmit(), disabled: !reason.trim() }],
    }} />
  }

  /* ---- measured long enough: the verdict ---- */
  if (measureState(p, today).ready) {
    const v = verdictOf(p)
    const late = today >= v.deadline
    const pick = (kind: ChoiceKind) => void save(from => choose(from, kind, today, Date.now())).then(next => {
      if (next) setMode({ kind: 'passed', pass: next.passes[0] })
    })
    const options: { kind: ChoiceKind; label: string; can: boolean }[] = v.gap <= 0 ? [{ kind: v.advice, label: '이대로 시작', can: true }]
      : v.stop ? [{ kind: 'stop', label: '이대로 시작', can: true }]
        : [{ kind: 'period', label: '1 기간', can: !!v.period }, { kind: 'amount', label: '2 금액', can: !!v.amount }, { kind: 'living', label: '3 놀 돈', can: !!v.cut }]
    const shown = late ? options.filter(o => o.kind === v.advice).map(o => ({ ...o, label: '권장안으로 시작' })) : options
    return <Terminal busy={busy} paper={<Paper ply="yellow" label="측정 판정서"><Feed fresh><VerdictPaper p={p} /></Feed></Paper>} screen={{
      say: v.gap <= 0 ? '꿈을 이룰 여유가 있습니다.' : v.stop ? '남는 돈이 없습니다.' : `꿈까지 매달 ${money(v.gap)}이 모자랍니다.`,
      sub: v.gap <= 0 || v.stop ? '아래 판정서대로 시작합니다.' : late ? '고를 기한이 지났습니다. 교관 권장안은 측정한 생활을 그대로 두는 쪽입니다.' : `하나를 고르세요. ${dateLabel(v.deadline)}이 지나면 권장안으로 시작합니다.`,
      actions: shown.map(o => ({ label: o.label, onClick: () => pick(o.kind), disabled: !o.can })),
    }} />
  }

  /* ---- payday: the transfers ---- */
  const payday = pendingPayday(p, today)
  if (payday && !(mode.kind === 'payday' && mode.later)) {
    const edit = mode.kind === 'payday' ? mode : { kind: 'payday' as const, income: p.income, play: p.play ?? 0, field: null }
    const o = transferOrder(p, payday, { income: edit.income, play: edit.play })
    const raise = raiseOffer(p)
    const send = async () => { await finish(await save(from => confirmTransfer(from, o, randomId(), Date.now(), today)), p.passes.length) }
    const back = () => setMode({ ...edit, field: null })
    const screen: Screen = edit.field
      ? { say: edit.field === 'income' ? '들어온 월급을 찍으세요.' : '한 주 놀 돈을 찍으세요.', sub: edit.field === 'play' ? '다음 월급날까지 바꿀 수 없습니다.' : undefined,
          pad: { value: edit[edit.field], onChange: n => setMode({ ...edit, [edit.field!]: n }), onEnter: back, enter: '확인', onCancel: () => setMode({ ...edit, income: p.income, play: p.play ?? 0, field: null }) } }
      : { say: raise !== null && edit.play === p.play ? `석 달을 지켰습니다. 놀 돈을 한 주 ${money(raise)}으로 줄이면 저축이 10% 오릅니다.` : '월급날입니다. 아래대로 이체하세요.',
          sub: '이체를 마치고 확인을 누르세요.',
          actions: [{ label: '이체했습니다', onClick: () => void (raise !== null ? save(from => ({ ...confirmTransfer(from, o, randomId(), Date.now(), today), raiseAsked: from.transfers.length + 1 })).then(next => finish(next, p.passes.length)) : send()) },
            ...(raise !== null && edit.play === p.play ? [{ label: '10% 올리기', onClick: () => setMode({ ...edit, play: raise }) }] : []),
            { label: '월급 금액', onClick: () => setMode({ ...edit, field: 'income' }) }, { label: '놀 돈', onClick: () => setMode({ ...edit, field: 'play' }) }, { label: '아직 안 들어옴', onClick: () => setMode({ ...edit, later: true }) }] }
    return <Terminal busy={busy} screen={screen} padKey={edit.field ?? ''} paper={<Paper label="이체 지시서"><Feed><OrderPaper p={p} o={o} /></Feed></Paper>} />
  }

  /* ---- between reports ---- */
  const due = dueDay(p), missed = missedWeeks(p, today), overdue = today >= due
  const daily = dailyMoney(p, today)
  const undo = undoReport(p, today)
  const spare = p.play === null
    ? { say: '측정하는 4주입니다. 평소대로 쓰세요.', amount: `${measureState(p, today).left}일 남음`, sub: `다음 보고는 ${dateLabel(due)}입니다.` }
    : { say: '이번 주 놀 돈', amount: money(playLeft(p)), sub: `월급날까지 ${daily.days}일. 생활비는 하루 ${money(daily.amount)}.` }
  const screen: Screen = missed ? { say: `${missed}주 치 보고가 없습니다. 지금 보고하세요.`, sub: '한 번의 보고로 이어집니다.' }
    : overdue ? { say: due === today ? '보고하는 날입니다.' : `보고가 ${daysBetween(due, today)}일 늦었습니다.`, sub: '통장 네 개의 잔액을 찍고 긁으세요.' } : spare
  return <Terminal busy={busy} paper={latest} screen={{
    ...screen,
    actions: [{ label: overdue ? '보고하기' : '지금 보고', onClick: report }, ...(p.play !== null ? [{ label: '인출 신고', onClick: () => setMode({ kind: 'withdraw', role: null, amount: 0, typed: false }) }] : [])],
  }} foot={<p className={s.under}>
    {!overdue && p.play !== null && <span>다음 보고 {dateLabel(due)} {weekdays[p.reportDay - 1]}요일</span>}
    {undo && <button type="button" disabled={busy} onClick={() => void save(from => undoReport(from, today) ?? from).then(next => { if (next) setMode({ ...startReport(next), amounts: last!.balances } as Mode) })}>오늘 보고 고치기</button>}
  </p>} />
}

function Latest({ p, fresh }: { p: Program; fresh: boolean }) {
  const r = lastReport(p), t = p.transfers.at(-1)
  if (!r) return null
  if (t && t.at > r.at) return <Paper label="이체 확인서"><Feed key={t.id} fresh={fresh}><DonePaper p={p} t={t} /></Feed></Paper>
  return <Paper label="주간 명세서"><Feed key={r.id} fresh={fresh}><Statement p={p} r={r} latest={r === (lastClosing(p) ?? r) || p.play === null} /></Feed></Paper>
}
