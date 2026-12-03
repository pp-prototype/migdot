import { sampleDay, shiftDay, tasks, type Task } from './data'
import { DEFAULT_LIMIT, type DayRecord, type Verdict } from './verdicts'

import type { TaskSession } from './taskSession'

export type Mission = Task & TaskSession & {
  nextAction: string; originalDate: string; reason?: string
  /** Day the task was written down; used to age roster entries. */
  createdOn?: string
  /** Number of retrials already judged. */
  reviews?: number
  closedAs?: 'pardoned' | 'split'
}
export type Journal = {
  tasks: Mission[]
  activeId: string | null
  closed: boolean
  reflection: string
  tomorrow: string
  judgedOn: string | null
  limit: number
  overReason: string
  verdicts: { taskId: string; title: string; verdict: Verdict }[]
  history: DayRecord[]
}
// Synthetic preview fixtures: two retrials, two roster entries and one scheduled task.
const extra: Mission[] = [
  { id: 'draft', title: '블로그 초안 쓰기', date: shiftDay(sampleDay, -1), originalDate: shiftDay(sampleDay, -9), createdOn: shiftDay(sampleDay, -9), reviews: 3, nextAction: '', done: false },
  { id: 'tax', title: '연말정산 서류 모으기', date: '', originalDate: '', createdOn: shiftDay(sampleDay, -16), nextAction: '', done: false },
  { id: 'dentist', title: '치과 예약 전화하기', date: '', originalDate: '', createdOn: shiftDay(sampleDay, -2), nextAction: '', done: false },
  { id: 'trip', title: '다음 달 여행 숙소 알아보기', date: shiftDay(sampleDay, 4), originalDate: shiftDay(sampleDay, 4), createdOn: shiftDay(sampleDay, -5), nextAction: '', done: false },
]
const history: DayRecord[] = [[1, 3, 1], [2, 3, 2], [3, 2, 2], [4, 4, 2], [5, 3, 3], [6, 2, 1]]
  .map(([offset, sentenced, done]) => ({ day: shiftDay(sampleDay, -offset), sentenced, done }))

export function createJournal(): Journal {
  return {
    tasks: [...tasks.map(task => ({ ...task, originalDate: task.date, createdOn: task.date, nextAction: task.id === 'plan' ? '문서를 열고 목차 세 가지를 적기' : task.id === 'review' ? '가장 최근 변경 한 가지부터 확인하기' : '' })), ...extra],
    activeId: null, closed: false, reflection: '', tomorrow: '',
    judgedOn: null, limit: DEFAULT_LIMIT, overReason: '', verdicts: [], history,
  }
}
