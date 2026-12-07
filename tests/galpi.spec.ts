import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { categoryDetail, draftFromKakao, kindOf, regionOf, type KakaoPlaceDoc } from '../src/modules/galpi/kakao-place'
import { applyFilter, chipsFor, DEFAULT_FILTER, josa, kindCounts, parseFilter, wentLabel, writeFilter, type Filter } from '../src/modules/galpi/filters'
import { formatRating, placeRatings, placeSummary, visitCounts } from '../src/modules/galpi/visits'
import { randomId } from '../src/shared/lib/uuid'
import { isSamePlace, LEGACY_COUNT, legacyDrafts, legacyNote, legacyRegion, planLegacyImport } from '../src/modules/galpi/legacy'
import { photoQuery, savedPhoto, type Companion, type Course, type Member, type Place, type PlaceTag, type Review, type Tag, type Visit } from '../src/modules/galpi/model'
import { addStop, courseGroup, courseRoute, formatCourseDate, formatDistance, formatLeg, formatMinutes, groupCourses, kakaoRouteUrl, legBetween, moveStop, removeStop } from '../src/modules/galpi/courses'
import { KakaoRefused, parsePhotoRequest, searchPhotos } from '../supabase/functions/galpi-photos/kakao-image'
import { KakaoRefused as RouteRefused, findRoadLegs, parseRouteRequest, thinPath } from '../supabase/functions/galpi-route/kakao-route'

function kakaoDoc(patch: Partial<KakaoPlaceDoc> = {}): KakaoPlaceDoc {
  return { id: '26338954', place_name: '짬뽕로맨스', category_name: '음식점 > 중식 > 중국요리', category_group_code: 'FD6', phone: '062-000-0000',
    address_name: '광주 광산구 쌍암동 683-3', road_address_name: '광주 광산구 첨단중앙로 1', x: '126.8522', y: '35.2257', ...patch }
}
function place(id: string, patch: Partial<Place> = {}): Place {
  return { id, spaceId: 's', createdBy: 'me', createdAt: '2026-12-07T00:00:00Z', kind: 'mat', name: `장소 ${id}`, kakaoPlaceId: null,
    kakaoCategory: '', categoryGroup: '', address: '', roadAddress: '', phone: '', lat: 35.15, lng: 126.85,
    regionSido: '광주', regionSigungu: '서구', note: '', photoUrl: '', photoThumb: '', source: 'kakao', ...patch }
}
const members: Member[] = [{ spaceId: 's', userId: 'me', role: 'owner', displayName: '나' }, { spaceId: 's', userId: 'you', role: 'member', displayName: '짝꿍' }]

test.describe('갈피 카카오 장소 변환', () => {
  test('카테고리 그룹으로 갈래를 고른다', () => {
    expect(kindOf('FD6')).toBe('mat')
    expect(kindOf('CE7')).toBe('mat')
    expect(kindOf('AT4')).toBe('bol')
    expect(kindOf('CT1')).toBe('bol')
    expect(kindOf('AD5')).toBe('swim')
    expect(kindOf('', '여행 > 숙박 > 펜션')).toBe('swim')
    expect(kindOf('PK6')).toBe('nol')
    expect(kindOf('', '음식점 > 분식')).toBe('mat')
    expect(kindOf('', '여행 > 관광,명소 > 전망대')).toBe('bol')
    expect(kindOf('', '스포츠,레저 > 볼링장')).toBe('nol')
  })

  test('주소에서 시도와 시군구를 뽑는다', () => {
    expect(regionOf('광주 광산구 쌍암동 683-3')).toEqual({ sido: '광주', sigungu: '광산구' })
    expect(regionOf('경기 성남시 분당구 정자동 1')).toEqual({ sido: '경기', sigungu: '성남시 분당구' })
    expect(regionOf('전북특별자치도 군산시 월명동 1')).toEqual({ sido: '전북', sigungu: '군산시' })
    expect(regionOf('세종특별자치시 조치원읍 1')).toEqual({ sido: '세종', sigungu: '' })
    expect(regionOf('')).toEqual({ sido: '', sigungu: '' })
    expect(regionOf('전남광주통합특별시 광산구 쌍암동 655-5')).toEqual({ sido: '광주', sigungu: '광산구' })
    expect(regionOf('전남광주통합특별시 여수시 웅천동 1')).toEqual({ sido: '전남', sigungu: '여수시' })
  })

  test('카테고리 두 번째 단계를 칩으로 쓴다', () => {
    expect(categoryDetail('음식점 > 중식 > 중국요리')).toBe('중식')
    expect(categoryDetail('카페')).toBe('카페')
    expect(categoryDetail('')).toBe('')
  })

  test('검색 결과를 저장할 갈피로 바꾼다', () => {
    const draft = draftFromKakao(kakaoDoc())
    expect(draft).toMatchObject({ kind: 'mat', name: '짬뽕로맨스', kakaoPlaceId: '26338954', lat: 35.2257, lng: 126.8522, regionSido: '광주', regionSigungu: '광산구', source: 'kakao' })
    expect(draftFromKakao(kakaoDoc({ id: 'abc' })).kakaoPlaceId).toBeNull()
    expect(draftFromKakao(kakaoDoc({ address_name: '', road_address_name: '서울 종로구 세종대로 1' })).regionSido).toBe('서울')
  })
})

test.describe('갈피 필터', () => {
  const tags: Tag[] = [
    { id: 'jjam', spaceId: 's', facet: 'category', label: '짬뽕', kind: 'mat' },
    { id: 'view', spaceId: 's', facet: 'category', label: '야경', kind: 'bol' },
    { id: 'uni', spaceId: 's', facet: 'person', label: '대학 친구들', kind: null },
  ]
  const places = [
    place('a', { name: '짬뽕로맨스', regionSigungu: '광산구', kakaoCategory: '음식점 > 중식 > 중국요리' }),
    place('b', { name: '국밥집', regionSigungu: '서구', kakaoCategory: '음식점 > 한식 > 국밥', createdBy: 'you', note: '순대 많이' }),
    place('c', { kind: 'bol', name: '무등산 전망대', regionSigungu: '북구', kakaoCategory: '여행 > 관광,명소 > 전망대' }),
    place('d', { kind: 'nol', name: '볼링장', regionSido: '전남', regionSigungu: '목포시', kakaoCategory: '스포츠,레저 > 볼링장' }),
  ]
  const placeTags: PlaceTag[] = [{ placeId: 'a', tagId: 'jjam' }, { placeId: 'c', tagId: 'view' }, { placeId: 'b', tagId: 'uni' }]
  const ctx = { members, tags, placeTags }
  const f = (patch: Partial<Filter>): Filter => ({ ...DEFAULT_FILTER, ...patch })
  const names = (list: Place[]) => list.map(item => item.name)

  test('갈래, 검색어, 칩을 함께 적용한다', () => {
    expect(names(applyFilter(places, f({ kind: 'mat' }), ctx))).toEqual(['짬뽕로맨스', '국밥집'])
    expect(names(applyFilter(places, f({ chip: 'r:광주' }), ctx))).toEqual(['짬뽕로맨스', '국밥집', '무등산 전망대'])
    expect(names(applyFilter(places, f({ chip: 'r:광주 서구' }), ctx))).toEqual(['국밥집'])
    expect(names(applyFilter(places, f({ chip: 'k:중식' }), ctx))).toEqual(['짬뽕로맨스'])
    expect(names(applyFilter(places, f({ chip: 't:uni' }), ctx))).toEqual(['국밥집'])
    expect(names(applyFilter(places, f({ chip: 'm:you' }), ctx))).toEqual(['국밥집'])
    expect(names(applyFilter(places, f({ q: '순대' }), ctx))).toEqual(['국밥집'])
    expect(names(applyFilter(places, f({ q: '짬 뽕' }), ctx))).toEqual(['짬뽕로맨스'])
    expect(names(applyFilter(places, f({ q: '야경' }), ctx))).toEqual(['무등산 전망대'])
  })

  test('광주 안의 구는 광주를 고른 뒤에만 칩으로 나온다', () => {
    expect(chipsFor(places, f({ tab: 'region' }), ctx).map(chip => `${chip.label}${chip.count}`)).toEqual(['광주3', '전남1'])
    const chips = chipsFor(places, f({ tab: 'region', chip: 'r:광주' }), ctx)
    expect(chips.filter(chip => chip.level === 2).map(chip => chip.id)).toEqual(['r:광주 광산구', 'r:광주 북구', 'r:광주 서구'])
  })

  test('카테고리 칩은 고른 갈래의 태그만 보여준다', () => {
    const all = chipsFor(places, f({ tab: 'category' }), ctx).map(chip => chip.label)
    expect(all.slice(0, 2).sort()).toEqual(['야경', '짬뽕'])
    expect(all).toContain('중식')
    const mat = chipsFor(places, f({ tab: 'category', kind: 'mat' }), ctx).map(chip => chip.label)
    expect(mat).toContain('짬뽕')
    expect(mat).not.toContain('야경')
    expect(mat).not.toContain('여행')
  })

  test('사람 칩은 멤버별 갈피와 함께 간 사람 태그다', () => {
    expect(chipsFor(places, f({ tab: 'person' }), ctx).map(chip => `${chip.label}${chip.count}`)).toEqual(['나의 갈피3', '짝꿍의 갈피1', '대학 친구들1'])
  })

  test('필터를 URL에 쓰고 다시 읽는다', () => {
    const params = writeFilter(new URLSearchParams('place=x'), f({ kind: 'mat', tab: 'category', chip: 't:jjam', q: '국' }))
    expect(params.toString()).toBe('place=x&kind=mat&tab=category&chip=t%3Ajjam&q=%EA%B5%AD')
    expect(parseFilter(params)).toEqual({ kind: 'mat', tab: 'category', chip: 't:jjam', q: '국' })
    // Typing keeps the space between words; a blank box drops the parameter.
    expect(parseFilter(writeFilter(params, f({ q: '국 ' }))).q).toBe('국 ')
    expect(writeFilter(params, f({ q: '  ' })).has('q')).toBe(false)
    expect(writeFilter(params, DEFAULT_FILTER).toString()).toBe('place=x')
    expect(parseFilter(new URLSearchParams('kind=eat&tab=money'))).toEqual(DEFAULT_FILTER)
  })

  test('함께 간 사람으로도 거른다: 멤버는 "…과 간 곳", 사람 태그는 붙인 곳과 함께 간 곳', () => {
    const visits: Visit[] = [{ id: 'v1', placeId: 'c', visitedOn: '2026-12-01', courseId: null, createdBy: 'me' }]
    const companions: Companion[] = [{ id: 'w1', visitId: 'v1', userId: 'you', tagId: null }, { id: 'w2', visitId: 'v1', userId: null, tagId: 'uni' }]
    const withVisits = { ...ctx, visits, companions }
    expect(chipsFor(places, f({ tab: 'person' }), withVisits).map(chip => `${chip.label}${chip.count}`))
      .toEqual(['나의 갈피3', '짝꿍의 갈피1', '짝꿍과 간 곳1', '대학 친구들2'])
    expect(names(applyFilter(places, f({ chip: 'w:you' }), withVisits))).toEqual(['무등산 전망대'])
    expect(names(applyFilter(places, f({ chip: 't:uni' }), withVisits))).toEqual(['국밥집', '무등산 전망대'])
    expect(wentLabel('짝꿍')).toBe('짝꿍과 간 곳')
    expect(wentLabel('민지')).toBe('민지와 간 곳')
    expect(wentLabel('Sam')).toBe('Sam와(과) 간 곳')
    expect(josa('민지', '이', '가')).toBe('가')
    expect(josa('지훈', '이', '가')).toBe('이')
  })

  test('갈피 요약: 간 횟수, 마지막 날, 함께 간 사람, 나의 별점과 후기', () => {
    const visits: Visit[] = [
      { id: 'v1', placeId: 'a', visitedOn: '2026-11-01', courseId: null, createdBy: 'me' },
      { id: 'v2', placeId: 'a', visitedOn: '2026-12-01', courseId: null, createdBy: 'me' },
      { id: 'v3', placeId: 'b', visitedOn: '2026-12-02', courseId: null, createdBy: 'me' },
    ]
    const review = (id: string, visitId: string, authorId: string, rating: number, body: string): Review => ({ id, visitId, authorId, rating, body, updatedAt: '' })
    const summary = placeSummary('a', {
      visits, members, tags,
      reviews: [review('r1', 'v1', 'me', 4, '좋았어'), review('r2', 'v2', 'me', 5, ''), review('r3', 'v2', 'you', 2, '별로')],
      companions: [{ id: 'w1', visitId: 'v1', userId: 'you', tagId: null }, { id: 'w2', visitId: 'v2', userId: 'you', tagId: null }, { id: 'w3', visitId: 'v2', userId: null, tagId: 'uni' }],
    }, 'me')
    expect(summary.count).toBe(2)
    expect(summary.last).toBe('2026-12-01')
    expect(summary.people.map(person => `${person.label}${person.times}`)).toEqual(['짝꿍2', '대학 친구들1'])
    expect(summary.myAverage).toBe(4.5)
    expect(summary.mine.map(item => item.review.id)).toEqual(['r2', 'r1'])
    expect(visitCounts(visits).get('a')).toBe(2)
    expect(summary.rating).toEqual({ average: 3.7, count: 3 })
  })

  test('갈피마다 모든 멤버의 후기로 별점 평균을 낸다', () => {
    const visits: Visit[] = [
      { id: 'v1', placeId: 'a', visitedOn: '2026-11-01', courseId: null, createdBy: 'me' },
      { id: 'v2', placeId: 'a', visitedOn: '2026-12-01', courseId: 'c', createdBy: 'me' },
      { id: 'v3', placeId: 'b', visitedOn: '2026-12-02', courseId: null, createdBy: 'me' },
    ]
    const review = (visitId: string, authorId: string, rating: number): Review => ({ id: `${visitId}${authorId}`, visitId, authorId, rating, body: '', updatedAt: '' })
    const ratings = placeRatings(visits, [review('v1', 'me', 5), review('v1', 'you', 4), review('v2', 'me', 4), review('v3', 'you', 2), review('gone', 'me', 1)])
    expect(ratings.get('a')).toEqual({ average: 4.3, count: 3 })
    expect(ratings.get('b')).toEqual({ average: 2, count: 1 })
    expect(ratings.has('c')).toBe(false)
    expect(formatRating(2)).toBe('2.0')
  })

  test('갈래별 개수를 센다', () => {
    expect(kindCounts(places)).toEqual({ all: 4, mat: 2, bol: 1, nol: 1, swim: 0 })
  })
})

test.describe('맛집 도장깨기 가져오기', () => {
  test('가게 133곳을 맛갈피로 바꾼다', () => {
    const drafts = legacyDrafts()
    expect(LEGACY_COUNT).toBe(133)
    expect(drafts).toHaveLength(133)
    expect(drafts.every(draft => draft.kind === 'mat' && draft.source === 'legacy')).toBe(true)
    expect(new Set(drafts.map(draft => draft.food))).toEqual(new Set(['짬뽕', '국밥', '돈까스']))
    expect(drafts.every(draft => draft.regionSido && draft.regionSigungu)).toBe(true)
  })

  test('도시와 구역 이름으로 지역을 정한다', () => {
    const regions = { 광주: '광주', 군산: '전북', 고창: '전북' }
    expect(legacyRegion({ city: '광주', area: '첨단·광산', dong: '' }, regions)).toEqual({ sido: '광주', sigungu: '광산구' })
    expect(legacyRegion({ city: '광주', area: '', dong: '서석동' }, regions)).toEqual({ sido: '광주', sigungu: '동구' })
    expect(legacyRegion({ city: '군산', area: '', dong: '월명동' }, regions)).toEqual({ sido: '전북', sigungu: '군산시' })
    expect(legacyRegion({ city: '고창', area: '', dong: '' }, regions)).toEqual({ sido: '전북', sigungu: '고창군' })
  })

  test('소개, 영업시간, 휴무를 메모로 합친다', () => {
    expect(legacyNote({ tip: '국물이 진해요.', hours: '~24시', off: '월' })).toBe('국물이 진해요. · ~24시 · 월요일 휴무')
    expect(legacyNote({ tip: '', hours: '', off: '' })).toBe('')
  })

  test('이미 있는 가게는 다시 넣지 않는다', () => {
    const drafts = legacyDrafts().slice(0, 3)
    const existing = [place('x', { name: drafts[0].name.replace(/ /g, ''), lat: drafts[0].lat + 0.0005, lng: drafts[0].lng })]
    const tags: Tag[] = [{ id: 't', spaceId: 's', facet: 'category', label: '짬뽕', kind: 'mat' }]
    const plan = planLegacyImport(existing, tags, [...drafts, drafts[1]])
    expect(plan.add.map(draft => draft.name)).toEqual([drafts[1].name, drafts[2].name])
    expect(plan.skipped).toBe(2)
    expect(plan.newFoods).toEqual([])
    expect(planLegacyImport(existing, [], drafts).newFoods).toEqual(['짬뽕'])
  })

  test('이름이 같아도 멀리 떨어지면 다른 곳이다', () => {
    expect(isSamePlace({ name: '보배반점', lat: 35.2, lng: 126.8 }, { name: '보배 반점', lat: 35.2005, lng: 126.8 })).toBe(true)
    expect(isSamePlace({ name: '보배반점', lat: 35.2, lng: 126.8 }, { name: '보배반점', lat: 35.21, lng: 126.8 })).toBe(false)
  })
})

const places = (page: Page) => page.getByRole('list', { name: '갈피 목록' })
const results = (page: Page) => page.getByRole('list', { name: '검색 결과' })

test('사진 파일 이름의 UUID는 randomUUID가 없는 http 주소에서도 만들어진다', () => {
  const original = crypto.randomUUID
  try {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    const ids = new Set(Array.from({ length: 50 }, () => randomId()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  } finally {
    Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true })
  }
})

test.describe('갈피 도로 경로', () => {
  const a = { lat: 35.2, lng: 126.85 }, b = { lat: 35.15, lng: 126.92 }

  test('Edge Function 한 파일 안의 길찾기 코드가 kakao-route.ts와 같다', () => {
    const read = (name: string) => readFileSync(new URL(`../supabase/functions/galpi-route/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    const shared = read('kakao-route.ts').split('\n').slice(2).join('\n').trim()
    const index = read('index.ts')
    const start = index.indexOf('\n', index.indexOf('// --- shared:')) + 1
    expect(index.slice(start, index.indexOf('\n// --- end shared ---')).trim()).toBe(shared)
    expect(index).not.toMatch(/from '\.\//)
  })

  test('요청은 한국 안의 좌표 쌍 11개까지만 받는다', () => {
    expect(parseRouteRequest({ legs: [[a, b]] })).toEqual({ legs: [[a, b]] })
    expect(parseRouteRequest({ legs: [] })).toBeNull()
    expect(parseRouteRequest({ legs: Array.from({ length: 12 }, () => [a, b]) })).toBeNull()
    expect(parseRouteRequest({ legs: [[a, { lat: 51.5, lng: -0.1 }]] })).toBeNull()
    expect(parseRouteRequest({ legs: [[a]] })).toBeNull()
  })

  test('카카오모빌리티 응답을 거리·시간·선으로 바꾸고, 못 찾은 구간은 비운다', async () => {
    const urls: string[] = []
    const fetcher = (async (url: string) => {
      urls.push(url)
      if (url.includes('destination=126.92')) return new Response(JSON.stringify({ routes: [{ result_code: 0, summary: { distance: 9100, duration: 1260 },
        sections: [{ roads: [{ vertexes: [126.85, 35.2, 126.88, 35.18] }, { vertexes: [126.92, 35.15] }] }] }] }))
      return new Response(JSON.stringify({ routes: [{ result_code: 104, result_msg: '출발지와 도착지가 너무 가까워요' }] }))
    }) as typeof fetch
    const legs = await findRoadLegs('key', { legs: [[a, b], [b, a]] }, fetcher)
    expect(legs[0]).toEqual({ meters: 9100, seconds: 1260, path: [[35.2, 126.85], [35.18, 126.88], [35.15, 126.92]] })
    expect(legs[1]).toBeNull()
    expect(urls[0]).toContain('origin=126.85,35.2&destination=126.92,35.15')
  })

  test('키가 거절되면 이유와 함께 실패한다', async () => {
    const fetcher = (async () => new Response(JSON.stringify({ msg: 'App(x) disabled OPEN_MAP_AND_LOCAL service.' }), { status: 401 })) as typeof fetch
    await expect(findRoadLegs('key', { legs: [[a, b]] }, fetcher)).rejects.toBeInstanceOf(RouteRefused)
  })

  test('긴 선은 처음과 끝을 지키며 줄인다', () => {
    const path = Array.from({ length: 1000 }, (_, index) => [index, index] as [number, number])
    const thin = thinPath(path, 10)
    expect(thin).toHaveLength(10)
    expect(thin[0]).toEqual([0, 0])
    expect(thin[9]).toEqual([999, 999])
  })

  test('차로 가는 구간은 도로 경로로, 걷는 구간은 어림으로 합친다', () => {
    const near = { lat: 35.2005, lng: 126.8505 }
    const road = { meters: 9100, seconds: 1260, path: [[35.18, 126.88]] as [number, number][] }
    const route = courseRoute([near, a, b], [null, road])
    expect(route.legs[0]).toMatchObject({ mode: 'walk' })
    expect(route.legs[0].road).toBeUndefined()
    expect(route.legs[1]).toEqual({ meters: 9100, mode: 'car', minutes: 21, road: true })
    expect(route.path).toEqual([near, a, { lat: 35.18, lng: 126.88 }, b])
    expect(route.measured).toBe(true)
    expect(formatLeg(route.legs[1])).toBe('9.1km · 차로 약 21분')
    expect(courseRoute([a, b]).measured).toBe(false)
  })
})

test.describe('갈피 썸네일', () => {
  test('Edge Function 한 파일 안의 검색 코드가 kakao-image.ts와 같다', () => {
    const read = (name: string) => readFileSync(new URL(`../supabase/functions/galpi-photos/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    const shared = read('kakao-image.ts').split('\n').slice(2).join('\n').trim()
    const index = read('index.ts')
    const start = index.indexOf('\n', index.indexOf('// --- shared:')) + 1
    expect(index.slice(start, index.indexOf('\n// --- end shared ---')).trim()).toBe(shared)
    expect(index).not.toMatch(/from '\.\//)
  })

  test('카카오가 키를 거절하면 빈 목록 대신 이유와 함께 실패한다', async () => {
    const fetcher = (async () => Response.json({ errorType: 'AccessDeniedError', message: 'ip mismatched!' }, { status: 401 })) as unknown as typeof fetch
    const failure = await searchPhotos('KEY', { queries: ['a', 'b'], size: 1 }, fetcher).catch(error => error)
    expect(failure).toBeInstanceOf(KakaoRefused)
    expect(failure.message).toBe('ip mismatched!')
  })

  test('지역과 이름으로 이미지 검색어를 만든다', () => {
    expect(photoQuery({ name: '장가계양꼬치', regionSido: '광주', regionSigungu: '광산구' })).toBe('광산구 장가계양꼬치')
    expect(photoQuery({ name: '바다 전망대', regionSido: '제주', regionSigungu: '' })).toBe('제주 바다 전망대')
    expect(savedPhoto({ photoUrl: '', photoThumb: '' })).toBeNull()
    expect(savedPhoto({ photoUrl: '', photoThumb: 'https://t/1' })?.thumb).toBe('https://t/1')
  })

  test('요청은 검색어 1–15개, 사진 1–10장만 받는다', () => {
    expect(parsePhotoRequest({ queries: [' 광산구 짬뽕 ', '광산구 짬뽕'] })).toEqual({ queries: ['광산구 짬뽕'], size: 1 })
    expect(parsePhotoRequest({ queries: ['a'], size: 8 })).toEqual({ queries: ['a'], size: 8 })
    expect(parsePhotoRequest({ queries: [] })).toBeNull()
    expect(parsePhotoRequest({ queries: Array.from({ length: 16 }, (_, i) => `q${i}`) })).toBeNull()
    expect(parsePhotoRequest({ queries: ['a'], size: 11 })).toBeNull()
    expect(parsePhotoRequest({ queries: [''] })).toBeNull()
    expect(parsePhotoRequest({ queries: ['x'.repeat(81)] })).toBeNull()
    expect(parsePhotoRequest(null)).toBeNull()
  })

  test('카카오 이미지 검색 결과에서 https 사진만 남기고, 실패한 검색어는 빈 목록이다', async () => {
    const seen: { url: string; auth: string }[] = []
    const fetcher = (async (input: string, init?: RequestInit) => {
      seen.push({ url: input, auth: (init?.headers as Record<string, string>).Authorization })
      if (input.includes(encodeURIComponent('실패'))) return new Response('nope', { status: 500 })
      return Response.json({ documents: [
        { thumbnail_url: 'https://search1.kakaocdn.net/argon/1', image_url: 'http://blog.example/1.jpg', doc_url: 'https://blog.example/1', display_sitename: '블로그' },
        { thumbnail_url: 'http://insecure/2', image_url: 'https://img.example/2.jpg' },
        { thumbnail_url: 'https://search1.kakaocdn.net/argon/3', image_url: 'https://img.example/3.jpg' },
      ] })
    }) as typeof fetch
    const results = await searchPhotos('KEY', { queries: ['광산구 짬뽕', '실패'], size: 3 }, fetcher)
    expect(results['광산구 짬뽕']).toEqual([
      { thumb: 'https://search1.kakaocdn.net/argon/1', image: '', link: 'https://blog.example/1', site: '블로그' },
      { thumb: 'https://search1.kakaocdn.net/argon/3', image: 'https://img.example/3.jpg', link: '', site: '' },
    ])
    expect(results['실패']).toEqual([])
    expect(seen[0].auth).toBe('KakaoAK KEY')
    expect(seen[0].url).toContain('size=3')
  })
})

test.describe('갈피 코스 계산', () => {
  const stop = (placeId: string) => ({ placeId, startTime: null, memo: '' })

  test('들를 곳을 옮기고, 더하고, 뺀다', () => {
    const stops = [stop('a'), stop('b'), stop('c')]
    expect(moveStop(stops, 2, -1).map(item => item.placeId)).toEqual(['a', 'c', 'b'])
    expect(moveStop(stops, 0, -1)).toBe(stops)
    expect(moveStop(stops, 2, 1)).toBe(stops)
    expect(addStop(stops, 'a').map(item => item.placeId)).toEqual(['a', 'b', 'c', 'a'])
    const full = Array.from({ length: 12 }, (_, i) => stop(`p${i}`))
    expect(addStop(full, 'x')).toBe(full)
    expect(removeStop(stops, 1).map(item => item.placeId)).toEqual(['a', 'c'])
  })

  test('가까우면 도보, 멀면 차로 시간을 어림한다', () => {
    const near = legBetween({ lat: 35.15, lng: 126.85 }, { lat: 35.1545, lng: 126.85 })
    expect(near.mode).toBe('walk')
    expect(near.meters).toBeGreaterThan(600)
    expect(near.meters).toBeLessThan(700)
    expect(near.minutes).toBe(9)
    const far = legBetween({ lat: 35.15, lng: 126.85 }, { lat: 35.2, lng: 126.85 })
    expect(far.mode).toBe('car')
    expect(far.minutes).toBe(14)
    expect(formatLeg(near)).toBe('약 650m · 도보 9분')
    expect(formatDistance(7230)).toBe('7.2km')
    expect(formatMinutes(65)).toBe('1시간 5분')
    expect(formatMinutes(120)).toBe('2시간')
  })

  test('코스를 다가오는 · 언젠가 · 지난 계획 · 다녀온 · 취소로 나눈다', () => {
    const today = '2026-12-07'
    const course = (id: string, courseDate: string | null, status: Course['status'] = 'planned'): Course =>
      ({ id, spaceId: 's', title: id, courseDate, status, memo: '', createdBy: 'me', createdAt: '', updatedAt: `2026-12-0${id.length}` })
    expect(courseGroup(course('a', '2026-12-07'), today)).toBe('upcoming')
    expect(courseGroup(course('a', '2026-12-06'), today)).toBe('past')
    expect(courseGroup(course('a', null), today)).toBe('someday')
    expect(courseGroup(course('a', '2026-12-01', 'done'), today)).toBe('done')
    expect(courseGroup(course('a', '2026-12-20', 'cancelled'), today)).toBe('cancelled')
    const groups = groupCourses([course('late', '2026-12-30'), course('soon', '2026-12-10'), course('old', '2026-11-01', 'done'), course('new', '2026-12-01', 'done')], today)
    expect(groups.upcoming.map(item => item.id)).toEqual(['soon', 'late'])
    expect(groups.done.map(item => item.id)).toEqual(['new', 'old'])
  })

  test('날짜는 요일과 함께, 올해가 아니면 연도도 쓴다', () => {
    expect(formatCourseDate('2026-12-14', '2026-12-07')).toBe('12월 14일 (월)')
    expect(formatCourseDate('2027-01-02', '2026-12-07')).toBe('2027년 1월 2일 (토)')
    expect(formatCourseDate(null, '2026-12-07')).toBe('날짜 미정')
  })

  test('카카오맵 길찾기 링크를 만든다', () => {
    expect(kakaoRouteUrl({ name: '짬뽕, 첨단', lat: 35.2, lng: 126.8 }, { name: '미술관', lat: 35.1, lng: 126.9 }))
      .toBe(`https://map.kakao.com/link/from/${encodeURIComponent('짬뽕  첨단')},35.2,126.8/to/${encodeURIComponent('미술관')},35.1,126.9`)
  })
})

test.describe('갈피 화면 (미리보기)', () => {
  test('갈래와 탭으로 걸러 보고, URL에 남긴다', async ({ page }) => {
    await page.goto('/galpi')
    await expect(page.getByRole('heading', { name: '갈피', level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: '갈피 위치 (간이 지도)' })).toBeVisible()
    await expect(page.getByText('갈피 5곳')).toBeVisible()

    await page.getByRole('radio', { name: /맛갈피/ }).click()
    await expect(page).toHaveURL(/kind=mat/)
    await expect(page.getByText('갈피 2곳')).toBeVisible()

    await page.getByRole('tab', { name: '카테고리' }).click()
    await page.getByRole('button', { name: /^짬뽕/ }).click()
    await expect(page.getByText('갈피 1곳')).toBeVisible()
    await expect(places(page).getByRole('button', { name: /예시 짬뽕 첨단점/ })).toBeVisible()

    await page.reload()
    await expect(page.getByText('갈피 1곳')).toBeVisible()
    await expect(page.getByRole('button', { name: /^짬뽕/ })).toHaveAttribute('aria-pressed', 'true')

    await page.getByRole('radio', { name: /전체/ }).click()
    await page.getByRole('tab', { name: '사람' }).click()
    await page.getByRole('button', { name: /짝꿍의 갈피/ }).click()
    await expect(page.getByText('갈피 3곳')).toBeVisible()
    await page.getByRole('tab', { name: '지역' }).click()
    await page.getByRole('button', { name: /^광주/ }).click()
    await expect(page.getByRole('button', { name: /^광산구/ })).toBeVisible()
    await page.getByLabel('갈피 검색').fill('해 질')
    await expect(page.getByText('갈피 1곳')).toBeVisible()
  })

  test('검색해서 내용을 확인하고 갈피를 꽂은 뒤 고치고 뺀다', async ({ page }) => {
    await page.goto('/galpi')
    await page.getByRole('button', { name: '갈피 꽂기' }).click()
    await page.getByLabel('장소 검색어').fill('방탈출')
    await page.getByRole('button', { name: '검색', exact: true }).click()
    const hit = results(page).getByRole('button', { name: /예시 방탈출 카페/ })
    await expect(hit).toContainText('여가시설')
    await expect(hit).toContainText('광주 서구 화정동 6')
    await expect(hit.locator('[data-photo]')).toHaveAttribute('data-photo', 'no')
    await hit.click()
    await expect(page.getByText('이 장소로 찾은 사진이 없어요')).toBeVisible()
    await expect(page.getByRole('radio', { name: '놀갈피' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: '갈피 꽂기', exact: true }).click()
    await expect(page.getByText('예시 방탈출 카페을(를) 놀갈피에 꽂았어요')).toBeVisible()
    await expect(hit).toContainText('꽂아 둠')

    await page.getByRole('button', { name: '꽂아 둔 갈피 열기' }).click()
    await expect(page.getByRole('heading', { name: '예시 방탈출 카페' })).toBeVisible()
    await page.getByRole('group', { name: '함께 갈 사람' }).getByRole('button', { name: '대학 친구들' }).click()
    await expect(page.getByRole('group', { name: '함께 갈 사람' }).getByRole('button', { name: '대학 친구들' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('카테고리 태그 추가').fill('비 오는 날')
    await page.getByLabel('카테고리 태그 추가').press('Enter')
    await expect(page.getByRole('button', { name: '비 오는 날' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('메모').fill('주말 저녁 예약')
    await page.getByRole('button', { name: '메모 저장' }).click()
    await expect(page.getByText('메모를 저장했어요')).toBeVisible()
    await page.getByRole('radio', { name: '볼갈피' }).click()
    await expect(page.getByText('볼갈피로 옮겼어요')).toBeVisible()

    await page.getByRole('button', { name: '목록' }).click()
    await page.getByRole('radio', { name: /볼갈피/ }).click()
    await expect(places(page).getByRole('button', { name: /예시 방탈출 카페.*볼갈피/ })).toBeVisible()

    await places(page).getByRole('button', { name: /예시 방탈출 카페/ }).click()
    await expect(page.getByLabel('메모')).toHaveValue('주말 저녁 예약')
    await expect(page.getByRole('group', { name: '함께 갈 사람' }).getByRole('button', { name: '대학 친구들' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: '이 갈피 빼기' }).click()
    await page.getByRole('button', { name: '한 번 더 누르면 빠져요' }).click()
    await expect(places(page).getByRole('button', { name: /예시 방탈출 카페/ })).toHaveCount(0)
    await expect(page.getByText('갈피 2곳')).toBeVisible()
  })

  test('설정에서 초대하고 맛집 도장깨기 목록을 가져온다', async ({ page }) => {
    await page.goto('/galpi/settings')
    await page.getByLabel('상대의 MIG DOT 로그인 이메일').fill('friend@example.com')
    await page.getByLabel('이 갈피에서 부를 이름').fill('친구')
    await page.getByRole('button', { name: '초대하기' }).click()
    await expect(page.getByText('초대했어요', { exact: false })).toBeVisible()
    await expect(page.getByRole('list').getByText('친구', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '133곳 가져오기' }).click()
    await expect(page.getByText('133곳을 가져왔어요')).toBeVisible()
    await expect(page.getByRole('button', { name: /곳 가져오기/ })).toHaveCount(0)
    await expect(page.getByText(/국밥.*· 맛갈피/)).toBeVisible()

    await page.getByRole('link', { name: '지도' }).click()
    await expect(page.getByRole('radio', { name: /맛갈피/ })).toContainText('135')
    await page.getByRole('tab', { name: '카테고리' }).click()
    await page.getByRole('button', { name: /^돈까스/ }).click()
    await expect(page.getByText(/갈피 \d+곳/)).toBeVisible()
  })

  test('갈피가 많아도 페이지는 화면 높이에 머물고, 목록은 두 칸 정사각 카드로 그 안에서 스크롤한다', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/galpi/settings')
    await page.getByRole('button', { name: '133곳 가져오기' }).click()
    await expect(page.getByText('133곳을 가져왔어요')).toBeVisible()
    await page.getByRole('link', { name: '지도' }).click()
    await expect(page.getByText('갈피 138곳')).toBeVisible()

    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight)
    expect(pageHeight).toBeLessThan(900 + 400)
    const list = places(page)
    const scroller = list.locator('xpath=ancestor::div[1]')
    const sizes = await scroller.evaluate(node => ({ scroll: node.scrollHeight, client: node.clientHeight }))
    expect(sizes.scroll).toBeGreaterThan(sizes.client * 3)

    const [first, second, third] = await Promise.all([0, 1, 2].map(index => list.getByRole('button').nth(index).boundingBox()))
    expect(first && second && third).toBeTruthy()
    expect(Math.abs(first!.y - second!.y)).toBeLessThan(1)
    expect(third!.y).toBeGreaterThan(first!.y + first!.height - 1)
    expect(Math.abs(first!.width - first!.height)).toBeLessThan(2)
  })

  test('코스를 만들어 갈피를 엮고, 순서를 바꾸고, 다녀온 뒤 후기를 남긴다', async ({ page }) => {
    await page.goto('/galpi/courses')
    await expect(page.getByRole('heading', { name: /다가오는 코스/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /첨단에서 동명까지.*3곳/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /다녀온 코스/ })).toBeVisible()

    await page.getByLabel('코스 이름').fill('비 오는 날 코스')
    await page.getByRole('button', { name: '코스 만들기' }).click()
    await expect(page.getByLabel('코스 이름')).toHaveValue('비 오는 날 코스')
    await expect(page.getByText('아직 들를 곳이 없어요', { exact: false })).toBeVisible()

    await page.getByRole('button', { name: '갈피 더하기' }).click()
    await page.getByRole('button', { name: '예시 국밥 상무점 더하기' }).click()
    await expect(page.getByText('예시 국밥 상무점을(를) 1번째로 넣었어요')).toBeVisible()
    await page.getByLabel('더할 갈피 찾기').fill('미술관')
    await page.getByRole('button', { name: '예시 미술관 더하기' }).click()
    await expect(page.getByText('예시 미술관을(를) 2번째로 넣었어요')).toBeVisible()
    const stops = page.getByRole('list', { name: '들를 곳' }).locator(':scope > li')
    await expect(stops).toHaveCount(2)
    await expect(stops.nth(1)).toContainText(/약 .+ · (도보|차로) /)
    await expect(page.getByText(/2곳 · 약 /)).toBeVisible()

    await page.getByRole('button', { name: '예시 미술관 위로' }).click()
    await expect(stops.first()).toContainText('예시 미술관')
    await page.getByLabel('예시 미술관 시각').fill('13:00')
    await expect(page.getByLabel('예시 미술관 시각')).toHaveValue('13:00')

    await page.getByRole('button', { name: '다녀왔어요' }).click()
    await page.getByRole('button', { name: '다녀옴으로 저장' }).click()
    await expect(page.getByRole('heading', { name: '코스 후기' })).toBeVisible()
    await page.getByRole('radiogroup', { name: '코스 별점' }).getByRole('radio', { name: '5점' }).click()
    await page.getByRole('textbox', { name: '코스 후기' }).fill('비가 와도 좋았어')
    await page.getByRole('region', { name: '코스 후기' }).getByRole('button', { name: '후기 남기기' }).click()
    await expect(page.getByText('후기를 남겼어요')).toBeVisible()
    await page.getByRole('radiogroup', { name: '예시 미술관 별점' }).getByRole('radio', { name: '4점' }).click()
    await page.getByLabel('예시 미술관 후기').fill('조용했다')
    await page.getByLabel('예시 미술관 후기').press('Enter')

    await page.getByRole('link', { name: '지도' }).click()
    await page.getByRole('radio', { name: '다녀옴' }).click()
    await expect(places(page).getByRole('button')).toHaveCount(2)
    await places(page).getByRole('button', { name: /예시 미술관/ }).click()
    await expect(page.getByRole('heading', { name: '다녀온 기록' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: '예시 미술관 별점' }).getByRole('radio', { name: '4점' })).toBeChecked()

    await page.getByRole('button', { name: '넣기', exact: true }).click()
    await expect(page.getByText('첨단에서 동명까지에 넣었어요')).toBeVisible()
    await page.getByRole('link', { name: '첨단에서 동명까지' }).click()
    await expect(page.getByRole('list', { name: '들를 곳' }).locator(':scope > li')).toHaveCount(4)

    await page.getByRole('button', { name: '코스 지우기' }).click()
    await page.getByRole('button', { name: '한 번 더 누르면 지워져요' }).click()
    await expect(page).toHaveURL(/\/galpi\/courses$/)
    await expect(page.getByRole('link', { name: /첨단에서 동명까지/ })).toHaveCount(0)
  })

  test('코스 없이 방문을 기록하고 후기에 사진을 올린다', async ({ page }) => {
    await page.goto('/galpi')
    await places(page).getByRole('button', { name: /예시 전망대/ }).click()
    const visits = page.getByRole('region', { name: '다녀온 기록' })
    await visits.getByLabel('다녀온 날').fill('2026-12-01')
    await visits.getByRole('button', { name: '방문 기록하기' }).click()
    await expect(visits.getByText('방문을 기록했어요')).toBeVisible()
    const visit = visits.getByRole('listitem', { name: '12월 1일 (화) 방문' })
    await expect(visit.getByText('후기를 남기면 사진을 올릴 수 있어요')).toBeVisible()

    await visit.getByRole('radiogroup', { name: '예시 전망대 별점' }).getByRole('radio', { name: '5점' }).click()
    await visit.getByLabel('예시 전망대 후기').fill('노을이 예뻤다')
    await visit.getByRole('button', { name: '후기 남기기' }).click()
    await expect(visit.getByRole('button', { name: '기록 지우기' })).toHaveCount(0)

    const png = await page.evaluate(async () => {
      const canvas = document.createElement('canvas'); canvas.width = 2400; canvas.height = 1200
      const context = canvas.getContext('2d')!; context.fillStyle = '#b8392a'; context.fillRect(0, 0, 2400, 1200)
      const blob = await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!), 'image/png'))
      return [...new Uint8Array(await blob.arrayBuffer())]
    })
    await visit.getByLabel('예시 전망대 사진 고르기').setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: Buffer.from(png) })
    const photos = visit.getByRole('list', { name: '예시 전망대 사진' })
    await expect(photos.locator('img')).toHaveCount(1)
    await expect(visit.getByRole('button', { name: '사진 올리기 (1/10)' })).toBeVisible()

    await photos.getByRole('button', { name: '예시 전망대 사진 1 크게 보기' }).click()
    const viewer = page.getByRole('dialog', { name: '예시 전망대 사진' })
    await expect(viewer.locator('img')).toHaveJSProperty('naturalWidth', 1600)
    await viewer.getByRole('button', { name: '이 사진 지우기' }).click()
    await expect(viewer).toHaveCount(0)
    await expect(visit.getByRole('button', { name: '사진 올리기 (0/10)' })).toBeVisible()
  })

  test('방문마다 함께 간 사람을 고르고, 갈피에 간 횟수와 나의 후기를 모아 본다', async ({ page }) => {
    await page.goto('/galpi')
    await expect(places(page).getByRole('button', { name: /예시 국밥 상무점.*1번 다녀옴/ })).toBeVisible()
    await expect(places(page).getByRole('button', { name: /예시 국밥 상무점/ }).getByLabel('별점 평균 4.0점, 후기 1개')).toBeVisible()
    await expect(places(page).getByRole('button', { name: /예시 짬뽕 첨단점/ }).getByLabel(/별점 평균/)).toHaveCount(0)
    await places(page).getByRole('button', { name: /예시 전망대/ }).click()
    await expect(page.getByRole('region', { name: '다녀온 요약' })).toHaveCount(0)

    const visits = page.getByRole('region', { name: '다녀온 기록' })
    const picker = visits.getByRole('group', { name: '함께 간 사람', exact: true })
    await expect(picker.getByRole('button', { name: '나', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await picker.getByRole('button', { name: '짝꿍' }).click()
    await picker.getByLabel('함께 간 사람 이름 더하기').fill('엄마')
    await picker.getByLabel('함께 간 사람 이름 더하기').press('Enter')
    await expect(picker.getByRole('button', { name: '엄마' })).toHaveAttribute('aria-pressed', 'true')
    await visits.getByLabel('다녀온 날').fill('2026-12-01')
    await visits.getByRole('button', { name: '방문 기록하기' }).click()

    const summary = page.getByRole('region', { name: '다녀온 요약' })
    await expect(summary).toContainText('1번 다녀옴')
    await expect(summary).toContainText('함께 간 사람 나, 엄마, 짝꿍')

    const visit = visits.getByRole('listitem', { name: '12월 1일 (화) 방문' })
    const went = visit.getByRole('group', { name: '예시 전망대 함께 간 사람' })
    await went.getByRole('button', { name: '짝꿍' }).click()
    await expect(went.getByRole('button', { name: '짝꿍' })).toHaveAttribute('aria-pressed', 'false')
    await expect(summary).toContainText('함께 간 사람 나, 엄마')

    await visit.getByRole('radiogroup', { name: '예시 전망대 별점' }).getByRole('radio', { name: '4점' }).click()
    await visit.getByLabel('예시 전망대 후기').fill('바람이 셌다')
    await visit.getByRole('button', { name: '후기 남기기' }).click()
    await expect(summary.getByRole('list', { name: '나의 후기' })).toContainText('바람이 셌다')
    await expect(summary).toContainText('모두의 별점')
    await expect(summary).toContainText('4.0 · 후기 1개')
    await expect(summary).toContainText('나의 별점')

    await page.getByRole('button', { name: '목록' }).click()
    await expect(places(page).getByRole('button', { name: /예시 전망대.*1번 다녀옴/ })).toBeVisible()
    await expect(places(page).getByRole('button', { name: /예시 전망대/ }).getByLabel('별점 평균 4.0점, 후기 1개')).toBeVisible()
    await page.getByRole('tab', { name: '사람' }).click()
    await page.getByRole('button', { name: /^엄마/ }).click()
    await expect(page.getByText('갈피 1곳')).toBeVisible()
    await page.getByRole('button', { name: /^짝꿍과 간 곳/ }).click()
    await expect(places(page).getByRole('button', { name: /예시 국밥 상무점/ })).toBeVisible()
  })

  test('받은 공유를 미리 보고 받거나 거절하고, 갈피를 골라 공유 요청을 보낸다', async ({ page }) => {
    await page.goto('/galpi')
    await page.getByRole('link', { name: '공유, 받은 요청 2개' }).click()
    const received = page.getByRole('list', { name: '받은 공유' })
    const course = received.getByRole('form', { name: '민지가 보낸 동명동 반나절' })
    await expect(course.getByRole('listitem')).toHaveText([/13:00 예시 카페 동명/, /16:00 예시 전망대/])
    await course.getByRole('button', { name: '받기' }).click()
    await received.getByRole('link', { name: '우리 갈피에 넣었어요' }).click()
    await expect(page).toHaveURL(/\/galpi\/courses\//)
    await expect(page.getByLabel('코스 이름')).toHaveValue('동명동 반나절')
    await expect(page.getByRole('list', { name: '들를 곳' }).locator(':scope > li')).toHaveCount(2)

    await page.getByRole('link', { name: '공유, 받은 요청 1개' }).click()
    const place = received.getByRole('form', { name: '민지가 보낸 예시 수제버거' })
    await expect(place).toContainText('여기 꼭 가 봐')
    await expect(place).toContainText('#버거')
    await place.getByRole('button', { name: '거절' }).click()
    await expect(page.getByText('기다리는 공유가 없어요')).toBeVisible()
    await expect(page.getByRole('link', { name: '공유', exact: true })).toBeVisible()
    await page.getByText('답한 공유 2').click()
    await expect(page.getByText(/예시 수제버거 · 민지 · 거절/)).toBeVisible()

    await page.getByRole('link', { name: '지도' }).click()
    await expect(page.getByText('갈피 6곳')).toBeVisible()
    await places(page).getByRole('button', { name: /예시 카페 동명/ }).click()
    await expect(page.getByText(/민지에게서 받음/)).toBeVisible()

    await page.getByRole('button', { name: '목록' }).click()
    await places(page).getByRole('button', { name: /예시 짬뽕 첨단점/ }).click()
    await page.getByRole('button', { name: '공유 요청 보내기' }).click()
    const form = page.getByRole('form', { name: '예시 짬뽕 첨단점 공유 요청' })
    await expect(form).toContainText('방문, 후기, 함께 간 사람은 보내지 않아요')
    await form.getByLabel('받는 사람 이메일').fill('friend@example.invalid')
    await form.getByLabel('한 줄 메시지').fill('짬뽕 먹자')
    await form.getByRole('button', { name: '보내기' }).click()
    await expect(page.getByText('friend@example.invalid에게 예시 짬뽕 첨단점 공유 요청을 보냈어요')).toBeVisible()

    await page.getByRole('link', { name: '공유', exact: true }).click()
    const sent = page.getByRole('list', { name: '보낸 공유' })
    await expect(sent).toContainText('예시 짬뽕 첨단점')
    await expect(sent).toContainText('기다리는 중')
    await sent.getByRole('button', { name: '취소' }).click()
    await expect(sent).toContainText('취소')
    await expect(sent.getByRole('button', { name: '취소' })).toHaveCount(0)
  })

  test('들를 곳을 끌어서 순서를 바꾼다', async ({ page }) => {
    await page.goto('/galpi/courses')
    await page.getByRole('link', { name: /첨단에서 동명까지/ }).click()
    const stops = page.getByRole('list', { name: '들를 곳' }).locator(':scope > li')
    await expect(stops.first()).toContainText('예시 짬뽕 첨단점')
    const handle = page.getByRole('button', { name: '예시 짬뽕 첨단점 끌어서 옮기기' })
    const box = (await handle.boundingBox())!
    const target = (await stops.nth(2).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, target.y + target.height - 4, { steps: 8 })
    await page.mouse.up()
    await expect(page.getByText('예시 짬뽕 첨단점을(를) 3번째로 옮겼어요')).toBeVisible()
    await expect(stops.nth(2)).toContainText('예시 짬뽕 첨단점')
    await expect(stops.first()).toContainText('예시 미술관')
  })

  test('모바일 폭에서 가로로 넘치지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 })
    await page.goto('/galpi')
    await expect(page.getByText('갈피 5곳')).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
