import { createContext, useContext } from 'react'
import type { Day, Workspace } from './model'
import type { Photos } from './usePhotos'

export type DiverStore = {
  ws: Workspace
  today: Day
  busy: boolean
  /** Saves the whole workspace once; resolves false when the save did not happen (the page shows why). */
  save: (next: Workspace) => Promise<boolean>
  photos: Photos
  report: (message: string) => void
}

export const DiverContext = createContext<DiverStore | null>(null)

export function useDiver() {
  const store = useContext(DiverContext)
  if (!store) throw new Error('DiverContext is required')
  return store
}
