import { supabase } from '../../shared/lib/supabase'
import type { Photo } from '../../../supabase/functions/galpi-photos/kakao-image.ts'
import { MAX_QUERIES } from '../../../supabase/functions/galpi-photos/kakao-image.ts'

export type { Photo }
export { photoQuery, savedPhoto } from './model'

export class PhotoError extends Error {}

type Failure = { error?: string; message?: string }
function explainFailure(body: Failure | null): PhotoError {
  if (body?.error === 'kakao-refused') return new PhotoError(`카카오가 사진 검색을 거절했어요 · REST API 키와 허용 IP 설정을 확인해 주세요${body.message ? ` (${body.message})` : ''}`)
  if (body?.error === 'not-configured') return new PhotoError('사진 검색이 아직 설정되지 않았어요 · 함수 비밀값 KAKAO_REST_API_KEY를 확인해 주세요')
  if (body?.error === 'no-grant') return new PhotoError('갈피 권한이 있어야 사진을 찾을 수 있어요')
  return new PhotoError('사진을 찾지 못했어요 · 잠시 뒤 다시 시도해 주세요')
}

async function request(queries: string[], size: number): Promise<Record<string, Photo[]>> {
  // In `vite dev` the dev server answers with the key from .env, so thumbnails work before the function is deployed.
  // Without a key there (503) it falls through to the Edge Function.
  if (import.meta.env.DEV) {
    const response = await fetch('/__galpi/photos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ queries, size }) }).catch(() => null)
    if (response?.ok) return ((await response.json()) as { results: Record<string, Photo[]> }).results
    if (response && response.status !== 503 && response.status !== 404) throw explainFailure(await response.json().catch(() => null))
  }
  if (!supabase) return {}
  const { data: session } = await supabase.auth.getSession()
  if (!session.session) return {}
  const { data, error } = await supabase.functions.invoke<{ results: Record<string, Photo[]> }>('galpi-photos', { body: { queries, size } })
  if (error) {
    const context = (error as { context?: Response }).context
    throw explainFailure(context && typeof context.json === 'function' ? await context.json().catch(() => null) : null)
  }
  return data?.results ?? {}
}

const cache = new Map<string, Promise<Photo[]>>()
const key = (query: string, size: number) => `${size}|${query}`

/** Image search for several places at once; one request per 15 queries, cached for the session. */
export function findPhotos(queries: string[], size = 1): Promise<Record<string, Photo[]>> {
  const missing = [...new Set(queries)].filter(query => query && !cache.has(key(query, size)))
  for (let start = 0; start < missing.length; start += MAX_QUERIES) {
    const chunk = missing.slice(start, start + MAX_QUERIES)
    const batch = request(chunk, size)
    for (const query of chunk) {
      const one = batch.then(results => results[query] ?? [])
      cache.set(key(query, size), one)
      // A failed or empty lookup may succeed later (key fixed, function deployed), so do not keep it.
      one.then(photos => { if (!photos.length) cache.delete(key(query, size)) }, () => cache.delete(key(query, size)))
    }
  }
  return Promise.all(queries.map(async query => [query, query ? await cache.get(key(query, size)) ?? [] : []] as const)).then(Object.fromEntries)
}

/* Cards ask for one photo each as they scroll into view; gather those asks into one request. */
let queued = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let pending: Promise<Record<string, Photo[]>> | null = null
let resolvePending: ((value: Record<string, Photo[]>) => void) | null = null

export function firstPhoto(query: string): Promise<Photo | null> {
  queued.add(query)
  if (!pending) pending = new Promise(resolve => { resolvePending = resolve })
  const mine = pending
  clearTimeout(timer)
  timer = setTimeout(() => {
    const queries = [...queued], done = resolvePending!
    queued = new Set()
    pending = null
    resolvePending = null
    void findPhotos(queries, 1).then(done, () => done({}))
  }, 60)
  return mine.then(results => results[query]?.[0] ?? null)
}
