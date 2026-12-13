import { createContext, useContext } from 'react'
import type { ExecutionPort } from '../execution-tracker/ports'
import type { Day, Workspace } from './model'

export type KeeperStore = {
  ws: Workspace
  today: Day
  busy: boolean
  /** Saves the whole workspace once; resolves false when the save did not happen. */
  save: (next: Workspace) => Promise<boolean>
  /** Sends plan lines to the executioner; null without access to it. */
  execution: ExecutionPort | null
}

export const KeeperContext = createContext<KeeperStore | null>(null)

export function useKeeper() {
  const store = useContext(KeeperContext)
  if (!store) throw new Error('KeeperContext is required')
  return store
}
