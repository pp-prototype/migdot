import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../../shared/Icon'
import { randomId } from '../../shared/lib/uuid'
import Seal, { Ruling } from './Seal'
import {
  MAX_CHARGES, carriedOver, clock, countdown, dayLabel, dueAt, justBack, shortcutUrl, speech, spell, standing, suggestDue, tally,
  type Block, type Charge, type Command, type Draft, type Duty, type Payload, type Settings, type Sitting,
} from './shift'
import s from './duty.module.css'

type Change = (command: Command, payload?: Payload) => Promise<boolean>
type Props = { duty: Duty; now: number; busy: boolean; change: Change }

export default function DutyDay({ duty, now, busy, change }: Props) {
  const at = standing(duty)
  const [judging, setJudging] = useState(false)
  const judge = at.stage === 'forgotten' || (judging && at.stage !== 'off' && at.stage !== 'judged')
  const over = at.parked ? now > Date.parse(at.parked.parked_until!) : false
  const back = at.stage === 'duty' ? justBack(duty, now) : null
  // On a phone the next thing to do is at the top; only a seal or a verdict keeps the eye on the sheet.
  const stage = useRef(at.stage)
  useEffect(() => {
    const before = stage.current
    stage.current = at.stage
    if (before !== at.stage && at.stage !== 'judged' && !(before === 'sitting' && at.stage === 'duty')) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [at.stage])
  return <div className={s.desk} data-stage={at.stage}>
    <section className={s.bench} aria-label="집행관">
      <Bailiff stage={at.stage} over={over} line={speech(duty, now)} />
      {!judge && back?.parked_until && back.returned_at! <= back.parked_until && <Ruling label="복귀 인정" tone="gold" fresh />}
      {!judge && at.stage === 'duty' && <>
        {at.locked.length > 0 && <Start key={at.locked[0].id} charges={at.locked} settings={duty.settings} now={now} busy={busy} change={change} />}
        <Aside busy={busy} change={change} />
      </>}
      {!judge && at.stage === 'sitting' && <Sit key={at.sitting!.id} sitting={at.sitting!} charge={at.charges.find(c => c.id === at.sitting!.charge_id)} settings={duty.settings} now={now} busy={busy} change={change} />}
      {!judge && at.stage === 'parked' && <Parked parked={at.parked!} settings={duty.settings} now={now} busy={busy} change={change} />}
      {at.stage === 'judged' && <Ideas duty={duty} busy={busy} change={change} />}
      {(at.stage === 'off' || at.stage === 'duty') && !judge && <Prepare settings={duty.settings} busy={busy} change={change} />}
    </section>
    {at.stage === 'off' ? <ClockIn duty={duty} now={now} busy={busy} change={change} />
      : <Sheet key={at.shift!.day} duty={duty} now={now} busy={busy} change={change} judge={judge} setJudging={setJudging} />}
  </div>
}

function Bailiff({ stage, over, line }: { stage: string; over: boolean; line: string }) {
  const pose = over ? 'glare' : stage === 'judged' ? 'rest' : stage === 'forgotten' ? 'question' : stage === 'sitting' ? 'breathe' : stage === 'parked' ? 'ledger-1' : 'idle'
  return <div className={s.bailiff} data-over={over || undefined}>
    <img src={`/executioner/${pose}.png`} alt="" width={112} height={112} draggable={false} />
    <p><span>집행관</span>{line}</p>
  </div>
}

/** The empty sheet: one to three deadlines, locked the moment you clock in. */
function ClockIn({ duty, now, busy, change }: Props) {
  const [rows, setRows] = useState<Draft[]>(() => {
    const carried = carriedOver(duty).slice(0, MAX_CHARGES).map((c, i): Draft => ({ id: randomId(), title: c.title, due: suggestDue(now, i), carried_from: c.id }))
    return carried.length ? carried : [{ id: randomId(), title: '', due: suggestDue(now) }]
  })
  const [problem, setProblem] = useState('')
  const set = (id: string, next: Partial<Draft>) => { setProblem(''); setRows(list => list.map(row => (row.id === id ? { ...row, ...next } : row))) }
  const add = (draft: Partial<Draft> = {}) => setRows(list => {
    const blank = list.find(row => !row.title.trim())
    if (draft.title && blank) return list.map(row => (row === blank ? { ...row, ...draft } : row))
    return list.length < MAX_CHARGES ? [...list, { id: randomId(), title: '', due: suggestDue(now, list.length), ...draft }] : list
  })
  const written = rows.filter(row => row.title.trim())
  const full = written.length >= MAX_CHARGES
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!written.length) return setProblem('마감을 하나는 적어야 출근할 수 있다.')
    const past = written.find(row => !row.due || Date.parse(dueAt(duty.today, row.due)) <= now)
    if (past) return setProblem(`‘${past.title.trim()}’의 시각이 이미 지났다. 앞으로 올 시각을 적어라.`)
    void change('clock_in', { charges: written.map(row => ({ ...row, title: row.title.trim() })) })
  }
  const tasks = duty.tasks.filter(task => !rows.some(row => row.task_id === task.id))
  return <form className={s.sheet} onSubmit={submit} aria-label="오늘의 집행장">
    <SheetHead day={duty.today} />
    <ol className={s.rows}>
      {rows.map((row, i) => <li key={row.id} className={s.draft}>
        <span className={s.article}>제{i + 1}조</span>
        <input aria-label={`마감 ${i + 1}`} value={row.title} maxLength={100} placeholder={i ? '마감 하나 더' : '오늘 반드시 끝낼 일'} onChange={event => set(row.id, { title: event.target.value })} />
        <input aria-label={`마감 ${i + 1} 시각`} type="time" value={row.due} onChange={event => set(row.id, { due: event.target.value })} />
        <button type="button" className={s.quiet} aria-label={`마감 ${i + 1} 빼기`} disabled={rows.length === 1 && !row.title} onClick={() => setRows(list => (list.length > 1 ? list.filter(x => x.id !== row.id) : [{ id: randomId(), title: '', due: suggestDue(now) }]))}><Icon name="close" /></button>
        {row.carried_from && <small>지난 판결에서 넘어옴. 빼고 출근하면 버린 것으로 적는다.</small>}
      </li>)}
    </ol>
    {rows.length < MAX_CHARGES && <button type="button" className={s.add} onClick={() => add()}><Icon name="plus" />마감 더 적기</button>}
    {tasks.length > 0 && <details className={s.old}><summary>지난 과업에서 고르기 <span>{tasks.length}</span></summary>
      <ul>{tasks.map(task => <li key={task.id}><button type="button" disabled={full} onClick={() => add({ title: task.title, task_id: task.id })}>{task.title}</button></li>)}</ul></details>}
    <div className={s.oath}>
      <p><strong>적은 것은 오늘 뺄 수 없다.</strong> 일이 취소됐을 때만 사유를 적고 지운다.</p>
      {problem && <p role="alert">{problem}</p>}
      <button className={s.ink} disabled={busy}>잠그고 출근</button>
    </div>
  </form>
}

function SheetHead({ day, shift }: { day: string; shift?: { clock_in: string; clock_out: string | null; late: boolean } }) {
  return <header className={s.head}>
    <h2>집행장</h2><p>{dayLabel(day)}</p>
    <dl><div><dt>출근</dt><dd>{shift ? clock(shift.clock_in) : '--:--'}</dd></div><div><dt>퇴근</dt><dd>{shift?.late ? '누락' : shift?.clock_out ? clock(shift.clock_out) : '--:--'}</dd></div></dl>
  </header>
}

/** The day's document: locked deadlines, their seals, and the verdict at the foot. */
function Sheet({ duty, now, busy, change, judge, setJudging }: Props & { judge: boolean; setJudging: (value: boolean) => void }) {
  const { stage, shift, charges, locked } = standing(duty)
  const [fresh, setFresh] = useState('')
  const [cancelling, setCancelling] = useState('')
  const [adding, setAdding] = useState(false)
  const [fates, setFates] = useState<Record<string, 'carried' | 'dropped'>>({})
  const known = useRef(new Set(charges.filter(c => c.status === 'sealed').map(c => c.id)))
  const list = useRef<HTMLOListElement>(null)
  // Whatever button sealed it, the seal lands on the document.
  useEffect(() => {
    const sealed = charges.filter(c => c.status === 'sealed')
    const landed = sealed.find(c => !known.current.has(c.id))
    known.current = new Set(sealed.map(c => c.id))
    if (!landed) return
    list.current?.querySelector(`[data-charge="${landed.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    queueMicrotask(() => setFresh(landed.id))
  }, [charges])
  const count = tally(charges)
  const open = stage !== 'judged'
  const late = stage === 'forgotten'
  const [wasOpen] = useState(open)
  return <section className={s.sheet} aria-label="오늘의 집행장">
    <SheetHead day={shift!.day} shift={shift!} />
    <ol className={s.rows} ref={list} data-struck={fresh || undefined} key={fresh}>
      {charges.map((c, i) => <li key={c.id} className={s.charge} data-charge={c.id} data-status={c.status} data-late={c.status === 'locked' && Date.parse(c.due_at) < now || undefined}>
        <span className={s.article}>제{i + 1}조</span>
        <div>
          <h3>{c.title}</h3>
          <p>{fact(c, now)}</p>
          {open && cancelling === c.id ? <Cancel close={() => setCancelling('')} busy={busy} submit={reason => change('cancel', { id: c.id, reason })} />
            : judge && c.status === 'locked' ? <div className={s.fate} role="group" aria-label={`${c.title} 처분`}>
              {(['carried', 'dropped'] as const).map(fate => <button key={fate} type="button" aria-pressed={(fates[c.id] ?? 'carried') === fate} onClick={() => setFates({ ...fates, [c.id]: fate })}>{fate === 'carried' ? '다음 출근으로 넘긴다' : '버린다'}</button>)}
              {late && <button type="button" onClick={() => void change('seal', { id: c.id })} disabled={busy}>끝냈다. 봉인</button>}
            </div>
              : open && c.status === 'locked' ? <div className={s.tools}><button type="button" onClick={() => void change('seal', { id: c.id })} disabled={busy}>봉인</button><button type="button" onClick={() => setCancelling(c.id)} disabled={busy}>취소 신고</button></div>
                : open && c.status === 'sealed' ? <div className={s.tools}><button type="button" onClick={() => void change('unseal', { id: c.id })} disabled={busy}>봉인 풀기</button></div> : null}
        </div>
        {c.status === 'sealed' ? <Seal fresh={fresh === c.id} time={clock(c.sealed_at!)} /> : <span className={s.slot} aria-hidden="true">{c.status === 'unexecuted' ? '미집행' : c.status === 'cancelled' ? '취소' : ''}</span>}
      </li>)}
    </ol>
    {open && !judge && count.total < MAX_CHARGES && (adding ? <AddCharge now={now} today={duty.today} busy={busy} close={() => setAdding(false)} submit={payload => change('add_charge', payload)} />
      : <button type="button" className={s.add} onClick={() => setAdding(true)}><Icon name="plus" />마감 더 적기</button>)}
    <footer className={s.verdict}>
      {!open ? <><Ruling label={shift!.late ? '늦은 판결' : '근태 성립'} fresh={wasOpen} /><p>마감 {count.total}건 중 {count.sealed}건 집행{count.cancelled ? `, 취소 ${count.cancelled}건` : ''}. {shift!.late ? '퇴근을 찍지 않은 날이다. 다음에는 그날 찍어라.' : '출근과 퇴근을 모두 찍었다.'}</p></>
        : judge ? <>
          <p>{locked.length ? `미집행 ${locked.length}건을 처분하고 판결받아라.` : '남은 마감이 없다.'}</p>
          <div className={s.pair}><button type="button" className={s.ink} disabled={busy} onClick={async () => { if (await change('clock_out', { day: shift!.day, resolutions: Object.fromEntries(locked.map(c => [c.id, fates[c.id] ?? 'carried'])) })) setJudging(false) }}>{late ? '그날을 판결하고 닫기' : '판결받고 퇴근'}</button>
            {!late && <button type="button" className={s.quiet} onClick={() => setJudging(false)}>아직 일한다</button>}</div>
        </> : <><p>집행 {count.sealed} / {count.total}</p><button type="button" className={s.ink} disabled={busy} onClick={() => setJudging(true)}>퇴근</button></>}
    </footer>
  </section>
}

function fact(c: Charge, now: number) {
  if (c.status === 'sealed') return `${clock(c.sealed_at!)} 봉인. 마감 ${clock(c.due_at)}`
  if (c.status === 'cancelled') return `취소 사유: ${c.cancel_reason}`
  if (c.status === 'unexecuted') return c.resolution === 'carried' ? '다음 출근으로 넘김' : '버림'
  const left = Math.ceil((Date.parse(c.due_at) - now) / 60000)
  return left > 0 ? `마감 ${clock(c.due_at)}, ${spell(left)} 남음` : `마감 ${clock(c.due_at)}, ${spell(-left)} 지남`
}

function Cancel({ close, busy, submit }: { close: () => void; busy: boolean; submit: (reason: string) => Promise<boolean> }) {
  const [reason, setReason] = useState('')
  return <form className={s.inline} onSubmit={async event => { event.preventDefault(); if (reason.trim() && await submit(reason.trim())) close() }}>
    <label>취소 사유 (주간 판결에 남는다)<input autoFocus required maxLength={200} value={reason} onChange={event => setReason(event.target.value)} placeholder="예: 회의가 다음 주로 밀림" /></label>
    <div className={s.tools}><button disabled={busy || !reason.trim()}>사유 적고 취소</button><button type="button" onClick={close}>그만두기</button></div>
  </form>
}

function AddCharge({ now, today, busy, close, submit }: { now: number; today: string; busy: boolean; close: () => void; submit: (payload: Payload) => Promise<boolean> }) {
  const [id] = useState(randomId)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(() => suggestDue(now, 1))
  const past = !due || Date.parse(dueAt(today, due)) <= now
  return <form className={`${s.inline} ${s.addForm}`} onSubmit={async event => { event.preventDefault(); if (title.trim() && !past && await submit({ id, title: title.trim(), due })) close() }}>
    <label>더할 마감<input autoFocus required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label>시각<input type="time" required value={due} onChange={event => setDue(event.target.value)} /></label>
    <p>{past ? '이미 지난 시각이다.' : '더한 것도 오늘 뺄 수 없다.'}</p>
    <div className={s.tools}><button disabled={busy || !title.trim() || past}>잠그기</button><button type="button" onClick={close}>그만두기</button></div>
  </form>
}

function Minutes({ label, options, value, onChange }: { label: string; options: number[]; value: number; onChange: (value: number) => void }) {
  return <div className={s.minutes} role="group" aria-label={label}>{options.map(option => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{option}분</button>)}</div>
}

/** The start ritual: one deadline, one length, and the playlist that was chosen beforehand. */
function Start({ charges, settings, now, busy, change }: { charges: Charge[]; settings: Settings; now: number; busy: boolean; change: Change }) {
  const [picked, setPicked] = useState(charges[0].id)
  const [minutes, setMinutes] = useState(50)
  const charge = charges.find(c => c.id === picked) ?? charges[0]
  function start() {
    // Inside the click, or the browser blocks the tab.
    if (settings.playlist_url) window.open(settings.playlist_url, 'executioner-playlist', 'noopener')
    void change('start', { id: randomId(), charge_id: charge.id, minutes })
  }
  return <div className={s.panel}>
    {charges.length > 1 && <div className={s.pick} role="radiogroup" aria-label="지금 할 일">{charges.map(c => <label key={c.id}><input type="radio" name="charge" checked={c.id === charge.id} onChange={() => setPicked(c.id)} /><span>{c.title}</span><time>{clock(c.due_at)}</time></label>)}</div>}
    <Minutes label="집행 시간" options={[25, 50, 90]} value={minutes} onChange={setMinutes} />
    <button type="button" className={s.gold} disabled={busy} onClick={start}>시작 선고</button>
    <p className={s.hint}>{clock(now + minutes * 60000)}에 끝난다. {settings.playlist_url ? '정해 둔 플레이리스트를 함께 켠다. ' : ''}폰은 방해 금지로 두고, MIG DOT 알림만 허용하라.</p>
  </div>
}

function Sit({ sitting, charge, settings, now, busy, change }: { sitting: Sitting; charge?: Charge; settings: Settings; now: number; busy: boolean; change: Change }) {
  const [stuck, setStuck] = useState(false)
  const left = Date.parse(sitting.ends_at) - now
  const share = Math.min(1, Math.max(0, 1 - left / (Date.parse(sitting.ends_at) - Date.parse(sitting.started_at))))
  return <div className={s.panel}>
    <h2 className={s.doing}>{charge?.title}</h2>
    <p className={s.clock} data-over={left < 0 || undefined} role="timer" aria-label={left < 0 ? '초과한 시간' : '남은 시간'}>{left < 0 && '+'}{countdown(left)}</p>
    <div className={s.fuse} aria-hidden="true"><span style={{ transform: `scaleX(${1 - share})` }} /></div>
    {stuck ? <Stuck settings={settings} busy={busy} change={change} close={() => setStuck(false)} /> : <>
      <button type="button" className={s.gold} disabled={busy || !charge} onClick={() => void change('seal', { id: charge!.id })}>끝냈다. 봉인</button>
      <div className={s.pair}><button type="button" className={s.dark} disabled={busy} onClick={() => setStuck(true)}>막혔다</button><button type="button" className={s.dark} disabled={busy} onClick={() => void change('stop', { id: sitting.id })}>멈춘다</button></div>
      <IdeaLine busy={busy} change={change} />
    </>}
  </div>
}

/** The window for being stuck: what is wrong, one way out, then back or a parking with a promised length. */
function Stuck({ settings, busy, change, close }: { settings: Settings; busy: boolean; change: Change; close: () => void }) {
  const [id] = useState(randomId)
  const [state, setState] = useState('')
  const [remedy, setRemedy] = useState('')
  const [minutes, setMinutes] = useState(10)
  const ready = state.trim() && remedy.trim() && !busy
  const send = async (parked: number | null) => { if (await change('block', { id, state: state.trim(), remedy: remedy.trim(), minutes: parked })) close() }
  return <form className={s.stuck} onSubmit={event => { event.preventDefault(); if (ready) void send(null) }} aria-label="막힘 창구">
    <label>지금 상태 한 줄<input autoFocus maxLength={200} value={state} onChange={event => setState(event.target.value)} placeholder="예: 구성이 안 잡힌다" /></label>
    <label>떠오르는 방안 한 줄<input maxLength={200} value={remedy} onChange={event => setRemedy(event.target.value)} placeholder="예: 목차 세 줄만 쓴다" /></label>
    <button className={s.gold} disabled={!ready}>그 방안으로 복귀</button>
    <Minutes label="유예 시간" options={[5, 10, 15, 30]} value={minutes} onChange={setMinutes} />
    <button type="button" className={s.dark} disabled={!ready} onClick={() => void send(minutes)}>{minutes}분 집행 유예</button>
    <p className={s.hint}>{ready ? `유예가 끝나면 폰으로 부른다.${settings.shortcut_name ? '' : ' 무음에도 울리게 하려면 집행 준비에서 단축어를 정하라.'}` : '두 줄을 적으면 고를 수 있다.'}</p>
    <button type="button" className={s.quiet} onClick={close}>막히지 않았다</button>
  </form>
}

function Parked({ parked, settings, now, busy, change }: { parked: Block; settings: Settings; now: number; busy: boolean; change: Change }) {
  const left = Date.parse(parked.parked_until!) - now
  return <div className={s.panel} data-over={left < 0 || undefined}>
    <h2 className={s.doing}>{left < 0 ? '유예 초과' : '집행 유예'}</h2>
    <p className={s.clock} data-over={left < 0 || undefined} role="timer" aria-label={left < 0 ? '초과한 시간' : '남은 유예'}>{left < 0 && '+'}{countdown(left)}</p>
    <p className={s.remedy}><span>돌아와서 할 일</span>{parked.remedy}</p>
    <button type="button" className={s.gold} disabled={busy} onClick={() => void change('return', { id: parked.id })}>복귀한다</button>
    {settings.shortcut_name && left > 60000 && <a className={s.dark} href={shortcutUrl(settings.shortcut_name, Math.ceil(left / 60000))}>아이폰 타이머 걸기</a>}
    <IdeaLine busy={busy} change={change} />
  </div>
}

/** An idea that came up: one line, out of the way until the day is judged. */
function IdeaLine({ busy, change }: { busy: boolean; change: Change }) {
  const [body, setBody] = useState('')
  const [kept, setKept] = useState(false)
  return <form className={s.idea} onSubmit={async event => { event.preventDefault(); if (body.trim() && await change('idea', { id: randomId(), body: body.trim() })) { setBody(''); setKept(true) } }}>
    <input aria-label="떠오른 것 한 줄" maxLength={200} value={body} onChange={event => { setBody(event.target.value); setKept(false) }} placeholder="떠오른 것은 여기 세워 둔다" />
    <button disabled={busy || !body.trim()}>세워 두기</button>
    <p role="status">{kept && '세워 두었다. 퇴근한 뒤에 본다.'}</p>
  </form>
}

function Aside({ busy, change }: { busy: boolean; change: Change }) {
  return <div className={s.panel}><IdeaLine busy={busy} change={change} /></div>
}

function Ideas({ duty, busy, change }: { duty: Duty; busy: boolean; change: Change }) {
  if (!duty.ideas.length) return null
  return <div className={s.panel}><h2 className={s.doing}>세워 둔 것 {duty.ideas.length}</h2>
    <ul className={s.ideas}>{duty.ideas.map(idea => <li key={idea.id}><span>{idea.body}</span><button type="button" disabled={busy} onClick={() => void change('idea_done', { id: idea.id })}>치우기</button></li>)}</ul></div>
}

function Prepare({ settings, busy, change }: { settings: Settings; busy: boolean; change: Change }) {
  const [playlist, setPlaylist] = useState(settings.playlist_url)
  const [shortcut, setShortcut] = useState(settings.shortcut_name)
  const [saved, setSaved] = useState(false)
  const wrong = playlist.trim() !== '' && !/^https:\/\/\S+$/.test(playlist.trim())
  return <details className={s.prepare}><summary>집행 준비</summary>
    <form onSubmit={async event => { event.preventDefault(); if (!wrong) setSaved(await change('settings', { playlist_url: playlist.trim(), shortcut_name: shortcut.trim() })) }}>
      <label>플레이리스트 주소<input inputMode="url" maxLength={500} value={playlist} onChange={event => { setPlaylist(event.target.value); setSaved(false) }} placeholder="https://" /></label>
      {wrong && <p role="alert">https://로 시작하는 주소여야 한다.</p>}
      <label>아이폰 단축어 이름<input maxLength={60} value={shortcut} onChange={event => { setShortcut(event.target.value); setSaved(false) }} placeholder="예: 집행 유예" /></label>
      <p className={s.hint}>단축어 앱에서 ‘단축어 입력’을 분으로 받아 ‘타이머 시작’을 하는 단축어를 만들고, 그 이름을 적는다.</p>
      <button className={s.dark} disabled={busy || wrong}>저장</button><p role="status" className={s.hint}>{saved && '저장했다.'}</p>
    </form>
  </details>
}
