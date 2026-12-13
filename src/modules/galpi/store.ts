import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { GalpiBackend, SpaceSummary } from './backend'
import type { KakaoMaps } from './kakao'
import type { SpaceData } from './model'
import type { Share } from './shares'

export type GalpiStore = {
  backend: GalpiBackend
  /** undefined while the SDK loads, null when it is unavailable (no key, unregistered domain, offline). */
  maps: KakaoMaps | null | undefined
  spaces: SpaceSummary[]
  current: SpaceSummary
  data: SpaceData
  reload: () => Promise<void>
  reloadSpaces: () => Promise<void>
  chooseSpace: (id: string) => void
  /** Share requests I sent or received. */
  shares: Share[]
  reloadShares: () => Promise<void>
}

export const GalpiContext = createContext<GalpiStore | null>(null)
export function useGalpi() {
  const value = useContext(GalpiContext)
  if (!value) throw new Error('GalpiContext is required')
  return value
}

/** Loads one space and reloads it when another member changes something (debounced). */
export function useSpaceData(backend: GalpiBackend, spaceId: string | null) {
  const [loaded, setLoaded] = useState<{ id: string; data: SpaceData } | null>(null)
  const [failed, setFailed] = useState<{ id: string; message: string } | null>(null)
  const latest = useRef(spaceId)
  useEffect(() => { latest.current = spaceId }, [spaceId])

  const reload = useCallback(async () => {
    const id = latest.current
    if (!id) return
    try {
      const data = await backend.loadSpace(id)
      if (latest.current !== id) return
      setLoaded({ id, data })
      setFailed(null)
    } catch (error) {
      if (latest.current === id) setFailed({ id, message: error instanceof Error ? error.message : '갈피를 불러오지 못했어요' })
    }
  }, [backend])

  useEffect(() => {
    if (!spaceId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const first = setTimeout(() => void reload(), 0)
    const stop = backend.subscribe(spaceId, () => {
      clearTimeout(timer)
      timer = setTimeout(() => void reload(), 400)
    })
    return () => { clearTimeout(first); clearTimeout(timer); stop() }
  }, [backend, spaceId, reload])

  return {
    data: loaded && loaded.id === spaceId ? loaded.data : null,
    error: failed && failed.id === spaceId ? failed.message : '',
    reload,
  }
}
