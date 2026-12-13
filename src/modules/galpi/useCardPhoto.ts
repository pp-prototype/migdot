import { useEffect, useRef, useState } from 'react'
import { firstPhoto, type Photo } from './photos'

/** A saved photo, or the first image-search hit once the card scrolls into view (shown only, not saved). */
export function useCardPhoto(saved: Photo | null, query: string) {
  const ref = useRef<HTMLElement | null>(null)
  const [found, setFound] = useState<{ query: string; photo: Photo | null } | null>(null)
  const hasSaved = saved !== null
  useEffect(() => {
    const node = ref.current
    if (hasSaved || !node || !query) return
    let live = true
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      void firstPhoto(query).then(photo => { if (live) setFound({ query, photo }) })
    }, { rootMargin: '200px' })
    observer.observe(node)
    return () => { live = false; observer.disconnect() }
  }, [hasSaved, query])
  return { ref, photo: saved ?? (found?.query === query ? found.photo : null) }
}
