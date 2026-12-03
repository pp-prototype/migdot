import { useId, useState } from 'react'
import { Icon } from '../../shared/Icon'
import { shiftDay } from './data'
import { Sprite } from './ExecutionStage'
import {
  isStaleRoster, loadVerdict, needsFirstAction, placeOf, recentAverage, retrialLine, rosterAge, trialNumber, verdictLabels, type Verdict,
} from './verdicts'
import type { Journal, Mission } from './model'
import styles from './judgment.module.css'

type Step = 'retrial' | 'sentence' | 'confirm'
const steps: { id: Step; label: string }[] = [{ id: 'retrial', label: '재심' }, { id: 'sentence', label: '선고' }, { id: 'confirm', label: '확인' }]

export default function Judgment({ journal, setJournal, today }: { journal: Journal; setJournal: (value: Journal) => void; today: string }) {
  const retrials = journal.tasks.filter(task => placeOf(task, today) === 'retrial')
  const [step, setStep] = useState<Step>(retrials.length ? 'retrial' : 'sentence')
  const current = step === 'retrial' && retrials.length === 0 ? 'sentence' : step

  return <section className={styles.judgment} aria-labelledby="judgment-title">
    <div className={styles.head}>
      <div><h2 id="judgment-title">오늘의 판결</h2><p>지난 과업을 판결하고 오늘 집행할 과업을 선고합니다</p></div>
      <ol className={styles.steps} aria-label="판결 단계">{steps.map((item, index) => <li key={item.id} aria-current={current === item.id ? 'step' : undefined} data-past={steps.findIndex(s => s.id === current) > index || undefined}><span>{index + 1}</span>{item.label}</li>)}</ol>
    </div>
    {current === 'retrial' ? <Retrial key={retrials[0].id} task={retrials[0]} index={journal.verdicts.length + 1} total={journal.verdicts.length + retrials.length} journal={journal} setJournal={setJournal} today={today} />
      : current === 'sentence' ? <Sentence journal={journal} setJournal={setJournal} today={today} next={() => setStep('confirm')} />
        : <Confirm journal={journal} setJournal={setJournal} today={today} back={() => setStep('sentence')} />}
  </section>
}

function Speech({ children, tone }: { children: string; tone?: 'warn' }) {
  return <div className={styles.speech} data-tone={tone}>
    <Sprite pose={tone === 'warn' ? 'question' : 'idle'} className={styles.figure} />
    <p aria-live="polite"><span className={styles.speaker}>집행관</span>{children}</p>
  </div>
}

function Retrial({ task, index, total, journal, setJournal, today }: { task: Mission; index: number; total: number; journal: Journal; setJournal: (value: Journal) => void; today: string }) {
  const [open, setOpen] = useState<'schedule' | 'split' | null>(null)
  const [firstAction, setFirstAction] = useState(task.nextAction)
  const ids = useId()
  const line = retrialLine(task, today)
  const missing = needsFirstAction(task)
  const verdictLine = missing && line.rule === null ? '시작점이 없군. 첫 행동 하나만 정하자' : line.text

  function decide(verdict: Verdict, patch: Partial<Mission>, added: Mission[] = []) {
    const reviews = (task.reviews ?? 0) + 1
    setJournal({
      ...journal,
      tasks: [...journal.tasks.map(item => item.id === task.id ? { ...item, ...patch, reviews, nextAction: firstAction.trim() } : item), ...added],
      verdicts: [...journal.verdicts, { taskId: task.id, title: task.title, verdict }],
    })
  }

  const order: Verdict[] = line.rule === 'old-retrial' ? ['split', 'pardon', 'schedule', 'roster', 'sentence'] : ['sentence', 'schedule', 'roster', 'split', 'pardon']
  return <div className={styles.body}>
    <Speech tone={line.rule ? 'warn' : undefined}>{verdictLine}</Speech>
    <article className={styles.case} aria-label={`재심 ${task.title}`}>
      <span className={styles.caseCount}>재심 {index} / {total}</span>
      <h3>{task.title}</h3>
      <dl className={styles.facts}>
        <div><dt>최초 계획</dt><dd><time dateTime={task.originalDate}>{task.originalDate}</time></dd></div>
        <div><dt>마지막 선고</dt><dd><time dateTime={task.date}>{task.date}</time></dd></div>
        <div><dt>재심</dt><dd>{trialNumber(task)}번째</dd></div>
      </dl>
      <label className={styles.field}>첫 행동{missing ? '' : ' · 선택'}<input value={firstAction} maxLength={160} onChange={event => setFirstAction(event.target.value)} placeholder="예: 문서를 열고 제목만 적기" /></label>
      <div className={styles.verdicts} role="group" aria-label="판결">
        {order.map(verdict => <button key={verdict} type="button" className={styles.verdict} data-primary={verdict === order[0] || undefined} aria-expanded={verdict === 'schedule' || verdict === 'split' ? open === verdict : undefined} aria-label={verdictLabels[verdict].label} aria-describedby={`${ids}-${verdict}`}
          onClick={() => verdict === 'schedule' || verdict === 'split' ? setOpen(open === verdict ? null : verdict)
            : verdict === 'sentence' ? decide(verdict, { date: today })
              : verdict === 'roster' ? decide(verdict, { date: '' })
                : decide(verdict, { closedAs: 'pardoned' })}>
          <strong>{verdictLabels[verdict].label}</strong><span id={`${ids}-${verdict}`}>{verdictLabels[verdict].description}</span>
        </button>)}
      </div>
      {open === 'schedule' && <form className={styles.inline} onSubmit={event => { event.preventDefault(); decide('schedule', { date: String(new FormData(event.currentTarget).get('date')) }) }}>
        <label className={styles.field}>집행할 날짜<input type="date" name="date" required min={shiftDay(today, 1)} defaultValue={shiftDay(today, 1)} /></label>
        <button type="submit" className={styles.confirm}>날짜 지정 확정</button>
      </form>}
      {open === 'split' && <form className={styles.inline} onSubmit={event => {
        event.preventDefault()
        const parts = String(new FormData(event.currentTarget).get('parts')).split('\n').map(part => part.trim()).filter(Boolean)
        if (!parts.length) return
        decide('split', { closedAs: 'split' }, parts.map(title => ({ id: crypto.randomUUID(), title, date: '', originalDate: '', createdOn: today, nextAction: '', done: false })))
      }}>
        <label className={styles.field}>나눈 과업 · 한 줄에 하나<textarea name="parts" rows={3} required placeholder={'예: 글감 세 가지 고르기\n도입 문단 쓰기'} /></label>
        <button type="submit" className={styles.confirm}>쪼개서 명부에 올리기</button>
      </form>}
    </article>
  </div>
}

function Sentence({ journal, setJournal, today, next }: { journal: Journal; setJournal: (value: Journal) => void; today: string; next: () => void }) {
  const open = journal.tasks.filter(task => !task.closedAs)
  const fixed = open.filter(task => task.done && task.date === today)
  const [selected, setSelected] = useState(() => new Set(open.filter(task => placeOf(task, today) === 'sentenced').map(task => task.id)))
  const [reason, setReason] = useState(journal.overReason)
  const count = selected.size + fixed.length
  const verdict = loadVerdict(count, journal.limit, recentAverage(journal.history, today))
  const groups: { title: string; note: string; items: Mission[] }[] = [
    { title: '오늘 예정', note: '선고에서 빼면 명부로 돌아갑니다', items: open.filter(task => placeOf(task, today) === 'sentenced') },
    { title: '명부', note: '날짜 없이 적어 둔 과업', items: open.filter(task => placeOf(task, today) === 'roster') },
    { title: '예정', note: '앞으로 정해 둔 과업', items: open.filter(task => placeOf(task, today) === 'scheduled') },
  ]
  const stale = open.filter(task => isStaleRoster(task, today))

  function toggle(id: string) {
    setSelected(value => { const copy = new Set(value); if (copy.has(id)) copy.delete(id); else copy.add(id); return copy })
  }
  function submit() {
    if (verdict.level === 'over' && !reason.trim()) return
    setJournal({
      ...journal,
      overReason: verdict.level === 'over' ? reason.trim() : '',
      tasks: journal.tasks.map(task => {
        const place = placeOf(task, today)
        if (selected.has(task.id)) return place === 'sentenced' ? task : { ...task, date: today, originalDate: task.originalDate || today }
        return place === 'sentenced' ? { ...task, date: '' } : task
      }),
    })
    next()
  }

  return <div className={styles.body}>
    <Speech tone={verdict.level === 'over' || verdict.level === 'heavy' ? 'warn' : undefined}>{verdict.text}</Speech>
    <div className={styles.load} aria-label="선고 수">
      <strong>{count}</strong><span>/ 상한 {journal.limit}건</span>
      <div className={styles.meter} aria-hidden="true">{Array.from({ length: Math.max(journal.limit, count) }, (_, i) => <i key={i} data-on={i < count || undefined} data-over={i >= journal.limit || undefined} />)}</div>
    </div>
    {fixed.length > 0 && <p className={styles.fixedNote}>오늘 이미 집행 완료한 {fixed.length}건도 선고 수에 포함됩니다</p>}
    {groups.map(group => group.items.length > 0 && <fieldset key={group.title} className={styles.group}>
      <legend>{group.title}<span>{group.note}</span></legend>
      {group.items.map(task => <label key={task.id} className={styles.candidate} data-checked={selected.has(task.id) || undefined}>
        <input type="checkbox" checked={selected.has(task.id)} onChange={() => toggle(task.id)} />
        <span className={styles.box} aria-hidden="true"><Icon name="check" /></span>
        <span className={styles.candidateCopy}><span>{task.title}</span>
          {placeOf(task, today) === 'roster' && <small data-stale={isStaleRoster(task, today) || undefined}>{rosterAge(task, today) ? `명부에 ${rosterAge(task, today)}일째` : '오늘 명부에 올림'}</small>}
          {placeOf(task, today) === 'scheduled' && <small>{task.date} 예정</small>}
          {task.nextAction && <small>첫 행동 · {task.nextAction}</small>}</span>
      </label>)}
    </fieldset>)}
    {stale.length > 0 && <p className={styles.staleNote}><Icon name="archive" />명부에 2주 넘게 머문 과업이 {stale.length}건 있습니다. 선고하거나 재심에서 사면할 수 있습니다</p>}
    {verdict.level === 'over' && <label className={styles.field}>상한을 넘겨 선고하는 이유<textarea rows={2} maxLength={200} value={reason} onChange={event => setReason(event.target.value)} placeholder="예: 오늘은 외부 일정이 없어 시간이 넉넉하다" /></label>}
    <div className={styles.actions}>
      <button type="button" className={styles.confirm} disabled={count === 0 || (verdict.level === 'over' && !reason.trim())} onClick={submit}>{verdict.level === 'over' ? '이유를 남기고 선고' : '선고 확정'}</button>
    </div>
  </div>
}

function Confirm({ journal, setJournal, today, back }: { journal: Journal; setJournal: (value: Journal) => void; today: string; back: () => void }) {
  const sentenced = journal.tasks.filter(task => !task.closedAs && task.date === today)
  const [actions, setActions] = useState(() => Object.fromEntries(sentenced.map(task => [task.id, task.nextAction])))
  const counts = journal.verdicts.reduce<Partial<Record<Verdict, number>>>((sum, item) => ({ ...sum, [item.verdict]: (sum[item.verdict] ?? 0) + 1 }), {})
  const open = sentenced.filter(task => !task.done)
  return <div className={styles.body}>
    <Speech>{open.length ? `오늘의 선고는 ${sentenced.length}건이다. 첫 행동을 확인하고 집행을 시작하라` : '집행할 과업이 없다. 선고로 돌아가라'}</Speech>
    {journal.verdicts.length > 0 && <p className={styles.summary}>재심 판결 · {(Object.keys(counts) as Verdict[]).map(verdict => `${verdictLabels[verdict].label} ${counts[verdict]}`).join(' · ')}</p>}
    {journal.overReason && <p className={styles.summary}>상한 초과 이유 · {journal.overReason}</p>}
    <ol className={styles.sentenced}>{sentenced.map(task => <li key={task.id} data-done={task.done || undefined}>
      <h3>{task.title}</h3>
      {task.done ? <span className={styles.doneMark}>집행 완료</span>
        : <label className={styles.field}>첫 행동 · 선택<input value={actions[task.id] ?? ''} maxLength={160} onChange={event => setActions({ ...actions, [task.id]: event.target.value })} /></label>}
    </li>)}</ol>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} onClick={back}>선고 다시 하기</button>
      <button type="button" className={styles.confirm} disabled={!open.length} onClick={() => setJournal({
        ...journal, judgedOn: today,
        tasks: journal.tasks.map(task => task.id in actions ? { ...task, nextAction: (actions[task.id] ?? '').trim() } : task),
      })}>집행 시작</button>
    </div>
  </div>
}
