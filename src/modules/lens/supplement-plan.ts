import { playGuide } from '../../../supabase/functions/_shared/lens-answer.ts'
import { outcomeOf, pointsFor, problemsOf, requirementsOf, statusOf, tierOf, tiersOf, type Achievement, type LensType, type Project } from '../../../supabase/functions/_shared/lens.ts'

const types = ['AREA', 'PLAY', 'REACH', 'FIRST', 'CREATE', 'BOSS', 'FINISH', 'SKILL'] as const
const normalized = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '')

export function supplementPrompt(p: Project, request: string, target: string) {
  const refs = new Map(p.achievements.map((a, i) => [a.id, 'M' + (i + 1)]))
  const ref = (id: string) => refs.get(id)
  const tiers = tiersOf(p)
  const stages = tiers.map(t => [t.name, t.need + '점', outcomeOf(p, t), '필수 ' + (requirementsOf(p, t).map(a => ref(a.id)).join(',') || '-')].join(' | '))
  const missions = p.achievements.map(a => [ref(a.id), a.title, pointsFor(a) + '점',
    { cleared: '완료', open: '가능', locked: '잠김' }[statusOf(p, a.id)], '선행 ' + (a.after.map(ref).filter(Boolean).join(',') || '-')].join(' | '))
  return [
    '진행 중인 프로젝트의 빠진 중간 단계를 찾아 보완해 줘. 기존 목록을 다시 만들거나 이미 끝낸 일을 반복하지 마.',
    '대상: ' + p.subject, '목표: ' + p.goal, '현재 티어: ' + (tiers[tierOf(p)]?.name ?? '입문'), '주간 시간: ' + p.weeklyHours + '시간',
    '집중 구간: ' + (ref(target) ?? '전체 경로'), '요청: ' + (request.trim() || '현재 상태부터 다음 목표 사이에 빠진 준비, 재료, 연습과 검증 단계를 찾아 줘.'),
    '## 티어', ...stages, '## 기존 미션', ...missions, '## 기존 숙제', ...p.chores.map(c => c.title + ' · ' + c.minutes + '분'),
    '공식 자료와 최신 공략을 확인하고 확실한 조건만 제안해. 구체적인 수치, 장소, 행동으로 완료를 확인할 수 있게 작성해.',
    playGuide,
    '선택 사항은 후속을 - 로 둬. 실제로 필요한 경우에만 후속에 미완료 기존 미션 M번호 하나를 적어. 후속 미션은 이 단계를 마칠 때까지 잠겨.',
    '한 번만 하는 미션은 N1부터 최대 10개, 반복 숙제는 C1부터 최대 5개. 필요한 줄만 출력해. 답변은 하나의 text 코드 블록 안에 아래 형식으로 항목당 한 줄씩 작성해. 표, 머리글, 출처, 링크, 각주, 빈 줄, 양끝 세로줄은 넣지 마. 각 칸 안에 세로줄을 쓰지 마. 미션은 8칸, 숙제는 4칸이야. 기존 M번호는 위 목록에 있는 것만 사용해.',
    'N번호 | 미션 제목 | 유형(' + types.join('/') + ') | 점수(100~20000 정수) | 예상 분(양의 정수) | 선행(M번호 또는 앞선 N번호, 여러 개는 쉼표, 없으면 -) | 후속(M번호 또는 -) | 완료하면 가능한 일 또는 탐구 질문과 의미',
    'C번호 | 숙제 제목 | 1회 분(양의 정수) | 연결 미션(M번호 또는 N번호 또는 -)',
  ].join('\n')
}

export type Suggestion = { key: string; title: string; minutes: number; refs: string[]; before?: string; type?: LensType; points?: number; unlock?: string }

export function parseSupplement(text: string) {
  const items: Suggestion[] = []
  const errors: string[] = []
  const integer = (x: string) => /^\d+$/.test(x) && Number.isSafeInteger(+x) && +x > 0
  const skipped: string[] = []
  text.split('\n').forEach((line, i) => {
    const row = line.trim().replace(/\\+$/g, '').replace(/\\+([|~_&])/g, '$1')
      .replace(/&(?:#x20|#32|nbsp);/gi, ' ').replace(/\*\*/g, '').trim().replace(/^[-*]\s+/, '')
    if (!row || row.startsWith('```')) return
    const cells = row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(x => x.trim())
    if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) return
    if (!/^[NC]\d/i.test(cells[0])) {
      skipped.push(`${i + 1} · ${line}`)
      return
    }
    const [key, title, type, value, time, after, before, unlock] = cells
    const refs = (str: string) => str === '-' ? [] : [...new Set(str.split(',').map(x => x.trim()))]
    if (title && cells.length === 8 && /^N[1-9]\d*$/.test(key) && types.some(t => t === type)
      && integer(value) && +value >= 100 && +value <= 20000 && integer(time) && /^(M[1-9]\d*|-)$/.test(before)) {
      items.push({ key, title, type: type as LensType, points: +value, minutes: +time, refs: refs(after), before: before === '-' ? undefined : before, unlock })
    } else if (title && cells.length === 4 && /^C[1-9]\d*$/.test(key) && integer(type) && /^([MN][1-9]\d*|-)$/.test(value)) {
      items.push({ key, title, minutes: +type, refs: refs(value) })
    } else {
      const count = /^N/i.test(key) ? 8 : 4
      const reason = cells.length !== count ? `세로줄로 구분한 ${count}칸이 필요합니다. 현재 ${cells.length}칸입니다.`
        : count === 8 ? '미션 번호, 제목, 유형, 점수(100~20000), 분(양의 정수), 후속(M번호 또는 -)을 확인하세요.'
        : '숙제 번호, 제목, 분(양의 정수), 연결(M번호, N번호 또는 -)을 확인하세요.'
      errors.push(`${i + 1}번째 줄 · ${key} · ${reason}`)
    }
  })
  if (new Set(items.map(x => x.key)).size !== items.length) errors.push('제안 번호가 중복됩니다.')
  return { items, errors, skipped }
}

// Build a preview with temporary IDs. Allocate fresh IDs only when applying the same selection.
export function supplementPlan(p: Project, items: Suggestion[], allocate = (key: string) => 'preview-' + key) {
  const errors: string[] = []
  if (items.filter(x => x.type).length > 10 || items.filter(x => !x.type).length > 5) errors.push('미션 10개, 숙제 5개까지 선택하세요. 초과한 항목은 체크를 해제하세요.')
  const names = new Set([...p.achievements, ...p.chores].map(a => normalized(a.title)))
  const ids = new Map(p.achievements.map((a, i) => ['M' + (i + 1), a.id]))
  for (const item of items) {
    if (names.has(normalized(item.title))) errors.push(item.key + ' · 이미 있는 제목입니다. 중복 항목을 제외하세요.')
    names.add(normalized(item.title))
    if (item.type) ids.set(item.key, allocate(item.key))
  }
  const additions: Achievement[] = []
  const chores = [...p.chores]
  const achievements = [...p.achievements]
  for (const item of items) {
    const { key, title, minutes, before } = item
    const after = item.refs.flatMap(ref => {
      const id = ids.get(ref)
      if (!id) errors.push(key + ' · 연결할 미션 ' + ref + '을 확인하거나 함께 선택하세요.')
      return id ? [id] : []
    })
    if (!item.type) {
      chores.push({ id: allocate(key), title, minutes, note: '', feeds: after[0] })
      continue
    }
    const id = ids.get(key)!
    additions.push({ id, title, after, type: item.type, points: item.points, reward: 1, unlock: item.unlock ?? '',
      estimate: { min: minutes, max: minutes, expected: minutes }, confidence: 'low' })
    if (before) {
      const index = achievements.findIndex(a => a.id === ids.get(before))
      const target = achievements[index]
      if (!target || statusOf(p, target.id) === 'cleared') errors.push(key + ' · 후속 ' + before + '은 미완료 기존 미션이어야 합니다.')
      else achievements[index] = { ...target, after: [...target.after, id] }
    }
  }
  const project = { ...p, achievements: [...achievements, ...additions], chores,
    tiers: p.tiers ?? tiersOf(p).map(({ need }) => ({ need })) }
  if (problemsOf(project).some(x => x.kind === 'cycle')) errors.push('선행 조건이 서로 연결되어 진행할 수 없습니다. 선행과 후속을 확인하세요.')
  return { project, errors }
}
