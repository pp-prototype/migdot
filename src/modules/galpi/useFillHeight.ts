import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

/** The map and panel fill the rest of the viewport below where the layout starts; only the panel scrolls. */
export function useFillHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const measure = () => { if (ref.current) setTop(Math.round(ref.current.getBoundingClientRect().top + window.scrollY)) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return { ref, style: { '--layout-top': `${top}px` } as CSSProperties }
}
