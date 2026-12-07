import source from './legacy/matjip-shops.json' with { type: 'json' }
import { distanceM, normalizeName, type Place, type PlaceDraft, type Tag } from './model'

/** One shop of 곰찌의 맛집 도장깨기 (extracted once from its PAGES table). */
export type LegacyShop = { page: string; food: string; id: string; name: string; city: string; area: string; dong: string; lat: number; lng: number; off: string; tip: string; hours: string }
export type LegacyDraft = PlaceDraft & { food: string }

const GWANGJU_GU: [RegExp, string][] = [[/광산|첨단|수완/, '광산구'], [/서구|상무|화정|동천/, '서구'], [/북구|운암/, '북구'], [/동구|충장|서석/, '동구'], [/남구|봉선/, '남구']]
const COUNTIES = new Set(['고창', '화순', '장성', '담양', '무안'])

export function legacyRegion(shop: Pick<LegacyShop, 'city' | 'area' | 'dong'>, cityRegion: Record<string, string>) {
  const sido = cityRegion[shop.city] ?? shop.city
  if (shop.city === '광주') {
    const hit = GWANGJU_GU.find(([pattern]) => pattern.test(`${shop.area} ${shop.dong}`))
    return { sido: '광주', sigungu: hit?.[1] ?? '' }
  }
  return { sido, sigungu: `${shop.city}${COUNTIES.has(shop.city) ? '군' : '시'}` }
}

export function legacyNote(shop: Pick<LegacyShop, 'tip' | 'hours' | 'off'>) {
  return [shop.tip, shop.hours, shop.off && `${shop.off}요일 휴무`].filter(Boolean).join(' · ').slice(0, 1000)
}

export function legacyDrafts(shops: LegacyShop[] = source.shops, cityRegion: Record<string, string> = source.cityRegion): LegacyDraft[] {
  return shops.map(shop => {
    const region = legacyRegion(shop, cityRegion)
    return {
      kind: 'mat', name: shop.name, kakaoPlaceId: null, kakaoCategory: '', categoryGroup: '',
      address: [region.sido, region.sigungu, shop.dong].filter(Boolean).join(' '), roadAddress: '', phone: '',
      lat: shop.lat, lng: shop.lng, regionSido: region.sido, regionSigungu: region.sigungu,
      note: legacyNote(shop), photoUrl: '', photoThumb: '', source: 'legacy', food: shop.food,
    }
  })
}

/** Same name (ignoring spaces and case) within 150 m counts as the same place. */
export function isSamePlace(a: Pick<PlaceDraft, 'name' | 'lat' | 'lng'>, b: Pick<PlaceDraft, 'name' | 'lat' | 'lng'>) {
  return normalizeName(a.name) === normalizeName(b.name) && distanceM(a, b) <= 150
}

export type LegacyPlan = { add: LegacyDraft[]; skipped: number; newFoods: string[] }

/** What a legacy import would add to a space, leaving out shops already there. */
export function planLegacyImport(existing: Place[], tags: Tag[], drafts: LegacyDraft[] = legacyDrafts()): LegacyPlan {
  const add: LegacyDraft[] = []
  for (const draft of drafts) {
    if (existing.some(place => isSamePlace(place, draft)) || add.some(other => isSamePlace(other, draft))) continue
    add.push(draft)
  }
  const foods = [...new Set(add.map(draft => draft.food))]
  const newFoods = foods.filter(food => !tags.some(tag => tag.facet === 'category' && tag.label === food))
  return { add, skipped: drafts.length - add.length, newFoods }
}

export const LEGACY_SOURCE_URL = source.source
export const LEGACY_COUNT = source.shops.length
