import type { TodayView } from '../../shared/today/today'
import { shiftDay, validDay } from './data'

/*
 * The executioner's day: clock in with locked deadlines, sittings, parking, and a verdict at clock-out.
 * The rules live in supabase/migrations/202612240004_execution_shifts.sql; applyLocal repeats them for the local trial.
 */

export type Shift = { day: string; clock_in: string; clock_out: string | null; late: boolean }
export type Charge = {
  id: string; day: string; title: string; due_at: string; status: 'locked' | 'sealed' | 'unexecuted' | 'cancelled'
  sealed_at: string | null; cancel_reason: string; resolution: 'carried' | 'dropped' | null; carried_from: string | null
}
export type Sitting = { id: string; day: string; charge_id: string; started_at: string; ends_at: string; ended_at: string | null }
export type Block = {
  id: string; day: string; charge_id: string | null; state: string; remedy: string; created_at: string
  parked_minutes: number | null; parked_until: string | null; returned_at: string | null; left_open: boolean
}
export type Idea = { id: string; day: string; body: string; created_at: string }
export type Settings = { playlist_url: string; shortcut_name: string }
export type Duty = {
  now: string; today: string; settings: Settings; shifts: Shift[]; charges: Charge[]; sittings: Sitting[]; blocks: Block[]; ideas: Idea[]
  /** Unfinished tasks of the old tracker, offered when clocking in. */
  tasks: { id: string; title: string }[]
}
export type Draft = { id: string; title: string; due: string; carried_from?: string; task_id?: string }
export type Command = 'clock_in' | 'add_charge' | 'seal' | 'unseal' | 'cancel' | 'start' | 'stop' | 'block' | 'return' | 'idea' | 'idea_done' | 'clock_out' | 'settings'
export type Payload = Record<string, unknown>

export const MAX_CHARGES = 3

const dayFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'long' })
export const dayLabel = (day: string) => dayFormat.format(new Date(`${day}T12:00:00Z`))
/** Runs the person's own iPhone shortcut with the minutes as its input. */
export const shortcutUrl = (name: string, minutes: number) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${minutes}`

const isTime = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
const isTimeOrNull = (value: unknown) => value === null || isTime(value)
export function parseDuty(value: unknown): Duty {
  const d = value as Duty
  if (!d || !isTime(d.now) || !validDay(d.today) || !d.settings || ![d.shifts, d.charges, d.sittings, d.blocks, d.ideas, d.tasks].every(Array.isArray)
    || !d.shifts.every(s => validDay(s.day) && isTime(s.clock_in) && isTimeOrNull(s.clock_out))
    || !d.charges.every(c => typeof c.id === 'string' && validDay(c.day) && typeof c.title === 'string' && isTime(c.due_at) && ['locked', 'sealed', 'unexecuted', 'cancelled'].includes(c.status))
    || !d.sittings.every(x => isTime(x.started_at) && isTime(x.ends_at) && isTimeOrNull(x.ended_at))
    || !d.blocks.every(b => typeof b.remedy === 'string' && isTime(b.created_at) && isTimeOrNull(b.parked_until) && isTimeOrNull(b.returned_at))) throw new Error('Invalid duty')
  return d
}

const MINUTE = 60000
const seoul = (ms: number) => new Date(ms + 9 * 60 * MINUTE).toISOString()
/** The working day turns at 04:00 Seoul time. */
export const workday = (ms: number) => seoul(ms - 4 * 60 * MINUTE).slice(0, 10)
export const clock = (at: string | number) => seoul(typeof at === 'number' ? at : Date.parse(at)).slice(11, 16)
/** "14:30" on a working day, as a timestamp; before 04:00 is the following calendar day. */
export const dueAt = (day: string, time: string) => new Date(`${time < '04:00' ? shiftDay(day, 1) : day}T${time}:00+09:00`).toISOString()

export function spell(minutes: number) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60
  return hours ? (rest ? `${hours}시간 ${rest}분` : `${hours}시간`) : `${rest}분`
}
/** "49:58", or "1:02:10" from an hour up. */
export function countdown(ms: number) {
  const total = Math.floor(Math.abs(ms) / 1000), hours = Math.floor(total / 3600)
  const pair = (value: number) => String(value).padStart(2, '0')
  return hours ? `${hours}:${pair(Math.floor(total / 60) % 60)}:${pair(total % 60)}` : `${pair(Math.floor(total / 60))}:${pair(total % 60)}`
}

/** Where today stands. 'forgotten': the last shift was never closed, and has to be judged first. */
export type Stage = 'off' | 'duty' | 'sitting' | 'parked' | 'judged' | 'forgotten'
export function standing(d: Duty) {
  const open = d.shifts.find(s => !s.clock_out) ?? null
  const shift = open ?? d.shifts.find(s => s.day === d.today) ?? null
  const charges = shift ? d.charges.filter(c => c.day === shift.day) : []
  const sitting = open ? d.sittings.find(x => !x.ended_at) ?? null : null
  const parked = open ? d.blocks.find(b => !b.returned_at) ?? null : null
  const stage: Stage = !shift ? 'off' : !open ? 'judged' : open.day < d.today ? 'forgotten' : parked ? 'parked' : sitting ? 'sitting' : 'duty'
  return { stage, shift, charges, sitting, parked, locked: charges.filter(c => c.status === 'locked') }
}

/** Deadlines handed over at the last verdict and not yet written on a new sheet. */
export function carriedOver(d: Duty) {
  const taken = new Set(d.charges.map(c => c.carried_from))
  return d.charges.filter(c => c.resolution === 'carried' && !taken.has(c.id))
}

/** A first guess for a deadline: 12:00, 15:00 or 18:00, whichever is still ahead, else an hour and a half from now. */
export function suggestDue(now: number, index = 0) {
  const today = workday(now)
  const ahead = ['12:00', '15:00', '18:00'].filter(time => Date.parse(dueAt(today, time)) - now >= 45 * MINUTE)
  return ahead[Math.min(index, ahead.length - 1)] ?? clock(Math.ceil((now + 90 * MINUTE) / (30 * MINUTE)) * 30 * MINUTE)
}

/** Sealed over kept deadlines (cancelled ones are listed, not counted). */
export function tally(charges: Charge[]) {
  return {
    sealed: charges.filter(c => c.status === 'sealed').length,
    total: charges.filter(c => c.status !== 'cancelled').length,
    cancelled: charges.filter(c => c.status === 'cancelled').length,
  }
}

export const mondayOf = (day: string) => shiftDay(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7))
export type Week = {
  monday: string; days: number; kept: number; sealed: number; total: number; cancelled: number; sittings: number
  parks: number; promised: number | null; actual: number | null; within: number
}
/** One week of attendance. promised/actual: average minutes a parking was meant to take and took. */
export function weekOf(d: Duty, monday: string): Week {
  const inWeek = (day: string) => day >= monday && day <= shiftDay(monday, 6)
  const shifts = d.shifts.filter(s => inWeek(s.day))
  const parks = d.blocks.filter(b => inWeek(b.day) && b.parked_minutes !== null && b.returned_at && !b.left_open)
  const away = parks.map(b => (Date.parse(b.returned_at!) - Date.parse(b.created_at)) / MINUTE)
  const mean = (values: number[]) => (values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null)
  return {
    monday, days: shifts.length, kept: shifts.filter(s => s.clock_out && !s.late).length, ...tally(d.charges.filter(c => inWeek(c.day))),
    sittings: d.sittings.filter(x => inWeek(x.day)).length, parks: parks.length, promised: mean(parks.map(b => b.parked_minutes!)), actual: mean(away),
    within: parks.filter(b => Date.parse(b.returned_at!) <= Date.parse(b.parked_until!)).length,
  }
}
/** The weekly ruling: attendance first, then the way back. */
export function ruling(week: Week) {
  if (!week.days) return { head: '기록 없음', lines: ['이 주에는 출근 기록이 없다.'] }
  const missed = week.days - week.kept
  const lines = [missed ? `출근 ${week.days}일 중 퇴근 판결 ${week.kept}일. 누락한 날은 다음 출근 때 판결하면 된다.` : `출근한 ${week.days}일 모두 퇴근 판결을 받았다.`]
  if (week.actual !== null) lines.push(week.actual <= week.promised! ? `유예 평균 ${week.promised}분, 복귀 평균 ${week.actual}분. 약속을 지켰다.` : `유예 평균 ${week.promised}분, 복귀 평균 ${week.actual}분. 돌아오는 길이 ${week.actual - week.promised!}분 길었다.`)
  if (week.parks >= 3 && week.within === week.parks && week.promised! > 5) lines.push(`다음 주에는 유예를 ${Math.max(5, week.promised! - 5)}분으로 조여 보라. 권고일 뿐이다.`)
  return { head: missed ? '근태 일부 성립' : '근태 성립', lines }
}

/** The last block, for ten minutes after coming back from it or until something is started. */
export function justBack(d: Duty, now: number) {
  const { shift } = standing(d)
  const back = d.blocks.filter(b => b.day === shift?.day && b.returned_at).at(-1)
  return back && now - Date.parse(back.returned_at!) < 10 * MINUTE && !d.sittings.some(x => x.started_at > back.returned_at!) ? back : null
}
/** What the executioner says on the screen. One line, verdict tone. */
export function speech(d: Duty, now: number) {
  const { stage, shift, charges, sitting, parked, locked } = standing(d)
  if (stage === 'forgotten') return `${shift!.day}, 퇴근 기록이 없다. 그날부터 판결한다.`
  if (stage === 'off') return carriedOver(d).length ? '넘긴 마감이 있다. 오늘의 집행장에 올려 두었다.' : '오늘의 집행장이 비어 있다. 마감을 적고 출근하라.'
  if (stage === 'judged') { const t = tally(charges); return t.total && t.sealed === t.total ? '전부 집행했다. 오늘은 끝이다. 쉬어라.' : '판결했다. 오늘은 끝이다. 쉬어라.' }
  if (stage === 'parked') {
    const over = Math.floor((now - Date.parse(parked!.parked_until!)) / MINUTE)
    if (over < 0) return '집행을 유예한다. 약속한 시간에 돌아오라.'
    const next = locked[0], left = next ? Math.ceil((Date.parse(next.due_at) - now) / MINUTE) : 0
    return `집행 유예 ${spell(parked!.parked_minutes!)}이 끝났다. ${spell(parked!.parked_minutes! + over)}째 미복귀.${next ? left > 0 ? ` ${clock(next.due_at)} 마감까지 ${spell(left)}.` : ` ${clock(next.due_at)} 마감이 지났다.` : ''} 복귀하라.`
  }
  if (stage === 'sitting') return now > Date.parse(sitting!.ends_at) ? '선고한 시간이 끝났다. 봉인하거나 다시 선고받아라.' : '집행 중이다. 이것 하나만 하라.'
  if (!locked.length) return '남은 마감이 없다. 퇴근 판결을 받아라.'
  if (charges.some(c => c.sealed_at && now - Date.parse(c.sealed_at) < 2 * MINUTE)) return `봉인했다. 남은 마감 ${locked.length}건.`
  const back = justBack(d, now)
  if (back) {
    if (!back.parked_until) return `방안이 나왔다. ‘${back.remedy}’부터 시작하라.`
    const over = Math.round((Date.parse(back.returned_at!) - Date.parse(back.parked_until)) / MINUTE)
    return over <= 0 ? `유예 안에 돌아왔다. 복귀를 인정한다. ‘${back.remedy}’부터 하라.` : `${spell(over)} 늦었지만 돌아왔다. ‘${back.remedy}’부터 하라.`
  }
  return Date.parse(locked[0].due_at) < now ? '지난 마감이 있다. 지금 시작하면 된다.' : '할 일 하나를 골라라. 시작을 선고한다.'
}

export class Refused extends Error {}
/** The same rules as change_execution_shift, on a copy in memory. Only the local trial uses it. */
export function applyLocal(d: Duty, command: Command, payload: Payload, now = Date.now()): Duty {
  const tick = new Date(now).toISOString(), today = workday(now), id = String(payload.id ?? '')
  const { shift, stage, locked } = standing({ ...d, today })
  const working = stage !== 'off' && stage !== 'judged'
  const next: Duty = { ...d, now: tick, today }
  const refuse = (ok: unknown) => { if (!ok) throw new Refused(command) }
  const patch = (match: string, change: Partial<Charge>) => { next.charges = next.charges.map(c => (c.id === match ? { ...c, ...change } : c)) }
  const endSitting = () => { next.sittings = next.sittings.map(x => (x.ended_at ? x : { ...x, ended_at: tick })) }
  const endParking = (left_open = false) => { next.blocks = next.blocks.map(b => (b.returned_at ? b : { ...b, returned_at: tick, left_open })) }
  const charge = (draft: Draft): Charge => ({ id: draft.id, day: today, title: draft.title.trim(), due_at: dueAt(today, draft.due), status: 'locked', sealed_at: null, cancel_reason: '', resolution: null, carried_from: draft.carried_from ?? null })
  const byDue = (a: Charge, b: Charge) => a.day.localeCompare(b.day) || a.due_at.localeCompare(b.due_at)
  switch (command) {
    case 'settings': next.settings = { playlist_url: String(payload.playlist_url ?? ''), shortcut_name: String(payload.shortcut_name ?? '') }; break
    case 'idea': next.ideas = [...d.ideas, { id, day: today, body: String(payload.body).trim(), created_at: tick }]; break
    case 'idea_done': next.ideas = d.ideas.filter(i => i.id !== id); break
    case 'clock_in': {
      const drafts = payload.charges as Draft[]
      refuse(stage === 'off' && drafts.length >= 1 && drafts.length <= MAX_CHARGES)
      const picked = new Set(drafts.map(x => x.carried_from))
      const pending = new Set(carriedOver(d).map(c => c.id))
      next.shifts = [...d.shifts, { day: today, clock_in: tick, clock_out: null, late: false }]
      next.charges = [...d.charges.map(c => (pending.has(c.id) && !picked.has(c.id) ? { ...c, resolution: 'dropped' as const } : c)), ...drafts.map(charge)].sort(byDue)
      next.tasks = d.tasks.filter(t => !drafts.some(x => x.task_id === t.id))
      break
    }
    case 'clock_out': {
      const resolutions = payload.resolutions as Record<string, 'carried' | 'dropped'>
      refuse(working && locked.every(c => resolutions[c.id]))
      for (const c of locked) patch(c.id, { status: 'unexecuted', resolution: resolutions[c.id] })
      endSitting(); endParking(true)
      next.shifts = d.shifts.map(s => (s.day === shift!.day ? { ...s, clock_out: tick, late: today > s.day } : s))
      break
    }
    case 'add_charge':
      refuse(working && tally(d.charges.filter(c => c.day === today)).total < MAX_CHARGES)
      next.charges = [...d.charges, charge(payload as unknown as Draft)].sort(byDue)
      break
    case 'seal': refuse(working); patch(id, { status: 'sealed', sealed_at: tick }); if (next.sittings.some(x => x.charge_id === id && !x.ended_at)) endSitting(); break
    case 'unseal': refuse(working); patch(id, { status: 'locked', sealed_at: null }); break
    case 'cancel': refuse(working && String(payload.reason ?? '').trim()); patch(id, { status: 'cancelled', cancel_reason: String(payload.reason).trim() }); if (next.sittings.some(x => x.charge_id === id && !x.ended_at)) endSitting(); break
    case 'start':
      refuse(working && locked.some(c => c.id === payload.charge_id))
      endParking(); endSitting()
      next.sittings = [...next.sittings, { id, day: today, charge_id: String(payload.charge_id), started_at: tick, ends_at: new Date(now + Number(payload.minutes) * MINUTE).toISOString(), ended_at: null }]
      break
    case 'stop': endSitting(); break
    case 'block': {
      refuse(working && stage !== 'parked')
      const minutes = payload.minutes ? Number(payload.minutes) : null
      next.blocks = [...d.blocks, {
        id, day: today, charge_id: d.sittings.filter(x => x.day === today).at(-1)?.charge_id ?? null, state: String(payload.state).trim(), remedy: String(payload.remedy).trim(), created_at: tick,
        parked_minutes: minutes, parked_until: minutes ? new Date(now + minutes * MINUTE).toISOString() : null, returned_at: minutes ? null : tick, left_open: false,
      }]
      if (minutes) endSitting()
      break
    }
    case 'return': endParking(); break
  }
  return next
}

/** The local trial: three made-up weeks, one deadline handed over from the last working day, and two old tasks. */
export function sampleDuty(now = Date.now()): Duty {
  const today = workday(now)
  const d: Duty = { now: new Date(now).toISOString(), today, settings: { playlist_url: '', shortcut_name: '' }, shifts: [], charges: [], sittings: [], blocks: [], ideas: [], tasks: [{ id: 'old-1', title: '블로그 초안 쓰기' }, { id: 'old-2', title: '연말정산 서류 모으기' }] }
  const titles = ['주간 보고 초안', '거래처 메일 회신', '기획안 검토', '회의록 정리', '견적 비교표', '시안 피드백 정리']
  const past = Array.from({ length: 24 }, (_, i) => shiftDay(today, i - 24)).filter(day => ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()))
  past.forEach((day, i) => {
    const late = i === 6
    d.shifts.push({ day, clock_in: dueAt(day, `09:${10 + (i * 7) % 40}`), clock_out: late ? dueAt(shiftDay(day, 1), '09:05') : dueAt(day, `18:${10 + (i * 11) % 45}`), late })
    for (let k = 0; k < 2 + (i % 2); k++) {
      const open = i === past.length - 1 ? k === 1 : (i + k) % 5 === 4
      d.charges.push({ id: `c${i}-${k}`, day, title: titles[(i * 2 + k) % titles.length], due_at: dueAt(day, ['12:00', '15:00', '18:00'][k]), status: open ? 'unexecuted' : 'sealed', sealed_at: open ? null : dueAt(day, ['11:40', '15:20', '17:50'][k]), cancel_reason: '', resolution: open ? (i === past.length - 1 ? 'carried' : 'dropped') : null, carried_from: null })
      d.sittings.push({ id: `s${i}-${k}`, day, charge_id: `c${i}-${k}`, started_at: dueAt(day, ['10:00', '13:30', '16:30'][k]), ends_at: dueAt(day, ['10:50', '14:20', '17:20'][k]), ended_at: dueAt(day, ['10:50', '14:20', '17:20'][k]) })
    }
    if (i % 2 === 0) {
      const actual = Math.max(12, Math.round(95 - i * 5.2)), from = Date.parse(dueAt(day, '14:20'))
      d.blocks.push({ id: `b${i}`, day, charge_id: null, state: ['구성이 안 잡힌다', '메일을 열기 싫다', '졸리다'][(i / 2) % 3], remedy: ['목차 세 줄만 쓴다', '첫 문장만 쓴다', '물 마시고 표부터 채운다'][(i / 2) % 3], created_at: new Date(from).toISOString(), parked_minutes: 15, parked_until: new Date(from + 15 * MINUTE).toISOString(), returned_at: new Date(from + actual * MINUTE).toISOString(), left_open: false })
    }
  })
  return d
}

/** The executioner's word for the main page: the one thing to do next. */
export function dutyView(d: Duty, now = Date.parse(d.now)): TodayView {
  const { stage, shift, charges, sitting, parked, locked } = standing(d)
  const go = (label: string) => ({ label, to: '/execution-tracker' })
  const count = tally(charges)
  if (stage === 'off') return { headline: '아직 출근 전이다', detail: '마감을 적고 출근하라', action: go('출근하기') }
  if (stage === 'forgotten') return { headline: '퇴근 기록이 없다', detail: `${shift!.day}부터 판결한다`, action: go('판결받기') }
  if (stage === 'judged') return { headline: shift!.late ? '늦은 판결을 마쳤다' : '근태 성립', detail: `마감 ${count.total}건 중 ${count.sealed}건 집행`, action: go('집행장 보기') }
  if (stage === 'parked') {
    const left = Date.parse(parked!.parked_until!) - now
    return { headline: left < 0 ? `유예 ${countdown(left)} 초과` : `집행 유예 ${countdown(left)} 남음`, detail: parked!.remedy, action: go('복귀하기') }
  }
  if (stage === 'sitting') return { headline: `집행 중 · ${charges.find(c => c.id === sitting!.charge_id)?.title ?? ''}`, detail: `${clock(sitting!.ends_at)}까지`, action: go('집행장 보기') }
  return locked.length ? { headline: `남은 마감 ${locked.length}건`, detail: `${clock(locked[0].due_at)} · ${locked[0].title}`, action: go('시작하기') } : { headline: '마감을 모두 봉인했다', detail: '퇴근 판결만 남았다', action: go('퇴근하기') }
}
