import { PREVIEW_ME, PREVIEW_YOU, previewBackend, type GalpiBackend } from './backend'
import { draftFromKakao, type KakaoPlaceDoc } from './kakao-place'
import { localToday } from './courses'
import type { Course, Place, Tag } from './model'
import { placeSnapshot, type Share } from './shares'

/* Example data for the signed-out preview and the UI tests. Names are made up. */

const doc = (id: string, name: string, category: string, group: string, address: string, lat: number, lng: number): KakaoPlaceDoc => ({
  id, place_name: name, category_name: category, category_group_code: group, phone: '', address_name: address,
  road_address_name: '', x: String(lng), y: String(lat),
})

/** Stand-in for Kakao keyword search when the SDK is unavailable. */
export const SAMPLE_SEARCH: KakaoPlaceDoc[] = [
  doc('9000001', '예시 짬뽕 첨단점', '음식점 > 중식 > 중국요리', 'FD6', '광주 광산구 쌍암동 1', 35.2226, 126.8494),
  doc('9000002', '예시 국밥 상무점', '음식점 > 한식 > 국밥', 'FD6', '광주 서구 치평동 2', 35.1522, 126.8510),
  doc('9000003', '예시 카페 동명', '음식점 > 카페 > 커피전문점', 'CE7', '광주 동구 동명동 3', 35.1480, 126.9220),
  doc('9000004', '예시 미술관', '문화,예술 > 문화시설 > 미술관', 'CT1', '광주 북구 운암동 4', 35.1830, 126.8880),
  doc('9000005', '예시 전망대', '여행 > 관광,명소 > 전망대', 'AT4', '광주 동구 운림동 5', 35.1320, 126.9580),
  doc('9000006', '예시 방탈출 카페', '가정,생활 > 여가시설 > 방탈출카페', '', '광주 서구 화정동 6', 35.1420, 126.8690),
  doc('9000007', '예시 볼링장', '스포츠,레저 > 볼링장', '', '전남 목포시 옥암동 7', 34.8100, 126.4620),
  doc('9000008', '예시 짬뽕 본점', '음식점 > 중식 > 중국요리', 'FD6', '전북특별자치도 군산시 월명동 8', 35.9782, 126.7158),
  doc('9000009', '예시 한옥스테이', '여행 > 숙박 > 한옥스테이', 'AD5', '광주 동구 운림동 9', 35.1385, 126.9425),
]

export function searchSamples(query: string): KakaoPlaceDoc[] {
  const needle = query.replace(/\s+/g, '')
  if (!needle) return []
  return SAMPLE_SEARCH.filter(item => `${item.place_name}${item.category_name}${item.address_name}`.replace(/\s+/g, '').includes(needle))
}

export function sampleBackend(): GalpiBackend {
  const spaceId = 'space-sample'
  const placed = (index: number, createdBy: string, note = ''): Place => ({
    ...draftFromKakao(SAMPLE_SEARCH[index]), note, id: `place-sample-${index}`, spaceId, createdBy, createdAt: `2026-12-0${index + 1}T03:00:00Z`,
  })
  const tags: Tag[] = [
    { id: 'tag-jjam', spaceId, facet: 'category', label: '짬뽕', kind: 'mat' },
    { id: 'tag-night', spaceId, facet: 'category', label: '야경', kind: 'bol' },
    { id: 'tag-uni', spaceId, facet: 'person', label: '대학 친구들', kind: null },
  ]
  return previewBackend({
    spaces: [{ id: spaceId, name: '우리 갈피' }],
    members: [
      { spaceId, userId: PREVIEW_ME, role: 'owner', displayName: '나' },
      { spaceId, userId: PREVIEW_YOU, role: 'member', displayName: '짝꿍' },
    ],
    places: [placed(0, PREVIEW_ME, '통오징어 짬뽕이 유명해요.'), placed(1, PREVIEW_YOU), placed(3, PREVIEW_ME), placed(4, PREVIEW_YOU, '해 질 무렵에 가기'), placed(8, PREVIEW_YOU, '마당에서 별 보기')],
    tags,
    placeTags: [{ placeId: 'place-sample-0', tagId: 'tag-jjam' }, { placeId: 'place-sample-4', tagId: 'tag-night' }, { placeId: 'place-sample-1', tagId: 'tag-uni' }],
    // One course a week ahead and one done ten days ago, so the course screens have something to show.
    courses: [
      course('course-sample-next', '첨단에서 동명까지', shiftDays(7), 'planned', '점심 먹고 미술관, 해 질 때 전망대'),
      course('course-sample-done', '상무지구 국밥 산책', shiftDays(-10), 'done', ''),
    ],
    stops: [
      { id: 'stop-1', courseId: 'course-sample-next', placeId: 'place-sample-0', position: 1, startTime: '12:00', memo: '통오징어 짬뽕' },
      { id: 'stop-2', courseId: 'course-sample-next', placeId: 'place-sample-3', position: 2, startTime: '14:00', memo: '' },
      { id: 'stop-3', courseId: 'course-sample-next', placeId: 'place-sample-4', position: 3, startTime: '17:30', memo: '해 질 무렵' },
      { id: 'stop-4', courseId: 'course-sample-done', placeId: 'place-sample-1', position: 1, startTime: null, memo: '' },
    ],
    visits: [{ id: 'visit-sample-1', placeId: 'place-sample-1', visitedOn: shiftDays(-10), courseId: 'course-sample-done', createdBy: PREVIEW_YOU }],
    companions: [{ id: 'with-sample-1', visitId: 'visit-sample-1', userId: PREVIEW_ME, tagId: null }, { id: 'with-sample-2', visitId: 'visit-sample-1', userId: PREVIEW_YOU, tagId: null }],
    reviews: [{ id: 'review-sample-1', visitId: 'visit-sample-1', authorId: PREVIEW_YOU, rating: 4, body: '순대가 많아서 좋았어', updatedAt: `${shiftDays(-10)}T12:00:00.000Z` }],
    courseReviews: [{ courseId: 'course-sample-done', authorId: PREVIEW_YOU, rating: 4, body: '든든한 하루', updatedAt: `${shiftDays(-10)}T12:00:00.000Z` }],
    shares: sampleShares(),
  })

  /** Two waiting requests from a friend outside this space: a place, and a course whose second stop is already saved here. */
  function sampleShares(): Share[] {
    const loose = (index: number, note = ''): Place => ({ ...draftFromKakao(SAMPLE_SEARCH[index]), note, id: '', spaceId: '', createdBy: '', createdAt: '' })
    const burger = placeSnapshot({ ...draftFromKakao(doc('9000101', '예시 수제버거', '음식점 > 양식 > 햄버거', 'FD6', '광주 동구 동명동 11', 35.1475, 126.9235)),
      note: '감자튀김이 맛있어', id: '', spaceId: '', createdBy: '', createdAt: '' }, [{ label: '버거', kind: 'mat' }])
    const base = { fromUser: 'preview-friend', fromName: '민지', toUser: PREVIEW_ME, toEmail: 'me@example.invalid', status: 'pending' as const,
      acceptedSpace: null, respondedAt: null }
    return [
      { ...base, id: 'share-sample-place', itemKind: 'place', title: '예시 수제버거', payload: burger, message: '여기 꼭 가 봐', createdAt: `${shiftDays(-1)}T09:00:00.000Z` },
      { ...base, id: 'share-sample-course', itemKind: 'course', title: '동명동 반나절', message: '', createdAt: `${shiftDays(-2)}T09:00:00.000Z`,
        payload: { title: '동명동 반나절', course_date: null, memo: '천천히 걷기', stops: [
          { start_time: '13:00', memo: '점심', place: placeSnapshot(loose(2), []) },
          { start_time: '16:00', memo: '', place: placeSnapshot(loose(4), []) },
        ] } },
    ]
  }

  function course(id: string, title: string, courseDate: string, status: Course['status'], memo: string): Course {
    return { id, spaceId, title, courseDate, status, memo, createdBy: PREVIEW_ME, createdAt: `${courseDate}T00:00:00.000Z`, updatedAt: `${courseDate}T00:00:00.000Z` }
  }
}

function shiftDays(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return localToday(date)
}
