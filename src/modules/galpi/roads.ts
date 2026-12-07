import { useEffect, useState } from 'react'
import { supabase } from '../../shared/lib/supabase'
import type { LatLng, RoadLeg } from '../../../supabase/functions/galpi-route/kakao-route.ts'
import { MAX_LEGS } from '../../../supabase/functions/galpi-route/kakao-route.ts'
import { isDrive } from './courses'

export type { RoadLeg }

type Failure = { error?: string; message?: string }
function explain(body: Failure | null) {
  if (body?.error === 'kakao-refused') return `카카오가 길찾기를 거절했어요 · 카카오모빌리티 길찾기 사용 설정을 확인해 주세요${body.message ? ` (${body.message})` : ''}`
  if (body?.error === 'not-configured') return '도로 경로가 아직 설정되지 않았어요'
  return '도로 경로를 받지 못했어요'
}
class RouteFailure extends Error {}

/** Asks the dev proxy, then the galpi-route Edge Function. Null when neither is there (preview, signed out). */
async function request(legs: [LatLng, LatLng][]): Promise<(RoadLeg | null)[] | null> {
  if (import.meta.env.DEV) {
    const response = await fetch('/__galpi/route', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ legs }) }).catch(() => null)
    if (response?.ok) return ((await response.json()) as { legs: (RoadLeg | null)[] }).legs
    if (response && response.status !== 503 && response.status !== 404) throw new RouteFailure(explain(await response.json().catch(() => null)))
  }
  if (!supabase) return null
  const { data: session } = await supabase.auth.getSession()
  if (!session.session) return null
  const { data, error } = await supabase.functions.invoke<{ legs: (RoadLeg | null)[] }>('galpi-route', { body: { legs } })
  if (error) {
    const context = (error as { context?: Response }).context
    // Not deployed yet: quietly keep the estimates.
    if (context?.status === 404) return null
    throw new RouteFailure(explain(context && typeof context.json === 'function' ? await context.json().catch(() => null) : null))
  }
  return data?.legs ?? null
}

const cache = new Map<string, Promise<RoadLeg | null>>()
const legKey = (a: LatLng, b: LatLng) => `${a.lat},${a.lng}>${b.lat},${b.lng}`

/** Road routes for the drives among these legs, cached per pair of places for the session. */
function roadLegs(pairs: [LatLng, LatLng][]): Promise<(RoadLeg | null)[]> {
  const missing = pairs.filter(([a, b]) => !cache.has(legKey(a, b)))
  const unique = [...new Map(missing.map(pair => [legKey(...pair), pair])).values()]
  for (let start = 0; start < unique.length; start += MAX_LEGS) {
    const chunk = unique.slice(start, start + MAX_LEGS)
    const batch = request(chunk)
    chunk.forEach(([a, b], index) => {
      const key = legKey(a, b)
      const one = batch.then(legs => legs?.[index] ?? null)
      cache.set(key, one)
      // Failures and "no service here" may pass later (function deployed, signed in), so do not keep them.
      void batch.then(legs => { if (!legs) cache.delete(key) }, () => cache.delete(key))
    })
  }
  return Promise.all(pairs.map(([a, b]) => cache.get(legKey(a, b))!))
}

/** Real road legs between consecutive points (undefined while loading, null for walks or when unavailable). */
export function useRoadLegs(points: LatLng[]) {
  const key = points.map(point => `${point.lat},${point.lng}`).join('|')
  const [state, setState] = useState<{ key: string; roads: (RoadLeg | null)[]; error: string }>({ key: '', roads: [], error: '' })
  useEffect(() => {
    const list: LatLng[] = key ? key.split('|').map(item => { const [lat, lng] = item.split(',').map(Number); return { lat, lng } }) : []
    const pairs = list.slice(1).map((point, index) => [list[index], point] as [LatLng, LatLng])
    const drives = pairs.map(([a, b]) => isDrive(a, b))
    const wanted = pairs.filter((_, index) => drives[index])
    if (!wanted.length) return
    let live = true
    roadLegs(wanted).then(found => {
      let next = 0
      if (live) setState({ key, roads: drives.map(drive => drive ? found[next++] : null), error: '' })
    }, (failure: unknown) => {
      if (live) setState({ key, roads: [], error: failure instanceof Error ? failure.message : '도로 경로를 받지 못했어요' })
    })
    return () => { live = false }
  }, [key])
  return state.key === key ? state : { key, roads: [] as (RoadLeg | null)[], error: '' }
}
