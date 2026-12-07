import { useEffect, useState } from 'react'
import type { GalpiBackend } from './backend'

/* Signed URLs last an hour; reuse them for 50 minutes across components. */
const cache = new Map<string, { url: string; until: number }>()
const FRESH_MS = 50 * 60 * 1000

export function usePhotoUrls(backend: GalpiBackend, paths: string[]) {
  const key = paths.join('|')
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    const wanted = key ? key.split('|') : []
    const now = Date.now()
    const missing = wanted.filter(path => (cache.get(path)?.until ?? 0) <= now)
    let live = true
    const publish = () => { if (live) setUrls(Object.fromEntries(wanted.flatMap(path => cache.has(path) ? [[path, cache.get(path)!.url]] : []))) }
    if (!missing.length) { publish(); return () => { live = false } }
    void backend.photoUrls(missing).then(found => {
      for (const [path, url] of Object.entries(found)) cache.set(path, { url, until: now + FRESH_MS })
      publish()
    })
    return () => { live = false }
  }, [backend, key])
  return urls
}
