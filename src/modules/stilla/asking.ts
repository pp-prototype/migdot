import { useRef, useState } from 'react'
import { AiError, type AiFailure } from '../../shared/ai'

const reasons: Partial<Record<AiFailure, string>> = {
  auth: '로그인이 풀렸어요. 다시 로그인한 뒤 해 주세요.',
  'no-grant': '이 계정은 아직 스틸라의 AI를 쓸 수 없어요. 운영자에게 알려 주세요.',
  refused: '이 내용으로는 글을 쓰지 못했어요. 내용을 조금 바꿔 다시 해 주세요.',
  'daily-limit': '오늘 부탁할 수 있는 횟수를 다 썼어요. 내일 다시 이어져요.',
  'monthly-limit': '이번 달 AI 예산을 다 썼어요. 다음 달 1일에 다시 이어져요. 단어장과 받은 엽서는 그대로 볼 수 있어요.',
  off: 'AI가 잠시 꺼져 있어요. 운영자가 다시 켜면 이어져요.',
  'not-configured': 'AI 설정이 아직 끝나지 않았어요. 운영자에게 알려 주세요.',
  offline: '연결이 끊겼어요. 인터넷을 확인하고 다시 해 주세요.',
}

/**
 * One request to the AI and the save after it. When only the save failed, trying again saves the same answer:
 * it was already written and paid for.
 */
export function useAsking() {
  const [state, setState] = useState<'idle' | 'writing' | 'failed'>('idle')
  const [error, setError] = useState('')
  const running = useRef(false)
  const unsaved = useRef<(() => Promise<boolean>) | null>(null)

  async function run<Answer>(write: () => Promise<Answer>, save: (answer: Answer) => Promise<boolean>) {
    if (running.current) return false
    running.current = true
    setState('writing')
    try {
      if (!unsaved.current) {
        const answer = await write()
        unsaved.current = () => save(answer)
      }
      if (!await unsaved.current()) throw new Error('not saved')
      unsaved.current = null
      setState('idle')
      return true
    } catch (failure) {
      setError(unsaved.current ? '글은 도착했는데 저장하지 못했어요. 다시 누르면 저장만 다시 해요.'
        : (failure instanceof AiError && reasons[failure.reason]) || '글을 다 쓰지 못했어요. 잠시 뒤 다시 해 주세요.')
      setState('failed')
      return false
    } finally { running.current = false }
  }
  return { writing: state === 'writing', error: state === 'failed' ? error : '', run }
}
