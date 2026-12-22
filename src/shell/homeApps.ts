import { useCallback, useSyncExternalStore } from 'react'

/*
 * Which apps sit on the hub's home grid. Kept per account on this device only; with nothing chosen yet the grid
 * shows every app the account can open, so a new account never starts empty.
 */
const prefix = 'migdot:home-apps:'
const event = 'migdot:home-apps'

function read(key: string): string[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Array.isArray(value) && value.every(item => typeof item === 'string') ? value : null
  } catch {
    return null
  }
}

function subscribe(change: () => void) {
  window.addEventListener('storage', change)
  window.addEventListener(event, change)
  return () => { window.removeEventListener('storage', change); window.removeEventListener(event, change) }
}

export function useHomeApps(account: string, available: string[]) {
  const key = prefix + account
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(key))
  const chosen = raw === null ? null : read(key)
  // Keep the order the user chose, drop apps the account can no longer open.
  const pinned = chosen === null ? available : chosen.filter(id => available.includes(id))
  const toggle = useCallback((id: string) => {
    const current = read(key) ?? available
    const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    localStorage.setItem(key, JSON.stringify(next))
    window.dispatchEvent(new Event(event))
  }, [key, available])
  return { pinned, toggle }
}
