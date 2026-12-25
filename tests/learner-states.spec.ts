import { expect, test } from '@playwright/test'
import { agoLabel, daysBetween, lastActivity, recap, seoulDay, topicState } from '../src/modules/post-it-learner/topic-state'

// The same cases as supabase/tests/learning-topic-states.sql, on the app side.
test.describe('주제 상태 규칙', () => {
  const now = '2026-12-23T03:00:00Z' // 12:00 in Seoul
  test('서울 날짜로 14일이 지나면 멈춤이다', () => {
    expect(seoulDay('2026-12-22T15:30:00Z')).toBe('2026-12-23')
    expect(daysBetween('2026-12-09T14:59:00Z', now)).toBe(14)
    expect(daysBetween('2026-12-09T15:00:00Z', now)).toBe(13)
    const topic = { created_at: '2026-11-13T03:00:00Z' }
    expect(topicState(topic, '2026-12-20T03:00:00Z', now)).toBe('open')
    expect(topicState(topic, '2026-12-08T03:00:00Z', now)).toBe('stalled')
    expect(topicState(topic, '2026-12-09T03:00:00Z', now)).toBe('stalled')
    expect(topicState(topic, '2026-12-10T03:00:00Z', now)).toBe('open')
    expect(topicState(topic, null, now)).toBe('stalled')
    expect(topicState({ created_at: '2026-12-15T03:00:00Z' }, null, now)).toBe('open')
  })

  test('다시 연 때와 닫은 결과가 상태를 정한다', () => {
    const reopened = { created_at: '2026-10-01T00:00:00Z', reopened_at: '2026-12-20T00:00:00Z' }
    expect(lastActivity(reopened, '2026-11-01T00:00:00Z')).toBe('2026-12-20T00:00:00Z')
    expect(topicState(reopened, '2026-11-01T00:00:00Z', now)).toBe('open')
    expect(topicState({ created_at: '2026-10-01T00:00:00Z', outcome: 'released' }, null, now)).toBe('released')
    expect(topicState({ created_at: '2026-10-01T00:00:00Z', outcome: 'success' }, '2026-12-22T00:00:00Z', now)).toBe('success')
  })

  test('지난 날을 조용히 말한다', () => {
    expect(agoLabel('2026-12-23T00:00:00Z', now)).toBe('오늘')
    expect(agoLabel('2026-12-22T03:00:00Z', now)).toBe('어제')
    expect(agoLabel('2026-12-11T03:00:00Z', now)).toBe('12일 전')
  })

  test('책거리 리캡은 기간, 장수, 붙인 날 수, 첫 장과 마지막 장을 센다', () => {
    const notes = [
      { id: 'c', created_at: '2026-12-10T05:00:00Z', registration_number: 3, photos: [{ url: 'one' }, { url: 'two' }] },
      { id: 'a', created_at: '2026-12-01T05:00:00Z', registration_number: 1, photos: [] },
      { id: 'b', created_at: '2026-12-01T09:00:00Z', registration_number: 2, photos: [] },
    ]
    const result = recap({ created_at: '2026-11-30T05:00:00Z', closed_at: '2026-12-12T05:00:00Z' }, notes)
    expect(result).toMatchObject({ spanDays: 13, count: 3, activeDays: 2 })
    expect(result.first?.id).toBe('a')
    expect(result.last?.id).toBe('c')
    expect(result.photos.map(photo => [photo.number, photo.url])).toEqual([[3, 'one'], [3, 'two']])
    expect(recap({ created_at: '2026-12-01T00:00:00Z' }, [notes[1]]).last).toBeNull()
  })
})
