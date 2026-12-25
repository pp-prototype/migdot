/*
 * Builds the "today" push notifications from what the sender read for one user.
 * Imports only drill.ts beside it: the Edge Function (Deno) and the Playwright tests (Node) both load this file.
 * Goal Keeper's due reviews and Meta Wallet's daily money repeat the app's own rules
 * (goal-keeper/rules.ts todayReviews, meta-wallet/forecast.ts project); tests/today-push.spec.ts
 * runs both on the same data, so a change on one side fails there.
 */
import { judge, leftToday, missedRun, readTraining, returnCall } from './drill.ts'

export const pushKinds = ['morning', 'goal-review', 'tasks', 'wallet-evening', 'routines', 'postit-stall', 'drill-evening', 'drill-return'] as const
export type PushKind = typeof pushKinds[number]

/** Apps whose data the notices read; the claim says which of them the user may open. */
export type PushModule = 'execution-tracker' | 'goal-keeper' | 'meta-wallet'

export type PushContext = {
  modules: string[]
  /** Today's deadlines that are locked and not sealed yet. */
  openTasks: number
  /** Active routines without a check today. */
  routinesLeft: number
  /** Stored Goal Keeper and Meta Wallet workspaces, or null when the user has none. */
  keeper: unknown
  wallet: unknown
  /** Post-it Learner topics that stalled and were not told yet, claimed by claim_learning_stalls (only for 'postit-stall'). */
  stalls?: Stall[]
  /** The hangjeok logbook's training record, from drill_context (only for the 'drill-' kinds). */
  training?: unknown
}

/** A topic with no post-it for 14+ Seoul days. last_heading is '' when the board has no post-it. */
export type Stall = { topic_id: string; name: string; last_heading: string; last_day: string }

/** What the service worker shows. `app` picks the icon; `path` is where a tap opens. */
export type Notice = { app: string; title: string; body: string; path: string; tag: string }

type Goal = { id: string; title: string; state: string; reviewDay: number | null; activatedAt: string | null; start: string }
type Review = { goalId: string; at: string }
type Event = { id: string; date: string; category: string; amount: number; settledOn?: string }
type Spend = { amount: number | null; note?: string }

const DAY_MS = 86_400_000
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`)
const addDays = (day: string, n: number) => new Date(toMs(day) + n * DAY_MS).toISOString().slice(0, 10)
const weekdayOf = (day: string) => ((new Date(toMs(day)).getUTCDay() + 6) % 7) + 1
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null)
const list = <T>(value: unknown): T[] => (Array.isArray(value) ? value as T[] : [])
const won = new Intl.NumberFormat('ko-KR')
const money = (amount: number) => `${won.format(amount)}원`
/** 을/를 after a word, by its last Hangul syllable's final consonant. */
const objectParticle = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를'
}
const clip = (text: string, size = 40) => (text.length > size ? `${text.slice(0, size - 1)}…` : text)

/** Active goals due for review today, most urgent first (goal-keeper/rules.ts todayReviews). */
export function dueReviews(keeper: unknown, today: string): { id: string; title: string }[] {
  const ws = record(keeper)
  if (!ws) return []
  const goals = list<Goal>(ws.goals)
  const reviews = list<Review>(ws.reviews)
  const lastScheduled = (goal: Goal) => (goal.reviewDay ? addDays(today, -((weekdayOf(today) - goal.reviewDay + 7) % 7)) : null)
  const since = (goal: Goal) => {
    const own = reviews.filter(review => review.goalId === goal.id).map(review => review.at).sort()
    const from = own[own.length - 1] ?? goal.activatedAt ?? goal.start
    return Math.round((toMs(today) - toMs(from)) / DAY_MS)
  }
  const due = goals.filter(goal => {
    const scheduled = goal.state === 'active' ? lastScheduled(goal) : null
    if (!scheduled || (goal.activatedAt && scheduled < goal.activatedAt)) return false
    return !reviews.some(review => review.goalId === goal.id && review.at >= scheduled)
  })
  const rank = (goal: Goal) => (since(goal) >= 14 ? 0 : lastScheduled(goal)! < today ? 1 : 2)
  return due
    .sort((a, b) => rank(a) - rank(b) || lastScheduled(a)!.localeCompare(lastScheduled(b)!))
    .map(goal => ({ id: goal.id, title: goal.title }))
}

/** Living money per day (meta-wallet/forecast.ts project().daily), or null before balance and period are set. */
export function walletDaily(wallet: unknown, today: string): number | null {
  const plan = record(record(wallet)?.plan)
  if (!plan || typeof plan.balance !== 'number' || typeof plan.horizon !== 'string') return null
  const pending = list<Event>(plan.events)
    .filter(item => !item.settledOn)
    .filter(item => item.date >= today || ['상환', '고정비', '특수비', '필수 지출'].includes(item.category))
    .map(item => ({ ...item, cashDate: item.date < today ? today : item.date }))
    .sort((a, b) => a.cashDate.localeCompare(b.cashDate) || Number(b.category === '수입') - Number(a.category === '수입'))
  let balance = plan.balance
  let minimum = balance
  pending.forEach((item, index) => {
    balance += item.category === '수입' ? item.amount : -item.amount
    if (pending[index + 1]?.cashDate !== item.cashDate) minimum = Math.min(minimum, balance)
  })
  const days = (Date.parse(plan.horizon) - Date.parse(today)) / DAY_MS
  return days > 0 ? Math.floor(Math.max(0, minimum) / days) : null
}

/** Today's written spends (meta-wallet/journal.ts normalizeJournal + dayTotal): priced items and their sum. */
export function walletSpent(wallet: unknown, today: string): { count: number; amount: number } {
  const day = record(record(record(wallet)?.journal)?.[today])
  if (!day) return { count: 0, amount: 0 }
  const items: Spend[] = 'items' in day ? list<Spend>(day.items) : [day as Spend]
  const priced = items.filter(item => typeof item.amount === 'number')
  return { count: priced.length, amount: priced.reduce((total, item) => total + (item.amount ?? 0), 0) }
}

const leftLabel = (left: number) => (left >= 0 ? `${money(left)} 남았어요` : `${money(-left)} 넘었어요`)

/**
 * The quiet memo's line (service card, item 6): the last scene, no nudging.
 * 『포케로그』 마지막 포스트잇은 12일 전이에요. ‘보스 전에 회복 아이템 남겨 두기’
 */
export function stallLine(stall: Stall, today: string, others = 0) {
  const days = Math.round((toMs(today) - toMs(stall.last_day)) / DAY_MS)
  const name = `『${clip(stall.name, 30)}』`
  const scene = stall.last_heading
    ? `${name} 마지막 포스트잇은 ${days}일 전이에요. ‘${clip(stall.last_heading)}’`
    : `${name} 보드는 ${days}일째 비어 있어요.`
  return others > 0 ? `${scene} 멈춘 보드가 ${others}개 더 있어요.` : scene
}

/** One row of claim_execution_shift_batch (202612240004_execution_shifts.sql). */
export type ShiftCall = {
  owner_id: string; kind: 'park' | 'sitting' | 'due'; ref: string; title: string
  parked_minutes: number | null; over_minutes: number | null; due_title: string | null; due_minutes: number | null
}
const spell = (minutes: number) => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60
  return hours ? (rest ? `${hours}시간 ${rest}분` : `${hours}시간`) : `${rest}분`
}
/** What the executioner says on the phone (service card, item 6). The longer the absence, the harder the line. */
export function shiftNotice(call: ShiftCall): Notice {
  const base = { app: 'execution-tracker', path: '/execution-tracker' }
  const name = `‘${clip(call.title)}’`
  if (call.kind === 'due') return { ...base, title: `마감 ${spell(call.due_minutes ?? 0)} 전, 미착수`, body: `${name}. 아직 시작 선고가 없다. 지금 시작하라.`, tag: `due-${call.ref}` }
  if (call.kind === 'sitting') return { ...base, title: '선고한 시간이 끝났다', body: `${name}. 끝냈으면 봉인하고, 남았으면 다시 선고받아라.`, tag: `sitting-${call.ref}` }
  const over = call.over_minutes ?? 0, parked = call.parked_minutes ?? 0
  const due = call.due_title === null || call.due_minutes === null ? ''
    : call.due_minutes > 0 ? ` ‘${clip(call.due_title, 24)}’ 마감까지 ${spell(call.due_minutes)}.` : ` ‘${clip(call.due_title, 24)}’ 마감이 지났다.`
  // A new tag each time: replacing a notice under the same tag may stay silent.
  const tag = `park-${call.ref}-${over}`
  if (over < 5) return { ...base, title: `집행 유예 ${spell(parked)}이 끝났다`, body: `복귀하라. 다음 행동은 ${name}.${due}`, tag }
  const away = `${spell(parked + over)}째 미복귀.`
  if (over < 15) return { ...base, title: `유예 ${spell(over)} 초과`, body: `${away}${due} 복귀하라.`, tag }
  if (over < 120) return { ...base, title: `${spell(over)} 초과. 집행관이 찾아왔다`, body: `${away}${due} ${name}부터 하면 된다. 지금 복귀하라.`, tag }
  return { ...base, title: '마지막 통보', body: `${away} 더는 부르지 않는다. 돌아오면 거기서부터 잇는다.`, tag }
}

/**
 * 1일 1극기 calls only when the day is slipping: an evening with the floor still open, the morning after a missed or planned day.
 * After three missed days in a row it stops calling (docs/meetings/2026-12-24-hangjeok-r5.md).
 */
export const DRILL_CALLS = 3
export function drillNotice(kind: 'drill-evening' | 'drill-return', training: unknown, today: string): Notice | null {
  const t = readTraining({ training })
  if (!t || judge(t, today, today) !== 'open') return null
  const run = missedRun(t, today)
  const left = leftToday(t, today).join(', ')
  if (!left) return null
  const base = { app: 'hangjeok', path: '/hangjeok', tag: `${kind}-${today}` }
  if (kind === 'drill-evening') {
    if (run >= DRILL_CALLS || t.planned.some(p => p.day === today)) return null
    return { ...base, title: '아직 오늘이다', body: `${left}. 이것만 하면 오늘은 완료다.` }
  }
  const back = returnCall(t, today)
  if (!back || run > DRILL_CALLS) return null
  if (back.from === 'planned') return { ...base, title: '오늘 복귀한다', body: `${clip(back.title)}, 끝났다. 오늘 바닥은 ${left}.` }
  if (run === DRILL_CALLS) return { ...base, title: '더는 부르지 않는다', body: `돌아오면 그날부터다. 바닥은 그대로다: ${left}.` }
  return { ...base, title: '오늘 복귀한다', body: `벌충은 없다. 오늘 바닥만 한다: ${left}.` }
}

/** The notice for one kind, or null when there is nothing to say. */
export function noticeFor(kind: PushKind, context: PushContext, today: string): Notice | null {
  const can = (module: PushModule) => context.modules.includes(module)
  const tag = `${kind}-${today}`
  if (kind === 'tasks') {
    if (!can('execution-tracker') || context.openTasks <= 0) return null
    return { app: 'execution-tracker', title: '익스큐셔너 · 봉인 전 마감', body: `봉인하지 않은 마감 ${context.openTasks}건. 봉인하거나 퇴근 판결을 받아라.`, path: '/execution-tracker', tag }
  }
  // Habit Ninja is retired (docs/meetings/2026-12-23-retire-habit-ninja-resolve-launch.md): its routine notice stays silent.
  if (kind === 'routines') return null
  if (kind === 'drill-evening' || kind === 'drill-return') return drillNotice(kind, context.training, today)
  if (kind === 'goal-review') {
    const due = can('goal-keeper') ? dueReviews(context.keeper, today) : []
    if (!due.length) return null
    const title = clip(due[0].title)
    return {
      app: 'goal-keeper', title: '골. 키퍼 · 오늘 점검',
      body: `‘${title}’${objectParticle(title)} 점검할 차례예요.${due.length > 1 ? ` 점검할 Objective가 ${due.length - 1}개 더 있어요.` : ''}`,
      path: `/goal-keeper/review/${encodeURIComponent(due[0].id)}`, tag,
    }
  }
  if (kind === 'wallet-evening') {
    if (!can('meta-wallet')) return null
    const daily = walletDaily(context.wallet, today)
    const spent = walletSpent(context.wallet, today)
    const written = spent.count ? `오늘 ${spent.count}건 기록` : '아직 기록 전'
    if (daily === null && spent.count) return null
    return {
      app: 'meta-wallet', title: '메타 월렛 · 오늘 지출 기록',
      body: daily === null ? '오늘 쓴 돈을 기록해 두세요.' : `${written} · ${leftLabel(daily - spent.amount)}`,
      path: '/meta-wallet?go=add', tag,
    }
  }
  if (kind === 'postit-stall') {
    const stalls = [...(context.stalls ?? [])].sort((a, b) => b.last_day.localeCompare(a.last_day))
    if (!stalls.length) return null
    return { app: 'post-it-learner', title: '포스트잇 러너 · 멈춘 보드', body: stallLine(stalls[0], today, stalls.length - 1), path: `/post-it-learner/topics/${stalls[0].topic_id}`, tag }
  }
  // Morning: one line per app with something for today.
  const parts: string[] = []
  if (can('execution-tracker') && context.openTasks > 0) parts.push(`마감 ${context.openTasks}건`)
  const due = can('goal-keeper') ? dueReviews(context.keeper, today) : []
  if (due.length) parts.push(`점검 ‘${clip(due[0].title, 20)}’${due.length > 1 ? ` 외 ${due.length - 1}개` : ''}`)
  const daily = can('meta-wallet') ? walletDaily(context.wallet, today) : null
  if (daily !== null) parts.push(`생활비 ${money(daily)}`)
  if (!parts.length) return null
  return { app: 'mig-dot', title: 'MIG DOT · 오늘 할 일', body: parts.join(' · '), path: '/', tag }
}
