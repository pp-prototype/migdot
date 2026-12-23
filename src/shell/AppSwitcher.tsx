import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../shared/auth/context'
import { useDailyDots } from '../shared/dots/useDailyDots'
import { Icon } from '../shared/Icon'
import { AppIcon } from '../shared/AppIcon'
import { availableApps, modules } from './modules'

/*
 * The one way to move around MIG DOT: a sheet with every app the account can open, the hub, the records and the
 * account. Apps open it from the floating gold dot (variant "dot"), hub pages from the header button; Ctrl/⌘+K
 * opens it anywhere.
 */
export function AppSwitcher({ variant, currentId }: { variant: 'dot' | 'header'; currentId?: string }) {
  const [open, setOpen] = useState(false)
  const hidden = useHideOnScroll(variant === 'dot' && !open)
  const { state: dots, refresh } = useDailyDots()
  const streak = dots.status === 'ready' && dots.dots.streak > 0 ? dots.dots : null
  const show = () => { refresh(); setOpen(true) }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
        event.preventDefault()
        setOpen(value => !value)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const trigger = variant === 'dot'
    ? <button type="button" className="launcher" data-hidden={hidden || undefined} aria-label="MIG DOT 앱 전환" aria-haspopup="dialog" aria-expanded={open} title="MIG DOT 앱 전환 (Ctrl+K)" onClick={show}><span className="launcher-dot" />{streak && <span className={streak.todayDone ? 'launcher-streak done' : 'launcher-streak'} aria-hidden="true">{streak.streak}</span>}</button>
    : <button type="button" className="switcher-button" aria-label="MIG DOT 앱 전환" aria-haspopup="dialog" aria-expanded={open} title="앱 전환 (Ctrl+K)" onClick={show}><Icon name="grid" /><span>앱</span></button>
  return <>{trigger}{open && <SwitcherSheet currentId={currentId} close={() => setOpen(false)} />}</>
}

/** Today's dot in one line, so the streak is never more than a tap away inside an app. */
function SheetStreak() {
  const { state } = useDailyDots()
  if (state.status !== 'ready') return null
  const { streak, todayDone } = state.dots
  return <p className={todayDone ? 'switcher-streak done' : 'switcher-streak'}><span className="gold-dot" /><strong>{streak}일 연속</strong>{todayDone ? '오늘 칸을 채웠어요' : '오늘 기록 하나면 칸이 채워져요'}</p>
}

/** The floating dot steps aside while the page scrolls down and comes back on the way up or near the top. */
function useHideOnScroll(enabled: boolean) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let last = window.scrollY
    const scroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setHidden(y > last && y > 120)
      last = y
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [enabled])
  return enabled && hidden
}

function SwitcherSheet({ currentId, close }: { currentId?: string; close: () => void }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const apps = availableApps(auth.canAccess)
  const records = modules.filter(module => module.kind === 'records' && auth.canAccess(module.id))
  const term = query.trim().toLocaleLowerCase()
  const matches = term ? apps.filter(app => `${app.title} ${app.description}`.toLocaleLowerCase().includes(term)) : apps
  const member = auth.status === 'preview' || (auth.status === 'ready' && auth.access?.approved === true)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (!element.open) element.showModal()
    // Typing to find an app suits a keyboard; on touch screens the keyboard would only cover the grid.
    if (window.matchMedia('(pointer: fine)').matches) search.current?.focus()
    else element.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
  }, [])

  function go(path: string) {
    close()
    navigate(path)
  }

  return <dialog ref={dialog} className="switcher" aria-label="MIG DOT" onClose={close} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="switcher-head">
      <Link className="brand" to="/" onClick={close}>MIG<span className="brand-dot" />DOT</Link>
      <button type="button" className="switcher-close" aria-label="닫기" onClick={close}><Icon name="close" /></button>
    </div>
    <SheetStreak />
    {apps.length > 0 && <form className="switcher-search" role="search" onSubmit={event => { event.preventDefault(); if (matches[0]) go(matches[0].path) }}>
      <Icon name="search" />
      <input ref={search} type="search" aria-label="앱 찾기" placeholder="앱 찾기" value={query} onChange={event => setQuery(event.target.value)} />
    </form>}
    {apps.length > 0 && <nav aria-label="내 앱">
      <ul className="switcher-apps">
        {matches.map(app => <li key={app.id}>
          <Link to={app.path} aria-label={app.title} aria-current={app.id === currentId ? 'page' : undefined} onClick={close}>
            <span className="module-icon"><AppIcon app={app} /></span>
            <span className="switcher-app-name">{app.title.split(' · ')[0]}</span>
          </Link>
        </li>)}
      </ul>
      {matches.length === 0 && <p className="switcher-empty">‘{query}’와 맞는 앱이 없어요</p>}
    </nav>}
    <div className="switcher-links">
      <Link to="/" onClick={close}><Icon name="home" />MIG DOT 메인</Link>
      {(auth.status === 'ready' || auth.status === 'preview') && <Link to="/apps" onClick={close}><Icon name="grid" />앱 둘러보기</Link>}
      {member && <Link to="/notifications" onClick={close}><Icon name="bell" />알림 설정</Link>}
    </div>
    {records.length > 0 && <section className="switcher-records" aria-label="만드는 기록">
      <h2>만드는 기록</h2>
      <div>{records.map(module => <Link key={module.id} to={module.path} onClick={close}><Icon name={module.id} />{module.title}</Link>)}</div>
    </section>}
    <div className="switcher-account">
      {auth.status === 'ready' && auth.user
        ? <><span title={auth.user.email}>내 계정</span>{auth.access?.role === 'owner' && <Link to="/settings/access" onClick={close}>권한 관리</Link>}<button type="button" onClick={() => { close(); void auth.signOut() }}>로그아웃</button></>
        : <Link to="/login" onClick={close}>{auth.status === 'preview' ? '로그인 설정' : '로그인'}</Link>}
    </div>
  </dialog>
}
