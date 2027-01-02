import { expect, test } from '@playwright/test'
import { billOf, buildParams, MODELS, outcomeOf, voiceText, worstCase, type Reply } from '../supabase/functions/_shared/ai/core.ts'
import { findJob, jobs } from '../supabase/functions/_shared/ai/jobs.ts'
import { voices } from '../supabase/functions/_shared/ai/voices.ts'

const job = jobs['voice-check']
const input = { voice: 'lunar-professor', line: '보스전이 재미있었어요.' }
const reply = (patch: Partial<Reply> = {}): Reply => ({
  model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text: '{"reply":"왜요?"}' }],
  usage: { input_tokens: 1000, output_tokens: 100 }, ...patch,
})

test.describe('AI 연결 규칙', () => {
  test('캐릭터 시트는 늘 같은 글이 되고, 사용자의 글은 지시문에 섞이지 않는다', () => {
    const params = buildParams(job, input)
    expect(params.system).toEqual(buildParams(job, { ...input, line: '다른 말' }).system)
    expect(params.system[0].text).toContain(voices['lunar-professor'].who)
    expect(params.system[0].text).not.toContain(input.line)
    expect(params.messages[0].content).toContain(input.line)
    for (const voice of Object.values(voices)) for (const line of voice.never) expect(voiceText(voice)).toContain(line)
    expect(voiceText({ ...voices['stilla-teacher'], facts: ['이름은 하루다.'] })).toContain('이름은 하루다.')
  })

  test('캐시는 이어 묻는 일에만 건다', () => {
    expect(buildParams(job, input).system[0]).not.toHaveProperty('cache_control')
    expect(buildParams({ ...job, cache: true }, input).system[0]).toHaveProperty('cache_control', { type: 'ephemeral' })
  })

  test('모르는 일과 잘못된 입력은 받지 않는다', () => {
    for (const id of ['nope', 'toString', '__proto__', null, 3]) expect(findJob(id)).toBeNull()
    for (const bad of [null, 'x', {}, { ...input, voice: 'constructor' }, { ...input, line: ' ' }, { ...input, line: 'a'.repeat(1001) }]) expect(job.read(bad)).toBeNull()
    expect(job.read({ ...input, line: ' 안녕 ', model: 'x' })).toEqual({ voice: 'lunar-professor', line: '안녕' })
  })

  test('비용은 실제로 답한 모델의 값으로, 시도마다 더한다', () => {
    expect(billOf(reply()).micros).toBe(1000 * 4 + 100 * 20)
    expect(billOf(reply(), true).micros).toBe(3000)
    expect(billOf(reply({ usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1000, cache_creation_input_tokens: 1000 } })).micros).toBe(200 + 5000)
    const fellBack = billOf(reply({ model: 'claude-opus-4-8', usage: { input_tokens: 1000, output_tokens: 100, iterations: [
      { type: 'message', model: 'claude-opus-5-6', input_tokens: 1000, output_tokens: 10 },
      { type: 'fallback_message', model: 'claude-opus-4-8', input_tokens: 1000, output_tokens: 100 },
    ] } }))
    expect(fellBack).toMatchObject({ micros: 4000 + 200 + 5000 + 2500, input: 2000, output: 110 })
    expect(billOf(reply({ model: 'claude-next' })).micros).toBeGreaterThan(billOf(reply()).micros)
  })

  test('미리 잡아 두는 돈은 실제 비용보다 적지 않다', () => {
    for (const model of MODELS) {
      const params = buildParams(job, { ...input, line: '가'.repeat(1000) }, model)
      const most = billOf(reply({ model, usage: { input_tokens: 0, cache_creation_input_tokens: JSON.stringify(params).length * 2, output_tokens: params.max_tokens } }))
      expect(worstCase(params)).toBeGreaterThanOrEqual(most.micros)
      expect(worstCase(params, true)).toBeLessThan(worstCase(params))
    }
  })

  test('깨끗이 끝난 답만 쓴다', () => {
    expect(outcomeOf(job, reply())).toEqual({ status: 'done', answer: { reply: '왜요?' } })
    expect(outcomeOf(job, reply({ stop_reason: 'refusal', content: [] }))).toEqual({ status: 'refused', reason: 'refusal' })
    // Valid JSON, but the model never finished.
    for (const stop of ['max_tokens', 'schema_enforcement_failed']) expect(outcomeOf(job, reply({ stop_reason: stop }))).toEqual({ status: 'failed', reason: stop })
    expect(outcomeOf(job, reply({ content: [] }))).toEqual({ status: 'failed', reason: 'bad-json' })
    expect(outcomeOf(job, reply({ content: [{ type: 'text', text: '{"reply":""}' }] }))).toEqual({ status: 'failed', reason: 'bad-answer' })
  })
})

test('식단 사진은 한 장만 전송하고 음식명과 세 식품군을 검증한다', () => {
  const meal = jobs['hangjeok-meal']
  expect(meal.module).toBe('hangjeok')
  const jpeg = btoa('\xff\xd8\xff\xe0test\xff\xd9')
  for (const invalid of [null, 'https://example.org', jpeg.repeat(4000), jpeg.slice(0, -4)]) expect(meal.read({ jpeg: invalid })).toBeNull()
  const parsed = meal.read({ jpeg, user: 'secret' })
  expect(parsed).toEqual({ jpeg })
  const params = buildParams(meal, parsed)
  expect(params.messages[0].content[0]).toMatchObject({ type: 'image', source: { media_type: 'image/jpeg', data: jpeg } })
  expect(JSON.stringify(params)).not.toContain('secret')
  const data = { dishes: '달걀, 밥', protein: true, veg: false, carb: true }
  expect(meal.check(data)).toEqual(data)
  expect(meal.check({ ...data, dishes: '' })).toBeNull()
  expect(meal.check({ ...data, veg: 'true' })).toBeNull()
})

test('극기 코칭은 집계만 허용한다', () => {
  const report = jobs['hangjeok-report']
  const counts = { days: 7, meals: 15, planned: 21, reviewed: 4, protein: 2, veg: 1, carb: 3, activeDays: 3, minutes: 120, sets: 14 }
  expect(report.read({ ...counts, name: '이름', jpeg: 'data' })).toEqual(counts)
  expect(report.read({ ...counts, days: 90 })).toBeNull()
  expect(report.read({ ...counts, activeDays: 8 })).toBeNull()
  expect(report.check({ review: '좋아요' })).toBeNull()
})
