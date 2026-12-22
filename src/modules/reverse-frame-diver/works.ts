import type { TopicId } from './bank'
import { newId, type Day, type FlowStep, type LoopData, type Part, type Photo, type Screen, type Target, type TargetKind, type Work, type Workspace } from './model'

/**
 * The work bank: longer exercises that make something with structure (a screen library, a sitemap, a flow, a loop,
 * a parts board). Like questions, the app offers them; the user fills in fixed fields and the app draws the figure.
 */

export type WorkKind = 'screens' | 'sitemap' | 'flow' | 'loop' | 'parts'

/** When a work comes up: after so many answers, or once the screen library holds so many screens. */
export type WorkOpens = { answers?: number; screens?: number }

export type WorkDef = {
  id: string
  kind: WorkKind
  topic: TopicId
  section: string
  title: string
  /** Why this exercise, in one or two sentences. */
  why: string
  /** What to do, step by step. */
  steps: string[]
  opens: WorkOpens
  kinds: TargetKind[]
  concepts: string[]
}

const all: TargetKind[] = ['game', 'web', 'app']

export const works: WorkDef[] = [
  {
    id: 'work.screens', kind: 'screens', topic: 2, section: '화면 목록', title: '화면 수집',
    why: '제품을 이루는 화면을 한곳에 모읍니다. 구조도, 흐름도, 컴포넌트 목록이 모두 이 화면들을 다시 씁니다.',
    steps: [
      '첫 화면부터 시작해 갈 수 있는 화면을 하나씩 열고 캡처합니다.',
      '같은 화면의 상태 차이(빈 화면, 팝업)는 나중에 하고, 서로 다른 화면을 먼저 모읍니다.',
      '화면마다 사람들이 부를 법한 이름을 붙입니다. 예: 로비, 상점, 결과 화면, 설정',
    ],
    opens: { answers: 3 }, kinds: all, concepts: ['ia', 'interface-inventory'],
  },
  {
    id: 'work.sitemap', kind: 'sitemap', topic: 2, section: '화면 구조', title: '화면 구조도',
    why: '화면들이 어디에서 갈라져 나오는지 나무 모양으로 정리합니다. 메뉴가 얼마나 깊은지, 한곳에 몰려 있는지가 보입니다.',
    steps: [
      '첫 화면처럼 바로 나오는 화면은 "맨 위"로 둡니다.',
      '나머지 화면마다 "어느 화면에서 들어오는가"를 고릅니다. 여러 곳에서 들어오면 가장 자주 쓰는 길을 고릅니다.',
      '구조도를 보며 세 번 넘게 들어가야 하는 화면이 있는지 확인합니다.',
    ],
    opens: { screens: 4 }, kinds: all, concepts: ['ia', 'navigation-pattern'],
  },
  {
    id: 'work.flow', kind: 'flow', topic: 3, section: '과업 흐름', title: '과업 흐름도',
    why: '가장 자주 하는 일 하나를 화면과 행동의 순서로 그립니다. 몇 단계인지, 어디서 갈라지는지가 한눈에 보입니다.',
    steps: [
      '흐름으로 그릴 일 하나를 정합니다. 예: 한 판을 시작해서 결과를 보기까지, 할 일을 하나 추가하기',
      '그 일을 하면서 지나가는 화면을 순서대로 고르고, 다음 화면으로 넘어가게 한 행동(누름, 입력)을 적습니다.',
      '실패하거나 다른 길로 새는 곳이 있으면 그 단계에 갈림길을 더합니다. 예: 체력이 0이면 → 결과 화면',
    ],
    opens: { screens: 3 }, kinds: all, concepts: ['task-flow', 'user-flow', 'wireflow'],
  },
  {
    id: 'work.loop', kind: 'loop', topic: 5, section: '핵심 루프', title: '핵심 루프 그리기',
    why: '사람이 이 제품에서 되풀이하는 행동과, 그 행동이 주는 보상, 보상이 바꾸는 것을 원으로 그립니다. 왜 다시 하게 되는지가 드러납니다.',
    steps: [
      '가장 짧게 되풀이되는 행동을 첫 칸에 적습니다. 예: 장애물을 피하며 달린다, 할 일을 체크한다',
      '그 행동으로 얻는 것(보상)과, 보상이 바꾸는 것(성장, 쌓임)을 다음 칸에 적습니다. 마지막 칸은 다시 첫 칸으로 이어집니다.',
      '판 밖이나 며칠에 걸쳐 도는 더 큰 고리가 보이면 바깥 루프에 적습니다. 예: 재화로 캐릭터 강화 → 더 멀리 달림 → 더 많은 재화',
    ],
    opens: { answers: 8 }, kinds: all, concepts: ['core-loop', 'meta-loop'],
  },
  {
    id: 'work.parts', kind: 'parts', topic: 6, section: '컴포넌트 목록', title: '컴포넌트 목록',
    why: '화면을 이루는 부품(버튼, 입력칸, 카드, 탭 등)을 화면에서 잘라 종류별로 모읍니다. 같은 부품이 얼마나 반복되고 몇 가지 변형이 있는지 보입니다.',
    steps: [
      '모은 화면 하나를 고르고, 부품 하나를 사진 위에서 끌어 네모로 감쌉니다.',
      '종류를 고르고 이름을 붙입니다. 같은 부품의 다른 모습(눌림, 쓸 수 없음, 큰 것과 작은 것)은 변형에 적습니다.',
      '모든 사례를 모으지 않습니다. 서로 다른 부품을 하나씩 모으면 됩니다.',
    ],
    opens: { screens: 2 }, kinds: all, concepts: ['interface-inventory', 'atomic-design', 'component-state'],
  },
]

export const workById: ReadonlyMap<string, WorkDef> = new Map(works.map(w => [w.id, w]))

/** Kinds of parts for the parts board, in board order. */
export const partKinds = [
  '버튼', '입력칸', '선택 (체크·라디오·토글)', '카드', '목록 항목', '탭·내비게이션', '머리글', '모달·시트', '알림 (토스트·배너)',
  '배지·태그', '진행 표시', '아이콘', 'HUD 요소', '기타',
] as const

export const MAX_SCREENS = 40
export const MIN_LOOP = 3
export const MAX_LOOP = 6

/* ---- reading ---- */

export const worksOf = (target: Target): WorkDef[] => works.filter(w => w.kinds.includes(target.kind))
export const screensOf = (ws: Workspace, targetId: string): Screen[] => ws.screens.filter(s => s.targetId === targetId)
export const workOf = (ws: Workspace, targetId: string, workId: string): Work | undefined =>
  ws.works.find(w => w.targetId === targetId && w.workId === workId)

const answeredCount = (ws: Workspace, targetId: string) => ws.observations.filter(o => o.targetId === targetId).length

/** A work is open once its condition holds; a work already started or done stays open even if the condition later fails. */
export function isWorkOpen(ws: Workspace, target: Target, def: WorkDef): boolean {
  if (workOf(ws, target.id, def.id)) return true
  if (def.opens.answers && answeredCount(ws, target.id) < def.opens.answers) return false
  if (def.opens.screens && screensOf(ws, target.id).length < def.opens.screens) return false
  return true
}

/** What still keeps a work closed, in words. */
export function opensLabel(ws: Workspace, target: Target, def: WorkDef): string {
  if (def.opens.screens) return `화면 수집에서 화면 ${def.opens.screens}장을 모으면 열립니다 (지금 ${screensOf(ws, target.id).length}장)`
  if (def.opens.answers) return `질문 ${def.opens.answers}개에 답하면 열립니다 (지금 ${answeredCount(ws, target.id)}개)`
  return ''
}

/** Open works not done yet: never-skipped first in bank order, then skipped ones in the order they were skipped. */
export function workQueue(ws: Workspace, target: Target): { fresh: WorkDef[]; later: WorkDef[] } {
  const waiting = worksOf(target).filter(w => isWorkOpen(ws, target, w) && !workOf(ws, target.id, w.id)?.done)
  return {
    fresh: waiting.filter(w => !target.skipped.includes(w.id)),
    later: target.skipped.map(id => waiting.find(w => w.id === id)).filter((w): w is WorkDef => !!w),
  }
}

export const inProgress = (ws: Workspace, target: Target): WorkDef[] =>
  worksOf(target).filter(w => { const made = workOf(ws, target.id, w.id); return !!made && !made.done })

export type WorkProgress = { done: number; waiting: number; locked: number }

export function workProgressOf(ws: Workspace, target: Target): WorkProgress {
  let done = 0, waiting = 0, locked = 0
  for (const def of worksOf(target)) {
    if (!isWorkOpen(ws, target, def)) locked++
    else if (workOf(ws, target.id, def.id)?.done) done++
    else waiting++
  }
  return { done, waiting, locked }
}

/* ---- the screen library ---- */

export type ScreenDraft = { id: string; photo: Photo; name: string }

/**
 * Replaces a target's screen library with the drafted list (added, renamed, reordered or removed screens).
 * Removed screens leave the sitemap (their children move to the top), flow steps and parts; their photo paths come back.
 */
export function saveScreens(ws: Workspace, targetId: string, drafts: ScreenDraft[], today: Day): { ws: Workspace; dropped: string[] } {
  if (drafts.length > MAX_SCREENS) throw new Error(`화면은 대상 하나에 ${MAX_SCREENS}장까지 모을 수 있습니다.`)
  if (drafts.some(d => !d.name.trim())) throw new Error('화면마다 이름을 붙여 주세요.')
  const before = screensOf(ws, targetId)
  const keep = new Set(drafts.map(d => d.id))
  const gone = before.filter(s => !keep.has(s.id))
  const goneIds = new Set(gone.map(s => s.id))
  const mine: Screen[] = drafts.map(d => {
    const old = before.find(s => s.id === d.id)
    const parent = old?.parent && !goneIds.has(old.parent) ? old.parent : null
    return { id: d.id, targetId, photo: d.photo, name: d.name.trim(), parent, addedAt: old?.addedAt ?? today }
  })
  const kept = new Set(mine.map(s => s.photo.path))
  return {
    ws: {
      ...ws,
      screens: [...ws.screens.filter(s => s.targetId !== targetId), ...mine],
      works: ws.works.map(w => (w.targetId !== targetId || !goneIds.size ? w : withoutScreens(w, goneIds))),
    },
    dropped: before.map(s => s.photo.path).filter(path => !kept.has(path)),
  }
}

function withoutScreens(w: Work, gone: Set<string>): Work {
  const next = { ...w }
  if (w.flow) next.flow = {
    ...w.flow,
    steps: w.flow.steps.filter(s => !gone.has(s.screenId)).map(s => (s.branch && gone.has(s.branch.screenId) ? { screenId: s.screenId, action: s.action } : s)),
  }
  if (w.parts) next.parts = w.parts.filter(p => !gone.has(p.screenId))
  return next
}

/** Sets where each screen is reached from. A screen cannot hang under itself or under one of its own children. */
export function saveSitemap(ws: Workspace, targetId: string, parents: Record<string, string | null>): Workspace {
  const mine = screensOf(ws, targetId)
  const ids = new Set(mine.map(s => s.id))
  const parentOf = new Map(mine.map(s => [s.id, ids.has(parents[s.id] ?? '') ? parents[s.id] : null]))
  for (const s of mine) {
    const seen = new Set<string>([s.id])
    let up = parentOf.get(s.id)
    while (up) {
      if (seen.has(up)) throw new Error(`"${s.name}" 화면이 자기 아래 화면에 매달려 고리가 생겼습니다. 부모를 다시 골라 주세요.`)
      seen.add(up)
      up = parentOf.get(up) ?? null
    }
  }
  return { ...ws, screens: ws.screens.map(s => (s.targetId === targetId ? { ...s, parent: parentOf.get(s.id) ?? null } : s)) }
}

/* ---- saving a work ---- */

export type WorkInput = { note: string; flow?: { task: string; steps: FlowStep[] }; loop?: LoopData; parts?: Part[] }

/** Why the work cannot be marked done yet, or null. A draft can always be saved. */
export function workProblem(ws: Workspace, target: Target, def: WorkDef, input: WorkInput): string | null {
  const screens = screensOf(ws, target.id)
  switch (def.kind) {
    case 'screens':
      return screens.length >= 2 ? null : '화면을 2장 이상 모아 주세요.'
    case 'sitemap':
      return screens.length >= 2 ? null : '구조도를 그리려면 화면이 2장 이상 있어야 합니다.'
    case 'flow': {
      const flow = input.flow
      if (!flow?.task.trim()) return '흐름으로 그릴 일을 적어 주세요.'
      if ((flow.steps.length) < 2) return '화면을 2개 이상 순서대로 골라 주세요.'
      if (flow.steps.slice(0, -1).some(s => !s.action.trim())) return '마지막 화면을 뺀 모든 단계에 다음으로 넘어가는 행동을 적어 주세요.'
      if (flow.steps.some(s => s.branch && !s.branch.when.trim())) return '갈림길마다 언제 그 길로 가는지 적어 주세요.'
      return null
    }
    case 'loop': {
      const core = (input.loop?.core ?? []).map(x => x.trim()).filter(Boolean)
      const meta = (input.loop?.meta ?? []).map(x => x.trim()).filter(Boolean)
      if (core.length < MIN_LOOP) return `핵심 루프 칸을 ${MIN_LOOP}개 이상 채워 주세요.`
      if (meta.length > 0 && meta.length < MIN_LOOP) return `바깥 루프는 비워 두거나 ${MIN_LOOP}칸 이상 채워 주세요.`
      return null
    }
    case 'parts': {
      const parts = input.parts ?? []
      if (parts.length < 3) return '부품을 3개 이상 모아 주세요.'
      if (parts.some(p => !p.name.trim())) return '부품마다 이름을 붙여 주세요.'
      return null
    }
  }
}

const clean = (def: WorkDef, input: WorkInput): Partial<Work> => {
  switch (def.kind) {
    case 'flow': return { flow: { task: input.flow?.task.trim() ?? '', steps: (input.flow?.steps ?? []).map(s => ({ ...s, action: s.action.trim(), ...(s.branch ? { branch: { ...s.branch, when: s.branch.when.trim() } } : {}) })) } }
    case 'loop': return { loop: { core: (input.loop?.core ?? []).map(x => x.trim()).filter(Boolean).slice(0, MAX_LOOP), meta: (input.loop?.meta ?? []).map(x => x.trim()).filter(Boolean).slice(0, MAX_LOOP) } }
    case 'parts': return { parts: (input.parts ?? []).map(p => ({ ...p, name: p.name.trim(), variant: p.variant.trim() })) }
    default: return {}
  }
}

/** Saves a work as a draft (done false) or as finished (done true, checked first). */
export function saveWork(ws: Workspace, target: Target, def: WorkDef, input: WorkInput, done: boolean, today: Day): Workspace {
  if (done) {
    const problem = workProblem(ws, target, def, input)
    if (problem) throw new Error(problem)
  }
  const before = workOf(ws, target.id, def.id)
  const next: Work = { id: before?.id ?? newId(), targetId: target.id, workId: def.id, done, note: input.note.trim(), ...clean(def, input), updatedAt: today }
  return {
    ...ws,
    works: before ? ws.works.map(w => (w === before ? next : w)) : [...ws.works, next],
    targets: ws.targets.map(t => (t.id === target.id ? { ...t, skipped: t.skipped.filter(id => id !== def.id) } : t)),
  }
}

/** Forgets a work's result so it is offered again. The screen library stays. */
export function clearWork(ws: Workspace, targetId: string, workId: string): Workspace {
  return { ...ws, works: ws.works.filter(w => !(w.targetId === targetId && w.workId === workId)) }
}

/* ---- drawing helpers ---- */

export type TreeNode = { screen: Screen; children: TreeNode[] }

/** The sitemap as a tree, top-level screens first, each level in library order. */
export function sitemapTree(screens: Screen[]): TreeNode[] {
  const build = (parent: string | null): TreeNode[] => screens.filter(s => s.parent === parent).map(screen => ({ screen, children: build(screen.id) }))
  return build(null)
}

export const treeDepth = (nodes: TreeNode[]): number => (nodes.length ? 1 + Math.max(...nodes.map(n => treeDepth(n.children))) : 0)

/** Where loop step i of n sits on a circle of radius r around (cx, cy), starting at the top and going clockwise. */
export function loopPoint(i: number, n: number, cx: number, cy: number, r: number) {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
}

/** Keeps a dragged box inside the picture and at least a little bigger than a click. */
export function normalizeBox(x1: number, y1: number, x2: number, y2: number): Part['box'] | null {
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  const x = clamp(Math.min(x1, x2)), y = clamp(Math.min(y1, y2))
  const w = clamp(Math.max(x1, x2)) - x, h = clamp(Math.max(y1, y2)) - y
  return w < 0.02 || h < 0.02 ? null : { x, y, w, h }
}
