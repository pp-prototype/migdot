// Shared by the galpi-photos Edge Function and the Vite dev proxy: plain TypeScript, no Deno or Node APIs.

export type Photo = { thumb: string; image: string; link: string; site: string }
export type PhotoRequest = { queries: string[]; size: number }

export const MAX_QUERIES = 15
export const MAX_SIZE = 10
const MAX_QUERY_LENGTH = 80

/** Validates `{ queries: string[], size?: number }` from the browser. Returns null when it is malformed. */
export function parsePhotoRequest(body: unknown): PhotoRequest | null {
  if (!body || typeof body !== 'object') return null
  const { queries, size } = body as { queries?: unknown; size?: unknown }
  if (!Array.isArray(queries) || !queries.length || queries.length > MAX_QUERIES) return null
  const clean = [...new Set(queries.map(query => typeof query === 'string' ? query.trim() : ''))]
  if (clean.some(query => !query || query.length > MAX_QUERY_LENGTH)) return null
  const count = size === undefined ? 1 : Number(size)
  if (!Number.isInteger(count) || count < 1 || count > MAX_SIZE) return null
  return { queries: clean, size: count }
}

type KakaoImageDoc = { thumbnail_url?: string; image_url?: string; doc_url?: string; display_sitename?: string }

const https = (url: string | undefined) => (url && url.startsWith('https://') && url.length <= 2000 ? url : '')

/** Kakao refused the key itself (wrong key, IP allowlist, disabled app): every query would fail the same way. */
export class KakaoRefused extends Error {}

/** Kakao (Daum) image search for each query. A failed query gives an empty list; a refused key fails the batch. */
export async function searchPhotos(key: string, request: PhotoRequest, fetcher: typeof fetch = fetch): Promise<Record<string, Photo[]>> {
  const entries = await Promise.all(request.queries.map(async query => {
    const url = `https://dapi.kakao.com/v2/search/image?sort=accuracy&size=${request.size}&query=${encodeURIComponent(query)}`
    try {
      const response = await fetcher(url, { headers: { Authorization: `KakaoAK ${key}` } })
      if (response.status === 401 || response.status === 403) {
        const { message = '' } = await response.json().catch(() => ({})) as { message?: string }
        throw new KakaoRefused(message.slice(0, 200))
      }
      if (!response.ok) return [query, []] as const
      const { documents = [] } = await response.json() as { documents?: KakaoImageDoc[] }
      const photos = documents
        .map(doc => ({ thumb: https(doc.thumbnail_url), image: https(doc.image_url), link: https(doc.doc_url), site: (doc.display_sitename ?? '').slice(0, 60) }))
        .filter(photo => photo.thumb)
      return [query, photos] as const
    } catch (error) {
      if (error instanceof KakaoRefused) throw error
      return [query, []] as const
    }
  }))
  return Object.fromEntries(entries)
}
