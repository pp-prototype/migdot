import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './executionFlow.module.css'

/** Pixel sprites live in public/executioner; each pose is 54×63, the emblem 28×28. */
export type Pose = 'idle' | 'question' | 'stamp-ready' | 'stamp' | 'rest'
const base = `${import.meta.env.BASE_URL}executioner/`

export function Sprite({ pose, scale = 2, className }: { pose: Pose; scale?: number; className?: string }) {
  return <img className={`${styles.sprite} ${className ?? ''}`} src={`${base}${pose}.png`} width={54 * scale} height={63 * scale} alt="" draggable={false} />
}

export default function ExecutionStage({ run, resting = false }: { run: number; resting?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [floating, setFloating] = useState(0)
  const [settled, setSettled] = useState(0)
  const striking = run > 0 && settled !== run && !resting
  useEffect(() => {
    if (!run) return
    const bounds = ref.current?.getBoundingClientRect()
    const outsideViewport = !resting && bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight)
    const show = outsideViewport ? window.setTimeout(() => setFloating(run), 0) : undefined
    const settle = window.setTimeout(() => setSettled(run), 1400)
    return () => { window.clearTimeout(show); window.clearTimeout(settle) }
  }, [run, resting])
  return <div ref={ref} className={styles.stageContainer}>
    <Stage key={run} strike={striking} resting={resting} />
    {striking && floating === run && createPortal(<div className={styles.floating}><Stage strike /></div>, document.body)}
  </div>
}

/** Frame swap only: stamp-ready, then the stamp lands together with the seal text. */
function Stage({ strike, resting = false }: { strike: boolean; resting?: boolean }) {
  return <div className={styles.stage} data-strike={strike} data-resting={resting} aria-hidden="true">
    {resting ? <Sprite pose="rest" /> : strike ? <><Sprite pose="stamp-ready" className={styles.ready} /><Sprite pose="stamp" className={styles.landed} /></> : <Sprite pose="idle" />}
    {strike && <span className={styles.stamp}>집행 완료</span>}
  </div>
}

export function ExecutionEmblem() {
  return <img className={styles.emblem} src={`${base}emblem.png`} width={28} height={28} alt="" draggable={false} />
}
