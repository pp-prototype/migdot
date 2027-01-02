import { defineJob, field, textField } from './core.ts'

const keys = ['days', 'meals', 'planned', 'reviewed', 'protein', 'veg', 'carb', 'activeDays', 'minutes', 'sets'] as const
type Summary = Record<typeof keys[number], number>
export const geukgiReport = defineJob<Summary, { review: string; next: string }>({
  module: 'hangjeok', model: 'claude-haiku-5-5', effort: 'low', maxTokens: 900, cache: false,
  voice: () => ({
    who: '개인 훈련 기록 코치', warmth: '간결한 존댓말', says: [],
    does: ['기록에서 확인되는 점과 다음에 시도할 작은 행동 하나를 말한다.'],
    never: ['체중, 열량, 건강 상태를 추정하거나 보상 운동, 식사 제한을 권하지 않는다.'],
  }),
  task: '최근 days일간 예정된 끼니 수 planned와 기록 수 meals(거름 포함), 식품군을 표시한 식사 수 reviewed와 각 식품군 표시 횟수, 운동한 날 activeDays, 운동 시간 minutes, 근력 세트 수 sets를 검토한다. 누락과 실제 미수행은 구분한다. review는 사실에 근거한 평가, next는 다음 기록 행동이다. 각각 한국어 100자 이내.',
  schema: { type: 'object', properties: { review: { type: 'string' }, next: { type: 'string' } }, required: ['review', 'next'], additionalProperties: false },
  read: body => {
    const result = {} as Summary
    for (const key of keys) {
      const n = field(body, key)
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 100000) return null
      result[key] = n
    }
    return [1, 7, 30].includes(result.days) && result.activeDays <= result.days && result.reviewed <= result.meals ? result : null
  },
  ask: input => JSON.stringify(input),
  check: body => {
    const review = textField(body, 'review', 120), next = textField(body, 'next', 120)
    return review && next ? { review, next } : null
  },
})
