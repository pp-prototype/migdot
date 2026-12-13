import type { Photo } from '../../../supabase/functions/galpi-photos/kakao-image.ts'

/** 갈래: what a saved place is for. */
export type Kind = 'mat' | 'bol' | 'nol' | 'swim'
export const KINDS: Kind[] = ['mat', 'bol', 'nol', 'swim']
export const KIND_LABEL: Record<Kind, string> = { mat: '맛갈피', bol: '볼갈피', nol: '놀갈피', swim: '쉼갈피' }
export const KIND_HINT: Record<Kind, string> = { mat: '먹고 마시는 곳', bol: '보러 가는 곳', nol: '놀고 즐기는 곳', swim: '쉬어 가는 곳' }

export type Facet = 'category' | 'person' | 'custom'
export const FACET_LABEL: Record<Facet, string> = { category: '카테고리', person: '사람', custom: '기타' }
/** On a place, person tags mean who we want to go with; who actually went is recorded per visit. */
export const PLACE_FACET_LABEL: Record<Facet, string> = { ...FACET_LABEL, person: '함께 갈 사람' }

export type Space = { id: string; name: string }
export type Member = { spaceId: string; userId: string; role: 'owner' | 'member'; displayName: string }

export type PlaceSource = 'kakao' | 'legacy' | 'manual' | 'shared'

/** Everything needed to save a place; the store adds id, author and time. */
export type PlaceDraft = {
  kind: Kind
  name: string
  kakaoPlaceId: string | null
  kakaoCategory: string
  categoryGroup: string
  address: string
  roadAddress: string
  phone: string
  lat: number
  lng: number
  regionSido: string
  regionSigungu: string
  note: string
  /** Picked from Kakao image search: the full image and the Kakao CDN thumbnail. Empty when none was chosen. */
  photoUrl: string
  photoThumb: string
  source: PlaceSource
}

/** `sharedFrom` names who sent a place that arrived through a share request. */
export type Place = PlaceDraft & { id: string; spaceId: string; createdBy: string; createdAt: string; sharedFrom?: string }
export type Tag = { id: string; spaceId: string; facet: Facet; label: string; kind: Kind | null }
export type PlaceTag = { placeId: string; tagId: string }

export type CourseStatus = 'planned' | 'done' | 'cancelled'
export type Course = { id: string; spaceId: string; title: string; courseDate: string | null; status: CourseStatus; memo: string; createdBy: string; createdAt: string; updatedAt: string }
export type CourseDraft = { title: string; courseDate: string | null; memo: string }
export type CoursePatch = Partial<CourseDraft & { status: CourseStatus }>
/** One place in a course. startTime is "HH:MM" or null. */
export type StopDraft = { placeId: string; startTime: string | null; memo: string }
export type Stop = StopDraft & { id: string; courseId: string; position: number }
export type Visit = { id: string; placeId: string; visitedOn: string; courseId: string | null; createdBy: string }
export type Review = { id: string; visitId: string; authorId: string; rating: number; body: string; updatedAt: string }
/** Who went on a visit: a member of the space, or one of its person tags. */
export type Companion = { id: string; visitId: string; userId: string | null; tagId: string | null }
export type CompanionPick = { userId: string } | { tagId: string }
export type ReviewPhoto = { id: string; reviewId: string; path: string; width: number; height: number; position: number; createdBy: string }
export type CourseReview = { courseId: string; authorId: string; rating: number; body: string; updatedAt: string }

export type SpaceData = {
  space: Space; members: Member[]; places: Place[]; tags: Tag[]; placeTags: PlaceTag[]
  courses: Course[]; stops: Stop[]; visits: Visit[]; reviews: Review[]; courseReviews: CourseReview[]; reviewPhotos: ReviewPhoto[]; companions: Companion[]
}

export type PlacePatch = Partial<Pick<PlaceDraft, 'kind' | 'name' | 'note' | 'photoUrl' | 'photoThumb'>>

export const LIMITS = { spaceName: 40, displayName: 20, placeName: 100, note: 1000, tagLabel: 30, courseTitle: 60, courseMemo: 1000, stopMemo: 200, stops: 12, review: 300, courseReview: 1000, reviewPhotos: 10 } as const
export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = { planned: '계획', done: '다녀옴', cancelled: '취소' }

export function kakaoPlaceUrl(place: Pick<PlaceDraft, 'kakaoPlaceId' | 'name' | 'lat' | 'lng'>): string {
  if (place.kakaoPlaceId) return `https://place.map.kakao.com/${place.kakaoPlaceId}`
  return `https://map.kakao.com/link/map/${encodeURIComponent(place.name)},${place.lat},${place.lng}`
}

/** Distance in metres between two coordinates (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371000, rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(h))
}

export const normalizeName = (name: string) => name.replace(/\s+/g, '').toLowerCase()

/** What to type into image search for a place: "광산구 장가계양꼬치". */
export function photoQuery(place: { name: string; regionSido: string; regionSigungu: string }): string {
  return [place.regionSigungu || place.regionSido, place.name].filter(Boolean).join(' ').slice(0, 80)
}

/** The photo a place shows: the one it saved, else none. */
export const savedPhoto = (place: { photoUrl: string; photoThumb: string }): Photo | null =>
  place.photoUrl || place.photoThumb ? { image: place.photoUrl, thumb: place.photoThumb, link: '', site: '' } : null
