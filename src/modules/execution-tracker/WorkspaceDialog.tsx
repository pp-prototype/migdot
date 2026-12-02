import { useLayoutEffect, useRef, type ReactNode } from 'react'
import ActionButton from './ActionButton'
import scene from './experience.module.css'

export default function Dialog({ title, busy, close, children }: { title: string; busy: boolean; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const node = ref.current
    node?.showModal()
    node?.querySelector<HTMLElement>('input, textarea')?.focus()
    return () => { node?.close(); if (previous?.isConnected) previous.focus() }
  }, [])
  return <dialog ref={ref} className={scene.dialog} aria-label={title} onCancel={e => { e.preventDefault(); if (!busy) close() }}><div className={scene.dialogHeading}><h2>{title}</h2><ActionButton icon="close" label="닫기" disabled={busy} onClick={close} /></div>{children}</dialog>
}

