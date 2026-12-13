import { useState } from 'react'
import KindIcon from './KindIcon'
import type { Kind } from './model'
import type { Photo } from './photos'
import styles from './galpi.module.css'

/** Square photo with fallbacks: full image, then the Kakao thumbnail, then the 갈래 illustration. */
export default function Thumb({ photo, kind, className = '' }: { photo: Photo | null; kind: Kind; className?: string }) {
  const sources = photo ? [photo.image, photo.thumb].filter(Boolean) : []
  return <FallbackChain key={sources.join('|')} sources={sources} kind={kind} className={className} />
}

function FallbackChain({ sources, kind, className }: { sources: string[]; kind: Kind; className: string }) {
  const [index, setIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const src = sources[index]
  return <span className={`${styles.thumb} ${className}`} data-photo={src ? 'yes' : 'no'}>
    {(!src || !loaded) && <KindIcon kind={kind} size={40} className={styles.thumbArt} />}
    {src && <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} className={`${styles.thumbPhoto} ${loaded ? styles.thumbLoaded : ''}`}
      onLoad={() => setLoaded(true)} onError={() => { setLoaded(false); setIndex(i => i + 1) }} />}
  </span>
}
