import { useEffect, useRef, useState, type ReactNode } from 'react'
import { play } from './sound'
import c from './crt.module.css'

/** The records' monitor: the body around a screen on wide pages, the screen alone on narrow ones. */
export function Crt({ children, label = '기록' }: { children: ReactNode; label?: string }) {
  return <section className={c.crt} aria-label={label}>
    <img className={c.body} src="/meta-wallet/computer.webp" alt="" />
    <div className={c.screen}>{children}</div>
  </section>
}

const BOOT_MS = 420
const CHAR_MS = 18
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Prints lines one letter at a time. The whole text is there from the start for screen readers; only what shows grows.
 * Any key, a click on the screen or 건너뛰기 shows the rest at once.
 */
export function Typed({ lines, animate, onDone }: { lines: string[]; animate: boolean; onDone: () => void }) {
  const total = lines.reduce((n, line) => n + line.length, 0)
  const [run] = useState(() => animate && !reduced())
  const [shown, setShown] = useState(run ? 0 : total)
  const [booted, setBooted] = useState(!run)
  const done = useRef(false)
  const finish = () => setShown(total)

  useEffect(() => {
    if (!run) return
    play('boot')
    const timer = window.setTimeout(() => setBooted(true), BOOT_MS)
    return () => window.clearTimeout(timer)
  }, [run])
  useEffect(() => {
    if (!booted || shown >= total) return
    const timer = window.setTimeout(() => {
      setShown(n => n + 1)
      if (shown % 4 === 0) play('key')
    }, CHAR_MS)
    return () => window.clearTimeout(timer)
  }, [booted, shown, total])
  useEffect(() => {
    if (shown >= total && !done.current) { done.current = true; onDone() }
  }, [shown, total, onDone])
  useEffect(() => {
    if (shown >= total) return
    const skip = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey) finish() }
    window.addEventListener('keydown', skip)
    return () => window.removeEventListener('keydown', skip)
  })

  const starts = lines.map((_, i) => lines.slice(0, i).reduce((n, line) => n + line.length, 0))
  return <div className={c.typed} data-booting={!booted || undefined} onClick={shown < total ? finish : undefined}>
    <p className={c.sr}>{lines.join('\n')}</p>
    <div aria-hidden="true">
      {lines.map((line, i) => {
        const at = shown - starts[i]
        return <p key={i} className={line.startsWith('─') ? c.rule : undefined}>{line.slice(0, Math.max(0, at))}{at >= 0 && at < line.length && <span className={c.caret}>_</span>}</p>
      })}
    </div>
    {shown < total && <button type="button" className={c.key} onClick={finish}>건너뛰기</button>}
  </div>
}
