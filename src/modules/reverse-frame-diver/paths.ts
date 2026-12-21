import { useParams } from 'react-router-dom'
import type { Target } from './model'
import { useDiver } from './store'

export const base = '/reverse-frame-diver'
/** Pictures are numbered like frames of a recording. */
export const frameNo = (n: number) => `FR ${String(n).padStart(4, '0')}`

export function useTarget(): Target | null {
  const { id } = useParams()
  const { ws } = useDiver()
  return ws.targets.find(t => t.id === id) ?? null
}
