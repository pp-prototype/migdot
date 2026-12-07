import { PREVIEW_ME, PREVIEW_YOU, previewBackend, type GalpiBackend } from './backend'
import { draftFromKakao, type KakaoPlaceDoc } from './kakao-place'
import type { Place, Tag } from './model'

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
    places: [placed(0, PREVIEW_ME, '통오징어 짬뽕이 유명해요.'), placed(1, PREVIEW_YOU), placed(3, PREVIEW_ME), placed(4, PREVIEW_YOU, '해 질 무렵에 가기')],
    tags,
    placeTags: [{ placeId: 'place-sample-0', tagId: 'tag-jjam' }, { placeId: 'place-sample-4', tagId: 'tag-night' }, { placeId: 'place-sample-1', tagId: 'tag-uni' }],
  })
}
