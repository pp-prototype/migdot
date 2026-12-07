import type { Kind, PlaceDraft } from './model'

/** One document of a Kakao Local keyword search (fields arrive as strings). */
export type KakaoPlaceDoc = {
  id: string
  place_name: string
  category_name: string
  category_group_code: string
  category_group_name?: string
  phone: string
  address_name: string
  road_address_name: string
  x: string
  y: string
  place_url?: string
  distance?: string
}

const MAT_GROUPS = new Set(['FD6', 'CE7'])
const BOL_GROUPS = new Set(['AT4', 'CT1'])
const SWIM_GROUPS = new Set(['AD5'])

/** 맛갈피 for food and cafés, 볼갈피 for sights and culture, 쉼갈피 for places to stay, 놀갈피 for everything else. */
export function kindOf(groupCode: string, categoryName = ''): Kind {
  if (MAT_GROUPS.has(groupCode)) return 'mat'
  if (BOL_GROUPS.has(groupCode)) return 'bol'
  if (SWIM_GROUPS.has(groupCode)) return 'swim'
  if (groupCode) return 'nol'
  const levels = categoryName.split('>').map(level => level.trim())
  const top = levels[0] ?? ''
  if (levels.includes('숙박')) return 'swim'
  if (top === '음식점') return 'mat'
  if (top === '여행' || top === '문화,예술') return 'bol'
  return 'nol'
}

const SIDO: Record<string, string> = {
  서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 광주광역시: '광주',
  대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종', 경기도: '경기', 강원도: '강원',
  강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북',
  전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주특별자치도: '제주',
}
export const normalizeSido = (sido: string) => SIDO[sido] ?? sido

/** '광주 광산구 쌍암동 683' → 광주 / 광산구, '경기 성남시 분당구 정자동' → 경기 / 성남시 분당구. */
export function regionOf(address: string): { sido: string; sigungu: string } {
  const [first = '', second = '', third = ''] = address.trim().split(/\s+/)
  // Kakao now writes the merged 전남광주통합특별시. Its 구 are the former 광주 districts; the rest is former 전남,
  // which keeps chips in line with older places and the 맛집 도장깨기 list.
  const sido = first === '전남광주통합특별시' ? (/구$/.test(second) ? '광주' : '전남') : normalizeSido(first)
  if (/시$/.test(second) && /구$/.test(third)) return { sido, sigungu: `${second} ${third}` }
  return { sido, sigungu: /(시|군|구)$/.test(second) ? second : '' }
}

/** Second level of a Kakao category path ('음식점 > 중식 > 중국요리' → '중식'). */
export function categoryDetail(categoryName: string): string {
  const parts = categoryName.split('>').map(part => part.trim()).filter(Boolean)
  return parts[1] ?? parts[0] ?? ''
}

export function draftFromKakao(doc: KakaoPlaceDoc): PlaceDraft {
  const region = regionOf(doc.address_name || doc.road_address_name)
  return {
    kind: kindOf(doc.category_group_code, doc.category_name),
    name: doc.place_name.trim().slice(0, 100),
    kakaoPlaceId: /^[0-9]{1,20}$/.test(doc.id) ? doc.id : null,
    kakaoCategory: doc.category_name.slice(0, 200),
    categoryGroup: doc.category_group_code.slice(0, 10),
    address: doc.address_name.slice(0, 200),
    roadAddress: doc.road_address_name.slice(0, 200),
    phone: doc.phone.slice(0, 30),
    lat: Number(doc.y),
    lng: Number(doc.x),
    regionSido: region.sido,
    regionSigungu: region.sigungu,
    note: '', photoUrl: '', photoThumb: '',
    source: 'kakao',
  }
}
