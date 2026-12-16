import { addDays, type Day, type Destination, type Workspace } from './model'
import { practice } from './log'
import { pendingReturns } from './returns'
import { trendOf } from './trend'

export type SeaState = 'cruising' | 'choppy' | 'returning' | 'waiting'
export type SeaStatus = { state: SeaState; title: string; detail: string }

/** Below this many logged promises in seven days the state is not judged. */
export const MIN_LOGGED = 3
/** Share of logged promises kept that reads as cruising. A product default, not a score to beat. */
export const CRUISE_RATE = 0.6

/**
 * 항해 상태: read from the user's own promises and returns, never from the scale.
 * A heavier week alone never turns cruising into anything else.
 */
export function seaStatus(ws: Workspace, today: Day): SeaStatus {
  const back = pendingReturns(ws)
  if (back.length) return { state: 'returning', title: '항로 복귀 중', detail: back.at(-1)!.nextAction || '다음 행동 하나를 정해 두었어요' }
  const p = practice(ws, addDays(today, -6), today)
  if (p.recorded < MIN_LOGGED) return { state: 'waiting', title: '기록을 기다려요', detail: `최근 7일 일지 기록이 ${p.recorded}개라 판단을 미룹니다` }
  const kept = Math.round((p.rate ?? 0) * 100)
  if ((p.rate ?? 0) >= CRUISE_RATE) return { state: 'cruising', title: '순항 중', detail: `최근 7일 기록한 약속의 ${kept}%를 지켰어요` }
  return { state: 'choppy', title: '물결이 있어요', detail: `최근 7일 ${kept}% · 괜찮아요, 작은 약속 하나부터 다시` }
}

export function setDestination(ws: Workspace, input: Destination): Workspace {
  const title = input.title.trim()
  if (!title) throw new Error('목적지를 적어 주세요.')
  if (input.targetKg !== null && (!Number.isFinite(input.targetKg) || input.targetKg < 20 || input.targetKg > 400)) throw new Error('목표 체중은 20~400kg 사이로 적어 주세요.')
  return { ...ws, settings: { ...ws.settings, destination: { title, targetKg: input.targetKg, note: input.note.trim() } } }
}

/** Share of the way from the baseline to the destination weight, 0–1; null without a target or enough data. */
export function destinationProgress(ws: Workspace, today: Day): number | null {
  const target = ws.settings.destination?.targetKg ?? null
  const trend = trendOf(ws, today)
  if (target === null || trend.baseline === null || trend.current.avg === null || trend.baseline === target) return null
  return Math.min(1, Math.max(0, (trend.baseline - trend.current.avg) / (trend.baseline - target)))
}
