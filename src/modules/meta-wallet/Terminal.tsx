import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import type { Role } from '../../../supabase/functions/_shared/money.ts'
import { won } from './format'
import { play } from './sound'
import s from './terminal.module.css'

const LINE = 24
const LINE_MS = 60
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Comes out of the slot line by line, the way a thermal printer feeds. `fresh` false: it was already there. */
export function Feed({ children, fresh = true, stamp }: { children: ReactNode; fresh?: boolean; /** The approval: its sound lands when the stamp does. */ stamp?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [first] = useState(fresh)
  useLayoutEffect(() => {
    const el = ref.current
    if (!first || !el) return
    play('print')
    if (still()) { if (stamp) play('pass'); return }
    const height = el.scrollHeight
    const steps = Math.max(2, Math.round(height / LINE))
    // The approval waits for the paper to stop.
    el.style.setProperty('--fed', `${steps * LINE_MS}ms`)
    const run = el.animate([{ height: 0 }, { height: `${height}px` }], { duration: steps * LINE_MS, easing: `steps(${steps})` })
    const hit = stamp ? window.setTimeout(() => play('pass'), steps * LINE_MS + 350) : undefined
    return () => { run.cancel(); window.clearTimeout(hit) }
  }, [first, stamp])
  return <div ref={ref} className={s.fed} data-fresh={first || undefined}>{children}</div>
}

export type CardView = { role: Role; name: string; note: string; /** False when the desk refused the swipe. */ onSwipe?: () => boolean | void }

/** Dragged along the groove; past two thirds counts. Enter on the card does the same. */
function Card({ card }: { card: CardView }) {
  const ref = useRef<HTMLButtonElement>(null)
  const start = useRef<number | null>(null)
  const [left, setLeft] = useState(0)
  const [held, setHeld] = useState(false)
  const room = () => (ref.current ? ref.current.parentElement!.clientWidth - ref.current.offsetWidth : 0)
  function end() {
    if (start.current === null) return
    start.current = null
    setHeld(false)
    if (left > room() * .66) { navigator.vibrate?.(25); if (card.onSwipe?.() !== false) play('swipe') }
    setLeft(0)
  }
  const move = (e: PointerEvent) => { if (start.current !== null) setLeft(Math.max(0, Math.min(room(), e.clientX - start.current))) }
  return <button ref={ref} type="button" className={s.card} data-role={card.role} data-held={held || undefined} style={{ '--x': `${left}px` } as CSSProperties}
    disabled={!card.onSwipe} aria-label={card.onSwipe ? `${card.name} 카드 긁기` : `${card.name} 카드`}
    onPointerDown={e => { if (!card.onSwipe) return; start.current = e.clientX; setHeld(true); e.currentTarget.setPointerCapture(e.pointerId) }}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    onClick={e => { if (e.detail === 0) { if (card.onSwipe?.() !== false) play('swipe') } }}><b>{card.name}</b><small>{card.note}</small></button>
}

export type KeypadView = { value: number; onChange: (n: number) => void; onEnter: () => void; enter: string; onCancel: () => void; max?: number }
const keys = ['1', '2', '3', '취소', '4', '5', '6', '정정', '7', '8', '9', 'enter', '만', '0', '00'] as const

function Keypad({ pad, busy }: { pad: KeypadView; busy: boolean }) {
  // The amount seen last time is already there; the first digit starts a new one.
  const [typed, setTyped] = useState(false)
  const max = pad.max ?? 9_999_999_999
  function press(key: typeof keys[number]) {
    if (busy) return
    play('key')
    if (key === 'enter') return pad.onEnter()
    if (key === '취소') return pad.onCancel()
    const from = typed ? pad.value : 0
    const next = key === '정정' ? Math.floor(pad.value / 10) : key === '만' ? pad.value * 10_000 : Number(`${from}${key}`)
    setTyped(true)
    if (next <= max) pad.onChange(next)
  }
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
    if (/^\d$/.test(e.key)) press(e.key as '1')
    else if (e.key === 'Backspace') { e.preventDefault(); press('정정') }
    else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) press('enter')
  })
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
  return <div className={s.keys} role="group" aria-label="숫자판">{keys.map(key => <button key={key} type="button" data-key={key} disabled={busy && key === 'enter'} onClick={() => press(key)}>{key === 'enter' ? pad.enter : key}</button>)}</div>
}

export type Action = {
  label: string; onClick: () => void; disabled?: boolean; /** Not a green key even when it stands alone. */ quiet?: boolean
  /** The green key across its own row even among many keys (where the others are all ivory). */ primary?: boolean
}
export type Screen = {
  /** The one thing to do now, in the trainer's words. */
  say: string
  amount?: string
  sub?: ReactNode
  /** A form or a list inside the display. */
  body?: ReactNode
  card?: CardView
  pad?: KeypadView
  /** The first is the green key. */
  actions?: Action[]
}

/** `wide`: the paper slot holds the CRT, which needs more room than a till roll. */
export default function Terminal({ screen, busy, padKey, paper, foot, wide }: { screen: Screen; busy: boolean; padKey?: string; paper: ReactNode; foot?: ReactNode; wide?: boolean }) {
  const { card, pad, actions } = screen
  return <div className={s.unit}>
    <div className={s.track}>{card && <Card key={card.name + card.note} card={card} />}{card?.onSwipe && <span className={s.hint} aria-hidden="true">오른쪽으로 긁기</span>}</div>
    <div className={s.body}>
      <div className={s.panel}>
        <div className={s.lcd} aria-live="polite">
          <h2>{screen.say}</h2>
          {screen.body}
          {(pad || screen.amount) && <output className={s.amount}>{pad ? won(pad.value) : screen.amount}</output>}
          {screen.sub && <p>{screen.sub}</p>}
        </div>
        {pad ? <Keypad key={padKey} pad={pad} busy={busy} />
          : !!actions?.length && <div className={s.actions}>{actions.map(a => <button key={a.label} type="button" data-quiet={a.quiet} data-primary={a.primary || undefined} onClick={() => { play('key'); a.onClick() }} disabled={busy || a.disabled}>{a.label}</button>)}</div>}
      </div>
    </div>
    <div className={s.out} data-wide={wide || undefined}>{paper}</div>
    {foot}
  </div>
}
