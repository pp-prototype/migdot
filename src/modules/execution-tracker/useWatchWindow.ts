import { useCallback, useEffect, useRef, useState } from 'react'

/** Document Picture-in-Picture is Chrome/Edge only and not in lib.dom yet. */
type PictureInPicture = { requestWindow(options: { width: number; height: number }): Promise<Window> }
const pictureInPicture = () => (window as Window & { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture

/** The watch window renders into another document: carry over every stylesheet the app has loaded. */
function copyStyles(target: Document) {
  for (const node of document.head.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]')) {
    if (node instanceof HTMLLinkElement) {
      const link = target.createElement('link'); link.rel = 'stylesheet'; link.href = node.href
      target.head.append(link)
    } else target.head.append(node.cloneNode(true))
  }
  target.title = '집행 중 · 익스큐셔너'
  target.body.style.cssText = 'margin:0;background:#17161a;color:#f2eee6;overflow:hidden'
}

/**
 * `watching` is whether a task is shown in the window. The window closes when that turns from true to false;
 * a window opened before the start is saved stays open while it waits for the task.
 * `onClosed` runs whenever the window goes away, including when the user closes it.
 */
export function useWatchWindow(watching: boolean, onClosed?: () => void) {
  const closed = useRef(onClosed)
  useEffect(() => { closed.current = onClosed })
  const [win, setWin] = useState<Window | null>(null)
  const current = useRef<Window | null>(null)
  const pending = useRef<Promise<Window | null> | null>(null)
  const supported = !!pictureInPicture()

  const close = useCallback(() => {
    const opened = current.current
    current.current = null; setWin(null)
    opened?.close()
    closed.current?.()
  }, [])

  /** Call synchronously inside a click handler, before any await: the browser needs the user gesture. */
  const open = useCallback((): Promise<Window | null> => {
    if (current.current) return Promise.resolve(current.current)
    if (pending.current) return pending.current
    const api = pictureInPicture()
    if (!api) return Promise.resolve(null)
    const request = api.requestWindow({ width: 220, height: 170 }).then(opened => {
      copyStyles(opened.document)
      opened.addEventListener('pagehide', () => {
        if (current.current !== opened) return
        current.current = null; setWin(null)
        closed.current?.()
      })
      current.current = opened; setWin(opened)
      return opened
    }, () => null).finally(() => { pending.current = null })
    pending.current = request
    return request
  }, [])

  const watched = useRef(false)
  useEffect(() => {
    if (watching) { watched.current = true; return }
    if (!watched.current) return
    watched.current = false
    if (current.current) close()
  }, [watching, close])

  useEffect(() => () => current.current?.close(), [])
  return { supported, win, open, close }
}
