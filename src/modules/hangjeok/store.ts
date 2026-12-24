import { createContext, useContext } from 'react'
import type { Day, Workspace } from './model'
import type { PhotoLibrary } from './usePhotoLibrary'

export type HangjeokStore = {
  ws: Workspace
  /** The day that turns at 4 a.m. */
  today: Day
  busy: boolean
  /** Applies a change and saves the logbook once. Resolves false when it did not happen; the page shows why. */
  save: (make: (ws: Workspace) => Workspace) => Promise<boolean>
  report: (message: string) => void
  photos: PhotoLibrary
}

export const HangjeokContext = createContext<HangjeokStore | null>(null)

export function useHangjeok() {
  const store = useContext(HangjeokContext)
  if (!store) throw new Error('HangjeokContext is required')
  return store
}
