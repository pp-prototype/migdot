import type { KakaoPlaceDoc } from './kakao-place'

/* Just the parts of the Kakao Maps JS SDK that 갈피 uses (the SDK ships no types). */
export type LatLng = { getLat(): number; getLng(): number }
export type LatLngBounds = { extend(point: LatLng): void }
export interface KakaoMap {
  setBounds(bounds: LatLngBounds, top?: number, right?: number, bottom?: number, left?: number): void
  setCenter(point: LatLng): void
  panTo(point: LatLng): void
  getCenter(): LatLng
  setLevel(level: number): void
  getLevel(): number
  relayout(): void
  addControl(control: unknown, position: unknown): void
}
export interface Overlay { setMap(map: KakaoMap | null): void; setZIndex(z: number): void }
export interface Clusterer { addMarkers(markers: Overlay[]): void; clear(): void; setMap(map: KakaoMap | null): void }
export type ClustererOptions = {
  map: KakaoMap; averageCenter?: boolean; minLevel?: number; gridSize?: number; minClusterSize?: number
  styles?: Record<string, string>[]; calculator?: number[]
}
export type PlacesStatus = 'OK' | 'ZERO_RESULT' | 'ERROR'
export interface KakaoMaps {
  load(callback: () => void): void
  LatLng: new (lat: number, lng: number) => LatLng
  LatLngBounds: new () => LatLngBounds
  Map: new (container: HTMLElement, options: { center: LatLng; level: number }) => KakaoMap
  CustomOverlay: new (options: { position: LatLng; content: HTMLElement; xAnchor?: number; yAnchor?: number; zIndex?: number; clickable?: boolean }) => Overlay
  ZoomControl: new () => unknown
  Polyline: new (options: { path: LatLng[]; strokeWeight?: number; strokeColor?: string; strokeOpacity?: number; strokeStyle?: string; zIndex?: number }) => Overlay
  MarkerClusterer: new (options: ClustererOptions) => Clusterer
  ControlPosition: { RIGHT: unknown }
  services: {
    Places: new () => {
      keywordSearch(query: string, callback: (docs: KakaoPlaceDoc[], status: PlacesStatus, pagination: { hasNextPage: boolean }) => void,
        options?: { location?: LatLng; radius?: number; sort?: string; page?: number; size?: number }): void
    }
    Status: Record<PlacesStatus, PlacesStatus>
    SortBy: { ACCURACY: string; DISTANCE: string }
  }
}

declare global {
  interface Window { kakao?: { maps?: KakaoMaps } }
}

export const kakaoKey = () => (import.meta.env.VITE_KAKAO_MAP_APP_KEY as string | undefined)?.trim() ?? ''

let loading: Promise<KakaoMaps | null> | null = null

/**
 * Loads the SDK once. Resolves to null when there is no key, the domain is not registered with Kakao
 * (the SDK URL then answers with an error document), or it does not answer in time.
 */
export function loadKakao(timeoutMs = 8000): Promise<KakaoMaps | null> {
  if (loading) return loading
  const key = kakaoKey()
  if (!key || typeof document === 'undefined') return (loading = Promise.resolve(null))
  loading = new Promise(resolve => {
    let settled = false
    const done = (value: KakaoMaps | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services,clusterer&autoload=false`
    script.async = true
    script.onload = () => {
      const maps = window.kakao?.maps
      if (!maps?.load) return done(null)
      maps.load(() => done(maps.services ? maps : null))
    }
    script.onerror = () => done(null)
    document.head.append(script)
  })
  return loading
}

export type SearchScope = 'near' | 'all'
export type SearchResult = { docs: KakaoPlaceDoc[]; hasNext: boolean }

export function searchKakao(maps: KakaoMaps, query: string, options: { scope: SearchScope; center?: { lat: number; lng: number }; page?: number }): Promise<SearchResult> {
  return new Promise((resolve, reject) => {
    const places = new maps.services.Places()
    const near = options.scope === 'near' && options.center
    places.keywordSearch(query, (docs, status, pagination) => {
      if (status === maps.services.Status.OK) resolve({ docs, hasNext: pagination.hasNextPage })
      else if (status === maps.services.Status.ZERO_RESULT) resolve({ docs: [], hasNext: false })
      else reject(new Error('카카오 장소 검색에 실패했어요 · 잠시 뒤 다시 시도해 주세요'))
    }, {
      size: 15,
      page: options.page ?? 1,
      ...(near ? { location: new maps.LatLng(options.center!.lat, options.center!.lng), radius: 20000, sort: maps.services.SortBy.ACCURACY } : {}),
    })
  })
}

/** What the map exposes to the search panel. */
export type MapApi = { center: () => { lat: number; lng: number } | null }
