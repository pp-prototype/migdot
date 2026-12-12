import { daysBetween, newId, type Day, type Goal, type Retro, type RetroStance, type Workspace } from './model'
import { stages } from './rules'

/*
 * The retrospective questionnaire. Part I asks about the person (body, mind, room to spare),
 * part II about the objective as a piece of work (feasibility, impact, design, direction).
 * Every question is worded so that 5 is the healthy end, which keeps averages comparable.
 * Question ids are stored with the answers: change wording freely, never reuse an id for a new question.
 */

export type RetroPart = 'self' | 'goal'
export type ScoreBand = 'low' | 'mid' | 'high'
export type RetroQuestion = { id: string; text: string }
export type RetroSection = {
  id: string
  part: RetroPart
  title: string
  /** Why this area matters, shown before the questions. */
  intro: string
  questions: RetroQuestion[]
  /** One open question that closes the section. */
  open: string
  mirror: Record<ScoreBand, string>
}

export const retroParts: Record<RetroPart, { title: string; lede: string }> = {
  self: { title: 'Ⅰ. 나의 상태', lede: '목표보다 사람이 먼저입니다. 지금의 몸과 마음, 여유부터 있는 그대로 봅니다.' },
  goal: { title: 'Ⅱ. 목적 달성 점검', lede: '이제 Objective를 하나의 사업처럼 봅니다. 될 일인지, 효과가 있는지, 설계와 방향이 맞는지.' },
}

export const scaleLabels = ['전혀 아니다', '아니다', '보통이다', '그렇다', '매우 그렇다'] as const

export const retroSections: RetroSection[] = [
  {
    id: 'body', part: 'self', title: '몸 · 건강',
    intro: '오래 가는 목표는 몸이 버텨야 갑니다. 최근 2주를 떠올리며 답하세요.',
    questions: [
      { id: 'body.sleep', text: '잠을 충분히 자고 개운하게 일어나는 날이 많았다' },
      { id: 'body.energy', text: '아프거나 지친 곳 없이 하루를 버틸 체력이 있었다' },
      { id: 'body.move', text: '걷기나 운동처럼 몸을 움직이는 시간이 있었다' },
      { id: 'body.meal', text: '식사를 거르지 않고 제때 챙겼다' },
    ],
    open: '지금 몸 상태를 한 문장으로 적는다면?',
    mirror: {
      low: '몸이 보내는 신호가 약하지 않아요. 지금은 목표를 밀어붙이기보다 잠과 식사를 먼저 되찾는 것이 가장 빠른 길일 수 있어요.',
      mid: '몸은 버티고 있지만 여유가 넉넉하지는 않아요. 가장 낮게 답한 한 가지만 다음 2주 동안 챙겨 보세요.',
      high: '몸이 목표를 받쳐 주고 있어요. 지금 리듬을 지키는 것이 곧 추진력입니다.',
    },
  },
  {
    id: 'mind', part: 'self', title: '마음 · 심리',
    intro: '같은 일도 마음 상태에 따라 무게가 다릅니다. 이 Objective를 떠올릴 때의 마음을 봅니다.',
    questions: [
      { id: 'mind.calm', text: '요즘 마음이 대체로 안정되어 있다' },
      { id: 'mind.own', text: '이 Objective는 누가 시켜서가 아니라 내가 원해서 하는 일로 느껴진다' },
      { id: 'mind.hope', text: '이 Objective를 떠올리면 부담보다 기대가 크다' },
      { id: 'mind.able', text: '노력하면 해낼 수 있다는 감각이 있다' },
      { id: 'mind.kind', text: '잘 안 된 날에도 나를 심하게 몰아세우지 않았다' },
    ],
    open: '요즘 이 Objective를 생각하면 어떤 감정이 먼저 드나요?',
    mirror: {
      low: '마음이 많이 무거워 보여요. 의지가 부족해서가 아니라 무게가 커서일 수 있어요. 목표를 줄이거나 잠시 내려놓는 것도 지키는 방법입니다.',
      mid: '마음이 흔들리는 구간이에요. 어느 문항에서 낮게 답했는지 보면, 부담인지 의미인지 자신감인지 구분할 수 있어요.',
      high: '이 Objective가 아직 내 것으로 느껴지고, 해낼 수 있다는 감각도 있어요. 좋은 출발점입니다.',
    },
  },
  {
    id: 'capacity', part: 'self', title: '여유 · 에너지',
    intro: '원하는 마음과 쓸 수 있는 시간은 다릅니다. 이 Objective에 실제로 내줄 수 있는 몫을 봅니다.',
    questions: [
      { id: 'capacity.time', text: '이 Objective에 쓸 시간을 일주일 안에 따로 떼어 둘 수 있다' },
      { id: 'capacity.conflict', text: '업무, 가족, 다른 Objective와 크게 부딪치지 않는다' },
      { id: 'capacity.after', text: '하루 일과를 마친 뒤에도 이 일을 할 에너지가 남는다' },
      { id: 'capacity.help', text: '도움을 청할 사람이나 쓸 수 있는 자원이 있다' },
    ],
    open: '지금 여유를 가장 많이 가져가는 것은 무엇인가요?',
    mirror: {
      low: '여유가 거의 남아 있지 않아요. 이 상태에서 목표를 유지하려면 무엇을 덜어 낼지 먼저 정해야 해요.',
      mid: '여유가 빠듯해요. 시간을 늘리기보다 같은 시간에 가장 효과가 큰 일로 좁히는 쪽이 현실적입니다.',
      high: '이 Objective에 내줄 몫이 충분해요. 여유가 있을 때 어려운 단계를 앞당겨 볼 수 있어요.',
    },
  },
  {
    id: 'feasibility', part: 'goal', title: '실현 가능성',
    intro: '바라는 것과 될 수 있는 것을 나눠 봅니다. 사업 계획을 검토하듯 냉정하게 답하세요.',
    questions: [
      { id: 'feasibility.pace', text: '지금 속도로 가면 끝 날짜 안에 마지막 KR까지 닿을 수 있다' },
      { id: 'feasibility.means', text: '필요한 기술, 도구, 돈을 이미 갖고 있거나 구할 방법을 안다' },
      { id: 'feasibility.control', text: '승인, 시장, 다른 사람처럼 내가 통제할 수 없는 조건에 크게 기대지 않는다' },
      { id: 'feasibility.risk', text: '가장 큰 위험이 무엇인지 알고, 그에 대한 대비가 있다' },
    ],
    open: '6개월 뒤 이 Objective가 실패했다면, 가장 그럴듯한 이유는 무엇일까요?',
    mirror: {
      low: '지금 계획 그대로는 닿기 어려워 보여요. 범위를 줄이거나 기한을 늘리는 Revise가 필요한지 보세요.',
      mid: '될 수 있지만 조건이 붙어요. 실패 이유로 적은 것을 막을 한 가지 행동을 정해 두세요.',
      high: '실현할 수단과 속도가 갖춰져 있어요. 남은 위험만 주기적으로 확인하면 됩니다.',
    },
  },
  {
    id: 'impact', part: 'goal', title: '효과 중심 설계',
    intro: '열심히 한 것과 무언가 달라진 것은 다릅니다. 노력이 결과로 이어지게 짜여 있는지 봅니다.',
    questions: [
      { id: 'impact.outcome', text: 'KR이 활동량(몇 번 했다)이 아니라 결과(무엇이 달라졌다)를 잰다' },
      { id: 'impact.enough', text: 'KR을 모두 달성하면 Objective를 이뤘다고 자신 있게 말할 수 있다' },
      { id: 'impact.link', text: '지금 하는 프로젝트가 지금 단계의 KR을 직접 움직인다' },
      { id: 'impact.leverage', text: '들인 시간에 비해 효과가 큰 일부터 하고 있다' },
    ],
    open: '지난 기간 가장 효과가 컸던 일과, 가장 효과가 없던 일은 무엇이었나요?',
    mirror: {
      low: '움직이고는 있지만 결과로 이어지는 연결이 약해요. KR을 결과 기준으로 다시 쓰거나, 효과 없는 프로젝트를 멈추세요.',
      mid: '일부는 결과로 이어지고 일부는 아니에요. 효과가 컸던 일에 시간을 더 몰아 보세요.',
      high: '노력이 결과로 이어지게 짜여 있어요. 지금 구조를 유지하세요.',
    },
  },
  {
    id: 'design', part: 'goal', title: '목표 설계',
    intro: '좋은 목표는 읽는 순간 무엇을 해야 하는지 보입니다. Objective와 KR 단계의 짜임새를 봅니다.',
    questions: [
      { id: 'design.clear', text: 'Objective가 한 문장으로 분명해서 다른 사람이 읽어도 같은 뜻이다' },
      { id: 'design.measurable', text: 'KR마다 숫자나 완성 조건이 있어 달성 여부가 분명히 갈린다' },
      { id: 'design.order', text: 'KR 단계 순서가 자연스럽다. 앞 단계가 뒤 단계의 발판이 된다' },
      { id: 'design.stretch', text: '목표 수준이 너무 쉽지도, 불가능하지도 않다' },
    ],
    open: '지금 Key Result 중 하나만 고칠 수 있다면 무엇을 어떻게 고치겠어요?',
    mirror: {
      low: '목표의 짜임새가 흐릿해요. 다음 점심 점검에서 Revise로 KR 하나를 분명하게 고쳐 보세요.',
      mid: '뼈대는 있지만 손볼 곳이 있어요. 고치고 싶다고 적은 KR이 첫 후보입니다.',
      high: '목표가 잘 짜여 있어요. 설계보다 실행에 힘을 쓰면 됩니다.',
    },
  },
  {
    id: 'direction', part: 'goal', title: '방향성 · 추진',
    intro: '마지막으로 이 길이 여전히 맞는 길인지, 앞으로 밀고 갈 힘이 있는지 봅니다.',
    questions: [
      { id: 'direction.priority', text: '이 Objective는 지금 내 우선순위 세 손가락 안에 든다' },
      { id: 'direction.steady', text: '지난 4주 동안 방향이 흔들리지 않고 같은 쪽으로 쌓였다' },
      { id: 'direction.signal', text: '잘 되고 있는지 알려 주는 신호(지표, 피드백)를 받고 있다' },
      { id: 'direction.evidence', text: '지금 방향을 계속 가도 된다는 근거가 있다' },
    ],
    open: '지금 방향을 계속 갈 근거, 또는 바꿔야 할 근거는 무엇인가요?',
    mirror: {
      low: '방향에 대한 확신이 약해요. 노력을 더 하기 전에 Pivot이 필요한지 먼저 따져 보세요.',
      mid: '방향은 맞는 것 같지만 근거가 부족해요. 잘 되고 있는지 알려 줄 신호 하나를 만들어 보세요.',
      high: '방향이 분명하고 근거도 있어요. 이제 속도의 문제입니다.',
    },
  },
]

export const retroQuestionIds = retroSections.flatMap(s => s.questions.map(q => q.id))
const sectionById = (id: string) => retroSections.find(s => s.id === id)!
const questionById = new Map(retroSections.flatMap(s => s.questions.map(q => [q.id, { ...q, section: s }] as const)))

/** Average of the answered questions in a section, or null when none are answered. */
export function sectionScore(scores: Record<string, number>, sectionId: string): number | null {
  const values = sectionById(sectionId).questions.map(q => scores[q.id]).filter((v): v is number => typeof v === 'number')
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

export const scoreBand = (score: number): ScoreBand => (score < 2.5 ? 'low' : score < 3.75 ? 'mid' : 'high')
export const bandLabels: Record<ScoreBand, string> = { low: '주의', mid: '보통', high: '좋음' }
export const formatScore = (score: number | null) => (score === null ? '—' : score.toFixed(1))

/** What the section's answers say, plus the change since the last retrospective. */
export function mirrorOf(sectionId: string, scores: Record<string, number>, previous: Record<string, number> | null): string {
  const now = sectionScore(scores, sectionId)
  if (now === null) return ''
  const text = sectionById(sectionId).mirror[scoreBand(now)]
  const before = previous ? sectionScore(previous, sectionId) : null
  if (before === null) return text
  const diff = now - before
  const change = Math.abs(diff) < 0.25 ? '지난 회고와 비슷해요.' : `지난 회고보다 ${Math.abs(diff).toFixed(1)}점 ${diff > 0 ? '올랐어요' : '내려갔어요'}.`
  return `${text} ${change}`
}

/** Carries part I into part II: the weakest personal area becomes the lens for judging the objective. */
export function bridgeText(scores: Record<string, number>): string {
  const self = retroSections.filter(s => s.part === 'self').map(s => ({ s, score: sectionScore(scores, s.id) ?? 5 }))
  const weakest = self.reduce((a, b) => (b.score < a.score ? b : a))
  if (weakest.score >= 3.75) return '나의 상태는 대체로 좋아요. 지금 상태라면 목표를 조금 더 높게 잡아도 되는지까지 보며 답해 보세요.'
  const lens: Record<string, string> = {
    body: '몸이 가장 지쳐 있어요. 이어지는 문항은 "지금 체력으로도 될까"를 기준으로 답해 보세요.',
    mind: '마음이 가장 무거워요. 이어지는 문항은 "이 목표가 부담을 줄 만큼 가치가 있는가"를 함께 떠올리며 답해 보세요.',
    capacity: '여유가 가장 부족해요. 이어지는 문항은 "지금 가진 시간 안에서 될까"를 기준으로 답해 보세요.',
  }
  return `지금 상태라면, ${lens[weakest.s.id]}`
}

/** A suggested stance with the reasons behind it, read from the weakest areas. */
export function retroSuggestion(scores: Record<string, number>): { stance: RetroStance; reasons: string[] } {
  const low = (id: string) => (sectionScore(scores, id) ?? 5) < 2.5
  const reason = (id: string) => `${sectionById(id).title} ${formatScore(sectionScore(scores, id))}점`
  if (low('body') || low('mind')) return { stance: 'slow', reasons: ['body', 'mind'].filter(low).map(id => `${reason(id)}: 사람이 먼저 회복해야 목표도 갑니다`) }
  if (low('direction')) return { stance: 'pivot', reasons: [`${reason('direction')}: 방향의 근거가 약합니다`] }
  const design = ['impact', 'design'].filter(low)
  if (design.length) return { stance: 'revise', reasons: design.map(id => `${reason(id)}: Key Result를 다시 짜는 편이 낫습니다`) }
  if (low('capacity') && low('feasibility')) return { stance: 'revise', reasons: [`${reason('capacity')}, ${reason('feasibility')}: 지금 여유로는 범위나 기한을 줄여야 합니다`] }
  if (low('capacity')) return { stance: 'slow', reasons: [`${reason('capacity')}: 속도를 여유에 맞춥니다`] }
  return { stance: 'keep', reasons: ['크게 낮은 영역이 없습니다. 지금 방향과 속도를 지켜도 좋습니다'] }
}

/** The lowest-scored questions, lowest first, in questionnaire order on ties. */
export function lowestQuestions(scores: Record<string, number>, n = 3) {
  return retroQuestionIds
    .filter(id => typeof scores[id] === 'number')
    .map((id, order) => ({ ...questionById.get(id)!, score: scores[id], order }))
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .slice(0, n)
}

export const questionOf = (id: string) => questionById.get(id)

/* ---- records ---- */

export type RetroInput = Pick<Retro, 'scores' | 'notes' | 'reflections' | 'insight' | 'nextStep' | 'stance'>

/** A goal's retrospectives, oldest first; their position is the #number shown on tabs. */
export const retrosOf = (ws: Workspace, goalId: string) => (ws.retros ?? []).filter(r => r.goalId === goalId).sort((a, b) => a.at.localeCompare(b.at))

export function addRetro(ws: Workspace, goalId: string, input: RetroInput, today: Day): Workspace {
  if (!retroQuestionIds.every(id => Number.isInteger(input.scores[id]) && input.scores[id] >= 1 && input.scores[id] <= 5)) throw new Error('모든 문항에 1~5 중 하나로 답해 주세요.')
  if (!input.insight.trim()) throw new Error('이번 회고에서 알게 된 것을 적어 주세요.')
  if (!input.nextStep.trim()) throw new Error('다음 한 걸음을 적어 주세요.')
  const trim = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
  const retro: Retro = { id: newId(), goalId, at: today, set: 1, scores: { ...input.scores }, notes: trim(input.notes), reflections: trim(input.reflections), insight: input.insight.trim(), nextStep: input.nextStep.trim(), stance: input.stance }
  return { ...ws, retros: [...(ws.retros ?? []), retro] }
}

export const RETRO_INTERVAL_DAYS = 28
export type RetroDue = 'first' | 'interval' | 'stage'
export const retroDueLabels: Record<RetroDue, string> = {
  first: '시작한 지 4주가 지났어요',
  interval: '마지막 회고 후 4주가 지났어요',
  stage: '지난 회고 뒤 KR 단계를 달성했어요',
}

/** Whether an active goal is due for a retrospective, and why. */
export function retroDue(ws: Workspace, goal: Goal, today: Day): RetroDue | null {
  if (goal.state !== 'active') return null
  const last = retrosOf(ws, goal.id).at(-1)
  if (!last) return daysBetween(goal.activatedAt ?? goal.start, today) >= RETRO_INTERVAL_DAYS ? 'first' : null
  if (daysBetween(last.at, today) >= RETRO_INTERVAL_DAYS) return 'interval'
  const done = (day?: Day) => stages(ws, goal.id, day).items.filter(i => i.state === 'done').length
  return done() > done(last.at) ? 'stage' : null
}
