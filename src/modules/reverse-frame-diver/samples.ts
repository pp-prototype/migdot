import { questionById } from './bank'
import { addTarget, answer } from './research'
import { emptyWorkspace, type Day, type Workspace } from './model'

/**
 * The local preview's example: a runner studied for a few questions. The answers are marked as a made-up example in
 * the product's version line, so nothing here passes for a measured fact about a real game.
 */
export function sampleWorkspace(today: Day): Workspace {
  const made = addTarget(emptyWorkspace(), { name: '예시 러너 게임', kind: 'game', version: '체험용 예시 기록 · 실측 아님', mine: false, packs: ['runner'] }, today)
  let ws = made.ws
  const say = (id: string, value: string, status: 'confirmed' | 'inferred' | 'unknown', note = '') => {
    ws = answer(ws, made.id, questionById.get(id)!, { answer: value, note, status, photos: [] }, today).ws
  }
  say('run.start.steps', 'few', 'confirmed', '첫 화면 → 시작 버튼 → 달리기')
  say('run.start.prep', 'no', 'confirmed')
  say('run.input.actions', '점프, 슬라이드', 'confirmed')
  say('run.move.auto', 'yes', 'confirmed')
  say('run.move.speed', 'faster', 'inferred', '1분 뒤 배경이 더 빨리 지나가는 것처럼 보였다. 프레임으로 재지는 않았다.')
  say('run.jump.exists', 'yes', 'confirmed')
  return ws
}
