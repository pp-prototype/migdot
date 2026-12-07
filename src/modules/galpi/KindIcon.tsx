import { KIND_ICON } from './kind-icons'
import type { Kind } from './model'

export default function KindIcon({ kind, size = 20, className }: { kind: Kind; size?: number; className?: string }) {
  return <img src={KIND_ICON[kind]} width={size} height={size} alt="" aria-hidden="true" className={className} draggable={false} />
}
