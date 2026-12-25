import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  addDays, changes, clashes, daysBetween, usualRatio, weekHours, weeksGiven, weeksNeeded,
  type Act, type Day, type Design, type Metric, type Slot, type Step,
} from '../../../supabase/functions/_shared/plan.ts'
import { actLabel, dateLabel, hoursLabel, metricLabel, missingLabel, num, parseNumber, parts, slotsLabel, times, weekdays } from './format'
import s from './studio.module.css'

export type Patch = Partial<Design>
type Props = {
  d: Design
  all: Design[]
  today: Day
  busy: boolean
  /** Saves the answer and moves on to the next open question. */
  reply: (patch: Patch) => void
  /** Draws the answer before it is given. */
  preview: (patch: Patch | null) => void
  go: (step: Step) => void
  confirm: () => void
}

/** The coach's one sentence. It takes the focus when the question changes, so the next answer starts from it. */
export function Ask({ children, hint, still }: { children: ReactNode; hint?: ReactNode; still?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (!still) ref.current?.focus({ preventScroll: true }) }, [still])
  return <div className={s.ask}><h2 ref={ref} tabIndex={-1}>{children}</h2>{hint && <p>{hint}</p>}</div>
}

function Form({ ready, busy, submit, children, label = '답하기', need }: { ready: boolean; busy: boolean; submit: () => void; children: ReactNode; label?: string; need?: string }) {
  return <form className={s.form} onSubmit={(event: FormEvent) => { event.preventDefault(); if (ready && !busy) submit() }}>
    {children}
    <button className={s.main} disabled={!ready || busy}>{label}</button>
    {!ready && need && <p className={s.need}>{need}</p>}
  </form>
}

export function TitleQuestion({ value = '', busy, submit }: { value?: string; busy: boolean; submit: (title: string) => void }) {
  const [title, setTitle] = useState(value)
  return <>
    <Ask still={!value} hint="한 줄이면 됩니다. 나중에 고칠 수 있습니다.">무엇을 이루고 싶습니까?</Ask>
    <Form ready={!!title.trim()} busy={busy} submit={() => submit(title.trim())}>
      <label className={s.field}><span>이루고 싶은 것</span><input value={title} maxLength={80} onChange={e => setTitle(e.target.value)} /></label>
    </Form>
  </>
}

function MetricQuestion({ d, busy, reply, preview }: Props) {
  const old = d.metric
  const [kind, setKind] = useState<Metric['kind']>(old?.kind ?? 'number')
  const [name, setName] = useState(old?.name ?? '')
  const [from, setFrom] = useState(old?.kind === 'number' ? String(old.from) : '0')
  const [to, setTo] = useState(old?.kind === 'number' ? String(old.to) : '')
  const [unit, setUnit] = useState(old?.kind === 'number' ? old.unit : '')
  const make = (k = kind, n = name, a = from, b = to, u = unit): Metric | null => {
    if (!n.trim()) return null
    if (k === 'thing') return { kind: 'thing', name: n.trim() }
    const start = parseNumber(a), end = parseNumber(b)
    return start === null || end === null || start === end ? null : { kind: 'number', name: n.trim(), unit: u.trim(), from: start, to: end }
  }
  const show = (metric: Metric | null) => preview(metric && { metric })
  const metric = make()
  return <>
    <Ask>이뤘다는 걸 무엇으로 알 수 있습니까?</Ask>
    <Form ready={!!metric} busy={busy} submit={() => reply({ metric: metric! })} need={kind === 'number' ? '무엇을 재는지와 서로 다른 두 숫자를 적으면 답할 수 있습니다.' : '무엇이 되어 있으면 끝인지 적으면 답할 수 있습니다.'}>
      <div className={s.pair} role="group" aria-label="지표의 종류">
        <button type="button" aria-pressed={kind === 'number'} onClick={() => { setKind('number'); show(make('number')) }}>숫자로 잰다</button>
        <button type="button" aria-pressed={kind === 'thing'} onClick={() => { setKind('thing'); show(make('thing')) }}>결과물이 있다</button>
      </div>
      {kind === 'number' ? <>
        <label className={s.field}><span>재는 것</span><input value={name} maxLength={60} onChange={e => { setName(e.target.value); show(make(kind, e.target.value)) }} placeholder="예: 초고" /></label>
        <div className={s.three}>
          <label className={s.field}><span>지금</span><input inputMode="decimal" value={from} onChange={e => { setFrom(e.target.value); show(make(kind, name, e.target.value)) }} /></label>
          <label className={s.field}><span>목표</span><input inputMode="decimal" value={to} onChange={e => { setTo(e.target.value); show(make(kind, name, from, e.target.value)) }} /></label>
          <label className={s.field}><span>단위</span><input value={unit} maxLength={8} onChange={e => { setUnit(e.target.value); show(make(kind, name, from, to, e.target.value)) }} placeholder="쪽" /></label>
        </div>
      </> : <label className={s.field}><span>끝났을 때의 모습</span><input value={name} maxLength={100} onChange={e => { setName(e.target.value); show(make(kind, e.target.value)) }} placeholder="예: 사이트가 공개 주소에 열려 있다" /></label>}
    </Form>
  </>
}

function DriftQuestion({ d, busy, reply }: Props) {
  const [away, setAway] = useState(!!d.drift)
  const [text, setText] = useState(d.drift ?? '')
  const thing = d.metric?.kind === 'thing'
  return <>
    <Ask hint={d.metric && metricLabel(d.metric)}>{thing ? '이것이 끝나도 목표에서 멀어질 수 있습니까?' : '이 숫자를 채우고도 목표에서 멀어질 수 있습니까?'}</Ask>
    {away ? <Form ready={!!text.trim()} busy={busy} submit={() => reply({ drift: text.trim() })}>
      <label className={s.field}><span>그렇게 되지 않으려면 무엇을 지켜야 합니까?</span><input value={text} maxLength={100} onChange={e => setText(e.target.value)} placeholder="예: 쪽수를 채우려고 같은 장면을 늘리지 않는다" /></label>
      <button type="button" className={s.plain} onClick={() => setAway(false)}>멀어질 일은 없습니다</button>
    </Form> : <div className={s.options}>
      <button type="button" onClick={() => setAway(true)}>그럴 수 있습니다</button>
      <button type="button" disabled={busy} onClick={() => reply({ drift: '' })}>멀어질 일은 없습니다</button>
    </div>}
  </>
}

function ActQuestion({ d, busy, reply, preview }: Props) {
  const thing = d.metric?.kind === 'thing'
  const down = d.metric?.kind === 'number' && d.metric.to < d.metric.from
  const unit = d.metric?.kind === 'number' ? d.metric.unit : ''
  const [what, setWhat] = useState(d.act?.what ?? '')
  const [hours, setHours] = useState(d.act?.hours ? String(d.act.hours) : '1')
  const [amount, setAmount] = useState(d.act?.amount ? String(d.act.amount) : '')
  const [total, setTotal] = useState(d.act?.total ? String(d.act.total) : '')
  const make = (h = hours, a = amount, t = total, w = what): Act | null => {
    if (thing) { const n = parseNumber(t); return n && n > 0 ? { what: w.trim(), hours: 0, total: n } : null }
    const one = parseNumber(h), adds = parseNumber(a)
    return one && one > 0 && adds && adds > 0 ? { what: w.trim(), hours: one, amount: adds } : null
  }
  const show = (act: Act | null) => preview(act && { act })
  const act = make()
  return <>
    <Ask hint={thing ? '어림이면 됩니다. 맞았는지는 기한 끝에 드러납니다.' : `한 번으로 재기 어려우면 묶어서 적으십시오. 예: 10시간에 5${unit || '만큼'}`}>{thing ? '무엇을 하면 끝나고, 모두 몇 시간 걸립니까?' : '무엇을 하면 그 숫자가 움직입니까?'}</Ask>
    <Form ready={!!act && !!what.trim()} busy={busy} submit={() => reply({ act: act! })} need="할 일과 숫자를 적으면 답할 수 있습니다.">
      <label className={s.field}><span>할 일</span><input value={what} maxLength={60} onChange={e => setWhat(e.target.value)} /></label>
      {thing ? <label className={s.field}><span>모두 걸리는 시간</span><span className={s.unit}><input inputMode="decimal" value={total} onChange={e => { setTotal(e.target.value); show(make(hours, amount, e.target.value)) }} />시간</span></label>
        : <div className={s.two}>
          <label className={s.field}><span>한 번에 쓰는 시간</span><span className={s.unit}><input inputMode="decimal" value={hours} onChange={e => { setHours(e.target.value); show(make(e.target.value)) }} />시간</span></label>
          <label className={s.field}><span>{down ? '그때 줄어드는 양' : '그때 나아가는 양'}</span><span className={s.unit}><input inputMode="decimal" value={amount} onChange={e => { setAmount(e.target.value); show(make(hours, e.target.value)) }} />{unit}</span></label>
        </div>}
    </Form>
  </>
}

function SlotsQuestion({ d, all, today, busy, reply, preview }: Props) {
  const [slots, setSlots] = useState<Slot[]>(d.slots ?? [])
  const set = (next: Slot[]) => { next.sort((a, b) => a.day - b.day || a.part - b.part); setSlots(next); preview({ slots: next }) }
  const at = (day: number, part: number) => slots.find(slot => slot.day === day && slot.part === part)
  const taken = (day: number, part: Slot['part']) => clashes({ ...d, slots: [{ day, part, hours: 1 }] }, all)[0]?.title
  const change = (slot: Slot, by: number) => set(slots.map(other => (other === slot ? { ...slot, hours: Math.min(8, Math.max(.5, slot.hours + by)) } : other)))
  const wanted = changes(d, today)
  const short = !!wanted && wanted.hours > weekHours(d)
  const anyTaken = weekdays.some((_, i) => ([0, 1, 2] as const).some(part => taken(i + 1, part)))
  return <>
    <Ask hint={short ? `지금은 ${hoursLabel(weekHours(d))}입니다. 기한에 맞추려면 한 주 ${hoursLabel(wanted.hours)}이 필요합니다.` : '되고 싶은 주가 아니라 지난주를 떠올려 보십시오.'}>{short ? '시간을 어디에서 더 내겠습니까?' : '한 주에 언제, 몇 시간 쓸 수 있습니까?'}</Ask>
    <Form ready={slots.length > 0} busy={busy} submit={() => reply({ slots })} label={slots.length ? `한 주 ${hoursLabel(weekHours({ ...d, slots }))}으로 답하기` : '답하기'} need="쓸 수 있는 칸을 하나 이상 고르십시오.">
      <div className={s.week} role="group" aria-label="쓸 수 있는 시간">
        <span />{weekdays.map(day => <span key={day} aria-hidden>{day}</span>)}
        {parts.map((name, i) => {
          const part = i as Slot['part']
          return [<span key={name}>{name}</span>, ...weekdays.map((day, j) => {
            const slot = at(j + 1, part), other = taken(j + 1, part)
            return <button key={day + name} type="button" aria-pressed={!!slot} aria-label={`${day}요일 ${name}${other ? `, ‘${other}’에 쓰는 시간` : ''}`} data-taken={other ? '' : undefined}
              onClick={() => set(slot ? slots.filter(item => item !== slot) : [...slots, { day: j + 1, part, hours: 1 }])}>{slot ? num(slot.hours) : ''}</button>
          })]
        })}
      </div>
      {anyTaken && <p className={s.key}><i />다른 설계도가 쓰는 시간</p>}
      {slots.length > 0 && <ul className={s.slots}>{slots.map(slot => {
        const name = `${weekdays[slot.day - 1]}요일 ${parts[slot.part]}`
        return <li key={name}><span>{name}</span>
          <button type="button" aria-label={`${name} 30분 줄이기`} disabled={slot.hours <= .5} onClick={() => change(slot, -.5)}>−</button>
          <b>{hoursLabel(slot.hours)}</b>
          <button type="button" aria-label={`${name} 30분 늘리기`} disabled={slot.hours >= 8} onClick={() => change(slot, .5)}>+</button></li>
      })}</ul>}
    </Form>
  </>
}

function GiveUpQuestion({ d, busy, reply }: Props) {
  const [text, setText] = useState(d.giveUp ?? '')
  return <>
    <Ask hint={slotsLabel(d)}>그 시간에 원래 하던 일은 무엇이 빠집니까?</Ask>
    <Form ready={!!text.trim()} busy={busy} submit={() => reply({ giveUp: text.trim() })}>
      <label className={s.field}><span>빠지는 것</span><input value={text} maxLength={80} onChange={e => setText(e.target.value)} placeholder="예: 평일 밤 유튜브" /></label>
    </Form>
  </>
}

function DueQuestion({ d, today, busy, reply, preview }: Props) {
  const ahead = d.due && daysBetween(today, d.due) >= 7 ? d.due : ''
  const [due, setDue] = useState(ahead)
  const pick = (day: string) => { setDue(day); preview(day ? { due: day } : null) }
  const ok = !!due && daysBetween(today, due) >= 7
  return <>
    <Ask hint="기한은 이레 뒤부터 고를 수 있습니다.">언제까지입니까?</Ask>
    <Form ready={ok} busy={busy} submit={() => reply({ due })} need={due ? '이레보다 짧은 일은 설계하지 말고 바로 하십시오.' : undefined}>
      <div className={s.quick} role="group" aria-label="기한 어림">{[4, 8, 12, 26].map(n => <button key={n} type="button" aria-pressed={due === addDays(today, n * 7)} onClick={() => pick(addDays(today, n * 7))}>{n}주 뒤</button>)}</div>
      <label className={s.field}><span>기한</span><input type="date" value={due} min={addDays(today, 7)} onChange={e => pick(e.target.value)} /></label>
    </Form>
  </>
}

function FitQuestion({ d, today, busy, reply, go }: Props) {
  const by = changes(d, today), need = weeksNeeded(d), given = weeksGiven(d, today)
  if (!by || !need || !given) return null
  const metric = d.metric!
  return <>
    <Ask hint={`${actLabel(d)}. 한 주 ${hoursLabel(weekHours(d))}이라고 답했습니다. 기한까지 ${missingLabel(d, today)} 모자랍니다.`}>이 속도면 {need}주 걸립니다. {given}주 안에 끝내려면 무엇을 바꾸겠습니까?</Ask>
    <div className={s.options}>
      <button type="button" disabled={busy} onClick={() => reply({ due: by.due })}><b>기한</b><span>{dateLabel(by.due, today)}, {by.weeks}주로</span></button>
      <button type="button" onClick={() => go('slots')}><b>한 주 시간</b><span>{hoursLabel(weekHours(d))}에서 {hoursLabel(by.hours)}으로</span></button>
      {metric.kind === 'number'
        ? by.target !== null && <button type="button" disabled={busy} onClick={() => reply({ metric: { ...metric, to: by.target! }, resultOk: d.resultOk })}><b>목표</b><span>{num(metric.to)}{metric.unit}에서 {num(by.target)}{metric.unit}으로</span></button>
        : <button type="button" onClick={() => go('metric')}><b>결과물</b><span>더 작은 것으로</span></button>}
      <button type="button" onClick={() => go('act')}><b>어림</b><span>할 일과 걸리는 시간을 다시</span></button>
    </div>
  </>
}

export function Question(props: Props & { step: Step }) {
  const { d, all, today, busy, step, reply, go, confirm } = props
  switch (step) {
    case 'title': return <TitleQuestion value={d.title} busy={busy} submit={title => reply({ title })} />
    case 'metric': return <MetricQuestion {...props} />
    case 'result': return <>
      <Ask hint={d.metric?.name}>그것은 할 일입니까, 결과입니까?</Ask>
      <div className={s.options}>
        <button type="button" onClick={() => go('metric')}>할 일입니다. 결과를 다시 적겠습니다</button>
        <button type="button" disabled={busy} onClick={() => reply({ resultOk: true })}>결과가 맞습니다</button>
      </div>
    </>
    case 'drift': return <DriftQuestion {...props} />
    case 'act': return <ActQuestion {...props} />
    case 'slots': return <SlotsQuestion {...props} />
    case 'clash': {
      const list = clashes(d, all)
      return <>
        <Ask hint={list.map(({ slot, title }) => `${weekdays[slot.day - 1]}요일 ${parts[slot.part]}: ${title}`).join(', ')}>이미 다른 설계도가 쓰는 시간입니다. 둘 다 할 수 있습니까?</Ask>
        <div className={s.options}>
          <button type="button" onClick={() => go('slots')}>시간을 다시 고르겠습니다</button>
          <button type="button" disabled={busy} onClick={() => reply({ clashOk: true })}>둘 다 할 수 있습니다</button>
        </div>
      </>
    }
    case 'giveUp': return <GiveUpQuestion {...props} />
    case 'due': return <DueQuestion {...props} />
    case 'fit': return <FitQuestion {...props} />
    case 'ratio': {
      const ratio = usualRatio(all) ?? 1, given = weeksGiven(d, today) ?? 1
      const longer = Math.ceil(given * ratio)
      return <>
        <Ask hint={`${given}주로 잡은 일이라면 ${longer}주쯤입니다.`}>지난 설계는 보통 계획의 {times(ratio)}가 걸렸습니다. 그래도 {given}주입니까?</Ask>
        <div className={s.options}>
          <button type="button" disabled={busy} onClick={() => reply({ ratioOk: true })}>{given}주로 하겠습니다</button>
          <button type="button" disabled={busy} onClick={() => reply({ due: addDays(today, longer * 7), ratioOk: true })}>{longer}주로 늘리겠습니다</button>
        </div>
      </>
    }
    case 'confirm': return <>
      <Ask hint="확정하면 기한까지 고칠 수 없습니다. 그때까지 묻지도 않습니다.">지표, 여유, 기간이 모두 맞습니다. 이대로 확정하겠습니까?</Ask>
      <button type="button" className={s.main} disabled={busy} onClick={confirm}>설계 확정</button>
    </>
  }
}
