import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import styles from './executionFlow.module.css'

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

function Stage({ strike, resting = false }: { strike: boolean; resting?: boolean }) {
  return <div className={styles.stage} data-strike={strike} data-resting={resting} aria-hidden="true">
    <div className={styles.moon} />
    <div className={styles.arch} />
    <Fighter />
    <div className={styles.seal}><i /><i /></div>
    <span className={styles.slash} />
    {strike && <span className={styles.stamp}>집행 완료</span>}
  </div>
}

function Fighter() {
  return <div className={styles.fighter}>
    <i className={styles.cloak} /><i className={styles.helmet} /><i className={styles.visor} /><i className={styles.armor} /><i className={styles.boots} /><i className={styles.blade} />
  </div>
}

export function ExecutionEmblem() {
  return <div className={styles.emblem} aria-hidden="true"><Fighter /></div>
}
