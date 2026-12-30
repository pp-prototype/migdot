import { useSyncExternalStore } from 'react'

export type Sound = 'key' | 'swipe' | 'print' | 'pass' | 'boot'

const FILE: Record<Sound, string> = { key: 'key_click', swipe: 'scan_confirm', print: 'receipt_print', pass: 'call_button', boot: 'crt_boot' }
const STORE = 'meta-wallet:sound'

const read = () => { try { return localStorage.getItem(STORE) !== 'off' } catch { return true } }
let on = read()
const listeners = new Set<() => void>()
const audio: Partial<Record<Sound, HTMLAudioElement>> = {}
let lastPrint = -Infinity

type Session = { audioSession?: { type: string } }
let session = false
/** Safari 16.4+: ambient follows the silent switch and mixes with the user's music. */
function ambient() {
  if (session) return
  session = true
  try { const nav = navigator as Navigator & Session; if (nav.audioSession) nav.audioSession.type = 'ambient' } catch { /* not supported */ }
}

const elementOf = (sound: Sound) => (audio[sound] ??= new Audio(`/meta-wallet/sfx/${FILE[sound]}.wav`))

/** Builds and starts loading the elements, so the first tap does not wait for them. Safe to call again. */
export function warmSounds() {
  ambient()
  for (const sound of Object.keys(FILE) as Sound[]) { const a = elementOf(sound); a.preload = 'auto'; a.load() }
}

export function play(sound: Sound) {
  if (!on) return
  ambient()
  if (sound === 'print') {
    const now = performance.now()
    if (now - lastPrint < 500) return
    lastPrint = now
  }
  const one = elementOf(sound).cloneNode() as HTMLAudioElement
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
