// Shared by the galpi-route Edge Function and the Vite dev proxy: plain TypeScript, no Deno or Node APIs.

export type LatLng = { lat: number; lng: number }
/** One driving leg on real roads: distance, time, and the line to draw as [lat, lng] pairs. */
export type RoadLeg = { meters: number; seconds: number; path: [number, number][] }
export type RouteRequest = { legs: [LatLng, LatLng][] }
export const MAX_LEGS = 11
const MAX_PATH_POINTS = 400

const inKorea = (point: unknown): point is LatLng => {
  if (!point || typeof point !== 'object') return false
  const { lat, lng } = point as { lat?: unknown; lng?: unknown }
  return typeof lat === 'number' && typeof lng === 'number' && lat >= 32 && lat <= 39.5 && lng >= 123 && lng <= 132.5
}

/** Validates `{ legs: [[from, to], ...] }` from the browser. Returns null when it is malformed. */
export function parseRouteRequest(body: unknown): RouteRequest | null {
  if (!body || typeof body !== 'object') return null
  const { legs } = body as { legs?: unknown }
  if (!Array.isArray(legs) || !legs.length || legs.length > MAX_LEGS) return null
  if (!legs.every(leg => Array.isArray(leg) && leg.length === 2 && inKorea(leg[0]) && inKorea(leg[1]))) return null
  return { legs: (legs as [LatLng, LatLng][]).map(([a, b]) => [{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }]) }
}

/** Kakao refused the key itself (wrong key, IP allowlist, API not enabled): every leg would fail the same way. */
export class KakaoRefused extends Error {}

type KakaoRoute = {
  routes?: { result_code?: number; summary?: { distance?: number; duration?: number }; sections?: { roads?: { vertexes?: number[] }[] }[] }[]
}

/** Keeps at most `limit` points, always the first and the last. */
export function thinPath(path: [number, number][], limit = MAX_PATH_POINTS): [number, number][] {
  if (path.length <= limit) return path
  const step = (path.length - 1) / (limit - 1)
  return Array.from({ length: limit }, (_, index) => path[Math.round(index * step)])
}

/** Kakao Mobility car directions for each leg. A leg Kakao cannot route gives null; a refused key fails the batch. */
export async function findRoadLegs(key: string, request: RouteRequest, fetcher: typeof fetch = fetch): Promise<(RoadLeg | null)[]> {
  return Promise.all(request.legs.map(async ([from, to]) => {
    const url = `https://apis-navi.kakaomobility.com/v1/directions?origin=${from.lng},${from.lat}&destination=${to.lng},${to.lat}&priority=RECOMMEND`
    try {
      const response = await fetcher(url, { headers: { Authorization: `KakaoAK ${key}` } })
      if (response.status === 401 || response.status === 403) {
        const { msg = '', message = '' } = await response.json().catch(() => ({})) as { msg?: string; message?: string }
        throw new KakaoRefused((msg || message).slice(0, 200))
      }
      if (!response.ok) return null
      const route = ((await response.json()) as KakaoRoute).routes?.[0]
      if (!route || route.result_code !== 0 || !route.summary?.distance) return null
      const path: [number, number][] = []
      for (const section of route.sections ?? []) for (const road of section.roads ?? []) {
        const vertexes = road.vertexes ?? []
        for (let index = 0; index + 1 < vertexes.length; index += 2) path.push([Math.round(vertexes[index + 1] * 1e6) / 1e6, Math.round(vertexes[index] * 1e6) / 1e6])
      }
      return { meters: route.summary.distance, seconds: route.summary.duration ?? 0, path: thinPath(path.length ? path : [[from.lat, from.lng], [to.lat, to.lng]]) }
    } catch (error) {
      if (error instanceof KakaoRefused) throw error
      return null
    }
  }))
}
