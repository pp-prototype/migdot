import { KIND_LABEL, normalizeName, type Kind, type Place } from './model'

/** A place as it travels inside a share: no ids, no authors, no visits. */
export type PlaceSnapshot = {
  name: string; kind: Kind; kakao_place_id: string; kakao_category: string; category_group: string
  address: string; road_address: string; phone: string; lat: number; lng: number
  region_sido: string; region_sigungu: string; note: string; photo_url: string; photo_thumb: string
  tags: { label: string; kind: Kind | null }[]
}
export type CourseSnapshot = { title: string; course_date: string | null; memo: string; stops: { start_time: string | null; memo: string; place: PlaceSnapshot }[] }

export type ShareStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'
export type Share = {
  id: string; fromUser: string; fromName: string; toUser: string; toEmail: string
  message: string; status: ShareStatus; acceptedSpace: string | null; createdAt: string; respondedAt: string | null
} & ({ itemKind: 'place'; title: string; payload: PlaceSnapshot } | { itemKind: 'course'; title: string; payload: CourseSnapshot })

export const SHARE_STATUS_LABEL: Record<ShareStatus, string> = { pending: '기다리는 중', accepted: '받음', declined: '거절', cancelled: '취소' }
export const SHARE_MESSAGE_MAX = 200

/** The same snapshot the database builds (app_private.galpi_place_snapshot), for the preview backend. */
export function placeSnapshot(place: Place, categoryTags: { label: string; kind: Kind | null }[]): PlaceSnapshot {
  return {
    name: place.name, kind: place.kind, kakao_place_id: place.kakaoPlaceId ?? '', kakao_category: place.kakaoCategory,
    category_group: place.categoryGroup, address: place.address, road_address: place.roadAddress, phone: place.phone,
    lat: place.lat, lng: place.lng, region_sido: place.regionSido, region_sigungu: place.regionSigungu, note: place.note,
    photo_url: place.photoUrl, photo_thumb: place.photoThumb, tags: [...categoryTags].sort((a, b) => a.label.localeCompare(b.label)),
  }
}

/** The place in a space that a snapshot stands for: the same Kakao place, or the same name within about 50 m. */
export function findSamePlace(places: Place[], snapshot: PlaceSnapshot): Place | undefined {
  return places.find(place => (snapshot.kakao_place_id && place.kakaoPlaceId === snapshot.kakao_place_id)
    || (normalizeName(place.name) === normalizeName(snapshot.name)
      && Math.abs(place.lat - snapshot.lat) < 0.00045 && Math.abs(place.lng - snapshot.lng) < 0.00055))
}

/** One line under a share's title: what it is and where. */
export function shareSummary(share: Share) {
  if (share.itemKind === 'place') {
    const place = share.payload
    return [KIND_LABEL[place.kind], [place.region_sido, place.region_sigungu].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
  }
  const stops = share.payload.stops
  return [`코스 · ${stops.length}곳`, stops.slice(0, 4).map(stop => stop.place.name).join(' → ') + (stops.length > 4 ? ' …' : '')].join(' · ')
}

