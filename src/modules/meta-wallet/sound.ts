import { useSyncExternalStore } from 'react'

export type Sound = 'key' | 'swipe' | 'print' | 'pass'

const FILE: Record<Sound, string> = { key: 'key_click', swipe: 'scan_confirm', print: 'receipt_print', pass: 'call_button' }
const STORE = 'meta-wallet:sound'

const read = () => { try { return localStorage.getItem(STORE) !== 'off' } catch { return true } }
let on = read()
const listeners = new Set<() => void>()
const audio: Partial<Record<Sound, HTMLAudioElement>> = {}
let lastPrint = -Infinity

export function play(sound: Sound) {
  if (!on) return
  if (sound === 'print') {
    const now = performance.now()
    if (now - lastPrint < 500) return
    lastPrint = now
  }
  const base = (audio[sound] ??= new Audio(`/meta-wallet/sfx/${FILE[sound]}.wav`))
  const one = base.cloneNode() as HTMLAudioElement
  one.volume = 0.35
  one.play().catch(() => {})
}

function toggle() {
  on = !on
  try { localStorage.setItem(STORE, on ? 'on' : 'off') } catch { /* the choice lasts until reload */ }
  listeners.forEach(l => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function useSoundOn(): [boolean, () => void] {
  return [useSyncExternalStore(subscribe, () => on), toggle]
}
