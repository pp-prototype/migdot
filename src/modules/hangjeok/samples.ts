import { addDays, emptyWorkspace, type Day, type LogStatus, type Measurement, type Workspace } from './model'
import { noCriteria } from './voyage'

/* Fixed numbers so the local preview and its tests always look the same. Days without a weight stay empty. */
const weights: (number | null)[] = [
  102.4, null, 102.1, 102.3, null, 101.9, 102.0,
  101.6, 101.8, null, 101.2, 101.5, null, 101.0,
  101.3, 100.8, null, 100.9, 100.6, null, 100.7,
]
const ruleIds = ['meal', 'main', 'snack', 'workout']
/** Status per rule for each past day; '' is an unlogged day. */
const pattern: Record<string, string> = { meal: 'ccpc-cc', main: 'cc-cccc', snack: 'cnc-cpc', workout: 'cxc-c-c' }
const codes: Record<string, LogStatus> = { c: 'completed', p: 'partial', n: 'not_applicable', x: 'not_completed' }

export function sampleWorkspace(today: Day): Workspace {
  const start = addDays(today, -(weights.length - 1))
  const measurements: Measurement[] = []
  weights.forEach((weightKg, i) => {
    if (weightKg !== null) measurements.push({ id: `sample-m${i}`, day: addDays(start, i), time: '07:20', weightKg, source: 'scale', conditions: '아침 공복', representative: false })
  })
  const logs: Workspace['logs'] = []
  for (let back = 1; back <= 14; back++) {
    const day = addDays(today, -back)
    for (const id of ruleIds) {
      const code = pattern[id][back % 7]
      if (codes[code] && !(id === 'workout' && back % 7 === 3)) logs.push({ ruleId: `sample-${id}`, day, status: codes[code] })
    }
  }
  logs.push({ ruleId: 'sample-meal', day: today, status: 'completed' })
  const base = emptyWorkspace()
  return {
    ...base,
    settings: { ...base.settings, onboarded: true, reviewDay: 7, constraints: '단백질 섭취량은 진료 때 받은 기준을 따름',
      destination: { title: '가벼워진 일상', targetKg: 90, note: '숨차지 않게 계단 오르기' } },
    purpose: { content: '가벼운 몸으로 아이와 오래 뛰어놀고 싶다. 먹는 즐거움은 지키면서.', visible: true },
    rules: [
      { id: 'sample-meal', title: '밥은 부담 없는 적정량으로 먹기', modes: ['cruise', 'anchor', 'port'], activeFrom: start, archivedAt: null },
      { id: 'sample-main', title: '좋아하는 메인 메뉴 즐기기', modes: ['cruise', 'anchor', 'port'], activeFrom: start, archivedAt: null },
      { id: 'sample-snack', title: '허기가 남으면 허용된 음식으로 보충하기', modes: ['cruise', 'anchor'], activeFrom: start, archivedAt: null },
      { id: 'sample-workout', title: '예정된 운동 하기', modes: ['cruise'], activeFrom: start, archivedAt: null },
    ],
    logs,
    days: [{ day: addDays(today, -3), mode: 'anchor' }, { day: addDays(today, -9), mode: 'port' }],
    measurements,
    ports: [
      { id: 'sample-p1', title: '생활의 정착', note: '새로운 식생활을 2주 동안 겪어 보기', since: start, criteria: { ...noCriteria(), minDays: 14 }, status: 'reached', version: 1, history: [] },
      { id: 'sample-p2', title: '첫 번째 변화', note: '100kg 미만 진입', since: addDays(start, 14), criteria: { ...noCriteria(), avgMax: 99.9, holdWeeks: 1 }, status: 'sailing', version: 1, history: [] },
      { id: 'sample-p3', title: '이전 기록을 넘어서', note: '97kg 전후에서 4주 지키기', since: addDays(start, 14), criteria: { ...noCriteria(), avgMin: 96, avgMax: 98, holdWeeks: 4 }, status: 'sailing', version: 1, history: [] },
    ],
    arrivals: [{ id: 'sample-a1', portId: 'sample-p1', version: 1, title: '생활의 정착', at: addDays(start, 14), evidence: '14일 항해: 14 / 14일' }],
    returns: [{ id: 'sample-r1', trigger: 'overate', status: 'planned', openedAt: addDays(today, -1), nextAction: '다음 식사를 평소처럼 먹기', plannedAt: addDays(today, -1), resumedAt: null }],
    reviews: [],
    sustain: [{ day: addDays(today, -20), answers: { meals: 'yes', hunger: 'unsure', rest: 'yes', enjoy: 'yes', rush: 'no', medical: 'yes' } }],
  }
}
