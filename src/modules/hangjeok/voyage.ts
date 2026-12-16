import { addDays, daysBetween, kg, newId, type Day, type Phase, type Port, type PortCriteria, type Workspace } from './model'
import { dailyValues, windowAverage } from './trend'

export const noCriteria = (): PortCriteria => ({ minDays: null, avgMin: null, avgMax: null, holdWeeks: null })

export type CheckState = 'met' | 'not_met' | 'insufficient'
/** `blindLabel` replaces `label` when the user hides weight numbers. */
export type Check = { label: string; blindLabel: string; state: CheckState; detail: string }
/** `ready` lets the user confirm the arrival; nothing is ever marked reached automatically. */
export type Evaluation = { state: 'ready' | 'not_met' | 'insufficient'; checks: Check[] }

const inRange = (value: number, c: PortCriteria) => (c.avgMin === null || value >= c.avgMin) && (c.avgMax === null || value <= c.avgMax)
export function rangeLabel(c: PortCriteria) {
  if (c.avgMin !== null && c.avgMax !== null) return `${kg(c.avgMin)} ~ ${kg(c.avgMax)}`
  if (c.avgMax !== null) return `${kg(c.avgMax)} 이하`
  if (c.avgMin !== null) return `${kg(c.avgMin)} 이상`
  return ''
}
const hasRange = (c: PortCriteria) => c.avgMin !== null || c.avgMax !== null

export function evaluatePort(ws: Workspace, port: Port, today: Day): Evaluation {
  const c = port.criteria
  const checks: Check[] = []
  if (c.minDays !== null) {
    const sailed = daysBetween(port.since, today)
    checks.push({ label: `${c.minDays}일 항해`, blindLabel: `${c.minDays}일 항해`, state: sailed >= c.minDays ? 'met' : 'not_met', detail: `${Math.max(0, sailed)} / ${c.minDays}일` })
  }
  if (hasRange(c)) {
    const values = dailyValues(ws.measurements)
    const weeks = Math.max(1, c.holdWeeks ?? 1)
    let state: CheckState = 'met'
    let detail = ''
    for (let k = 0; k < weeks; k++) {
      const { avg, days } = windowAverage(values, addDays(today, -7 * k))
      if (avg === null) { state = 'insufficient'; detail = `${k ? `${k}주 전` : '이번 주'} 측정 ${days}일 · 판단 유보`; break }
      if (k === 0) detail = `지금 7일 평균 ${kg(avg)}`
      if (!inRange(avg, c)) { state = 'not_met'; break }
    }
    const hold = weeks > 1 ? ` · ${weeks}주 유지` : ''
    checks.push({ label: `7일 평균 ${rangeLabel(c)}${hold}`, blindLabel: `7일 평균이 기항지 범위 안${hold}`, state, detail })
  }
  const state = checks.every(x => x.state === 'met') ? 'ready' : checks.some(x => x.state === 'not_met') ? 'not_met' : 'insufficient'
  return { state, checks }
}

export const currentPort = (ws: Workspace) => ws.ports.find(p => p.status === 'sailing') ?? null

export type PortInput = { title: string; note: string; criteria: PortCriteria }

function cleanInput(input: PortInput): PortInput {
  const title = input.title.trim()
  if (!title) throw new Error('기항지 이름을 적어 주세요.')
  const c = input.criteria
  if (Object.values(c).some(v => v !== null && !Number.isFinite(v))) throw new Error('조건은 숫자로 적어 주세요.')
  if (c.avgMin !== null && c.avgMax !== null && c.avgMin > c.avgMax) throw new Error('평균 범위의 아래값이 위값보다 큽니다.')
  for (const n of [c.minDays, c.holdWeeks]) if (n !== null && (!Number.isInteger(n) || n < 1)) throw new Error('기간은 1 이상의 정수로 적어 주세요.')
  return { title, note: input.note.trim(), criteria: c }
}

export function addPort(ws: Workspace, input: PortInput, today: Day): Workspace {
  const { title, note, criteria } = cleanInput(input)
  return { ...ws, ports: [...ws.ports, { id: newId(), title, note, since: today, criteria, status: 'sailing', version: 1, history: [] }] }
}

/** Editing keeps the earlier title and criteria; arrivals already earned stay as they were. */
export function editPort(ws: Workspace, portId: string, input: PortInput, today: Day): Workspace {
  const { title, note, criteria } = cleanInput(input)
  return {
    ...ws,
    ports: ws.ports.map(p => (p.id !== portId ? p : {
      ...p, title, note, criteria, version: p.version + 1,
      history: [...p.history, { at: today, title: p.title, criteria: p.criteria, version: p.version }],
    })),
  }
}

/** The user confirms an arrival once its checks are met. Confirming twice adds nothing. */
export function reachPort(ws: Workspace, portId: string, today: Day): Workspace {
  const port = ws.ports.find(p => p.id === portId)
  if (!port) throw new Error('기항지를 찾을 수 없습니다.')
  const evaluation = evaluatePort(ws, port, today)
  if (evaluation.state !== 'ready') throw new Error('아직 도착 조건을 다 채우지 않았습니다.')
  const already = ws.arrivals.some(a => a.portId === portId && a.version === port.version)
  const evidence = evaluation.checks.map(c => `${c.label}: ${c.detail}`).join(' · ')
  return {
    ...ws,
    ports: ws.ports.map(p => (p.id === portId ? { ...p, status: 'reached' } : p)),
    arrivals: already ? ws.arrivals : [...ws.arrivals, { id: newId(), portId, version: port.version, title: port.title, at: today, evidence }],
  }
}

export const holdPort = (ws: Workspace, portId: string): Workspace => ({ ...ws, ports: ws.ports.map(p => (p.id === portId ? { ...p, status: 'held' } : p)) })
/** Resuming a held port starts a fresh count of days at sea. */
export const resumePort = (ws: Workspace, portId: string, today: Day): Workspace =>
  ({ ...ws, ports: ws.ports.map(p => (p.id === portId ? { ...p, status: 'sailing', since: today } : p)) })

export const setPhase = (ws: Workspace, phase: Phase): Workspace => ({ ...ws, settings: { ...ws.settings, phase } })

export const checkStateLabels: Record<CheckState, string> = { met: '채움', not_met: '아직', insufficient: '판단 유보' }
