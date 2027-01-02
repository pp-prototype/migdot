import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import s from './board.module.css'

export default function PhotoView({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={trigger} className={s.photoView} type="button" aria-label={alt + ' 크게 보기'} onClick={() => setOpen(true)}>
      <img src={src} alt={alt} loading="lazy" />
    </button>
    {open && createPortal(<dialog className={s.viewer} aria-label="사진 크게 보기"
      ref={node => { if (node && !node.open) node.showModal() }}
      onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
      <form method="dialog"><button>닫기</button></form>
      <img src={src} alt={alt} />
    </dialog>, document.body)}
  </>
}
