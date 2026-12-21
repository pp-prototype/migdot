import { createContext, useContext } from 'react'
import type { Day, Workspace } from './model'
import type { PhotoLibrary } from './usePhotoLibrary'

export type HangjeokStore = {
  ws: Workspace
  today: Day
  busy: boolean
  /** Saves the whole logbook once; resolves false when the save did not happen (the error is shown by the page). */
  save: (next: Workspace) => Promise<boolean>
  /** Opens the 항로 복귀 sheet from anywhere in the app. */
  openReturn: () => void
  /** 항해 사진: viewable URLs, upload and removal. */
  photos: PhotoLibrary
}

export const HangjeokContext = createContext<HangjeokStore | null>(null)

export function useHangjeok() {
  const store = useContext(HangjeokContext)
  if (!store) throw new Error('HangjeokContext is required')
  return store
}
