import { sampleItems } from './samples'

export const categories = {
  top: { label: '상의', fits: ['슬림', '레귤러', '오버'] },
  bottom: { label: '하의', fits: ['슬림', '스트레이트', '와이드'] },
  outer: { label: '아우터', fits: ['슬림', '레귤러', '오버'] },
  shoes: { label: '신발', fits: [] },
} as const

export type Category = keyof typeof categories
export const slots = Object.keys(categories) as Category[]
/** Outfit positions. The inner is a second top worn under the top (e.g. a shirt under a knit). */
export type Slot = Category | 'inner'
export const wearSlots: Slot[] = ['outer', 'top', 'inner', 'bottom', 'shoes']
export const slotCategory = (slot: Slot): Category => slot === 'inner' ? 'top' : slot
export const slotLabel = (slot: Slot) => slot === 'inner' ? '이너 상의' : categories[slot].label
/** Photo centre (x in frame widths, y in frame heights), photo width in frame widths, photo height ÷ width. */
export type Frame = { x: number; y: number; scale: number; aspect: number }
/** Garment measurements in centimetres, measured flat: 총장, 어깨너비, 가슴단면, 소매길이, 허리단면, 밑단단면. */
export type Measure = 'length' | 'shoulder' | 'chest' | 'sleeve' | 'waist' | 'hem'
export const measureLabels: Record<Measure, string> = {
  length: '총장', shoulder: '어깨너비', chest: '가슴단면', sleeve: '소매길이', waist: '허리단면', hem: '밑단단면',
}
export const measuresOf = (category: Category): Measure[] => category === 'bottom' ? ['length', 'waist', 'hem'] : category === 'shoes' ? [] : ['length', 'shoulder', 'chest', 'sleeve']
export type Item = {
  id: string
  name: string
  category: Category
  color: string
  fit: string
  warmth: string
  min: number | null
  max: number | null
  photo: string
  boardPhoto?: string
  /** The uploaded photo before its background was removed, kept so the cut can be redone. */
  originalPhoto?: string
  sourceUrl?: string
  photoEdited?: boolean
  /** Size-chart measurements, compared with the category's reference item. */
  measure?: Partial<Record<Measure, number>>
  /** How the photo sits in its category's guide frame; worked out from the photo when missing. */
  frame?: Frame
  /** Not bought yet (on the wishlist): can be tried on the mannequin but not recorded as worn. */
  status?: 'owned' | 'planned'
  /** Wishlist details, kept after purchase. */
  shopUrl?: string
  price?: number | null
  priority?: Priority
  memo?: string
  addedAt?: string
  purchasedAt?: string
  purchasePrice?: number | null
}
export const priorities = { high: '꼭 사고 싶음', normal: '보통', low: '언젠가' } as const
export type Priority = keyof typeof priorities
export type Outfit = Partial<Record<Slot, Item>>
export type Build = 'slim' | 'regular' | 'solid'
/** The avatar: height and shoulder width in centimetres, and build. */
export type Profile = { height: number; shoulder: number; build: Build }
export const defaultProfile: Profile = { height: 175, shoulder: 45, build: 'regular' }
export type Weather = {
  temp: number
  feels: number
  low: number
  high: number
  rain: number
  code: number
  date: string
  observedAt: string
  timezone: string
}
export type Wear = {
  id: string
  date: string
  outfit: Outfit
  weather: Weather | null
  feel: string
  note: string
}
export type Selection = Partial<Record<Slot, string>>
export type Preset = { id: string; outfit: Selection; createdAt: string }
export type Wardrobe = {
  items: Item[]; wears: Wear[]; presets: Preset[]; profile: Profile; samplesAdded?: boolean; basicsOffered?: boolean
  /** Per category, the well-fitting item other items' measurements are compared with. */
  references?: Partial<Record<Category, string>>
}

export const emptyWardrobe: Wardrobe = {
  items: sampleItems, wears: [], presets: [], samplesAdded: true, profile: defaultProfile,
}
export const feelings = ['추웠어요', '적당했어요', '더웠어요']
export const colors = ['#f4efe3', '#ccb69b', '#775343', '#853c49', '#8f9b78', '#3b566f', '#24272c']

export function readWardrobe(key: string): Wardrobe {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Wardrobe | null
    return saved ? normalizeWardrobe(saved) : emptyWardrobe
  } catch {
    return emptyWardrobe
  }
}

// Profiles saved before 2026-12-13 had a body shape and a face; map the shape onto build and shoulders.
function normalizeProfile(saved: unknown): Profile {
  const value = (saved ?? {}) as Partial<Profile> & { shape?: string }
  if (typeof value.height === 'number' && typeof value.shoulder === 'number' && value.build) return value as Profile
  if (value.shape === 'soft') return { ...defaultProfile, build: 'solid' }
  if (value.shape === 'broad') return { ...defaultProfile, shoulder: 49 }
  return defaultProfile
}

/** Brings a saved wardrobe up to the current shape (sample art, presets, avatar). */
export function normalizeWardrobe(saved: Wardrobe): Wardrobe {
  const profile = normalizeProfile(saved.profile)
  if (saved.samplesAdded) return {
    ...saved,
    profile,
    presets: saved.presets ?? [],
    items: saved.items.map(item => {
      const sample = sampleItems.find(candidate => candidate.id === item.id && candidate.photo === item.photo)
      return sample ? { ...item, boardPhoto: sample.boardPhoto } : item
    }),
  }
  return { ...saved, profile, presets: saved.presets ?? [], samplesAdded: true, items: [...saved.items, ...sampleItems] }
}

export function dateAtLocation(date: Date, timezone?: string) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(date)
}

export const recentDays = 7

export function comboKey(ids: Selection) {
  return wearSlots.map(slot => ids[slot] ?? '').join('|')
}

export function wearIds(wear: Wear): Selection {
  return Object.fromEntries(wearSlots.flatMap(slot => wear.outfit[slot] ? [[slot, wear.outfit[slot]!.id]] : []))
}

export function daysSince(date: string, today: string) {
  return Math.round((Date.parse(today) - Date.parse(date)) / 86400000)
}

export function ago(days: number) {
  if (days <= 0) return '오늘'
  if (days === 1) return '어제'
  return `${days}일 전`
}

export function outfitName(outfit: Outfit) {
  return wearSlots.flatMap(slot => outfit[slot]?.name ?? []).join(' · ')
}

export function description(code: number) {
  if (code === 0) return '맑음'
  if (code <= 2) return '구름 조금'
  if (code === 3) return '흐림'
  if (code <= 48) return '안개'
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return '눈'
  if (code >= 95) return '뇌우'
  return '비'
}

export async function getWeather(latitude: number, longitude: number, signal: AbortSignal): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
    current: 'temperature_2m,apparent_temperature,weather_code',
    daily: 'temperature_2m_min,temperature_2m_max,precipitation_probability_max',
    timezone: 'auto', forecast_days: '1',
  })
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal })
  if (!response.ok) throw new Error('날씨 응답 오류')
  const { current, daily, timezone } = await response.json()
  const result = {
    temp: current.temperature_2m, feels: current.apparent_temperature,
    low: daily.temperature_2m_min[0], high: daily.temperature_2m_max[0],
    rain: daily.precipitation_probability_max[0], code: current.weather_code,
    date: daily.time[0], observedAt: new Date().toISOString(), timezone,
  }
  if (![result.temp, result.feels, result.low, result.high, result.rain, result.code].every(Number.isFinite)) {
    throw new Error('날씨 데이터 누락')
  }
  return result
}
