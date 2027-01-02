import { lazy, Suspense, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import TodayBoard from './TodayBoard'
import NotificationsPage from './NotificationsPage'
import { AppSwitcher } from './AppSwitcher'
import { useHomeApps } from './homeApps'

import { DotsCard, DotsSample } from './DailyDots'
const AppsPage = lazy(() => import('./AppsPage'))
const GuidePage = lazy(() => import('./GuidePage'))
import { availableApps, modules } from './modules'
import { ModuleBoundary } from '../shared/ModuleBoundary'
import { Icon } from '../shared/Icon'
import { AppIcon } from '../shared/AppIcon'
import { appArt } from '../shared/app-art'
import { documentIndex } from '../shared/documents/index'
import { useAuth } from '../shared/auth/context'
import RequireAccess from '../shared/auth/RequireAccess'
import LoginPage, { AuthCallbackPage } from '../modules/account/LoginPage'
import AccessAdminPage from '../modules/account/AccessAdminPage'

function Home() {
  const auth = useAuth()
  const { search } = useLocation()
  const apps = availableApps(auth.canAccess)
  const { pinned, toggle } = useHomeApps(auth.user?.id ?? 'preview', apps.map(app => app.id))
  const [editing, setEditing] = useState(false)
  // Supabase can return a PKCE code to the configured Site URL.
  if (new URLSearchParams(search).has('code')) {
    return <Navigate to={{ pathname: '/auth/callback', search }} replace />
  }
  const recordModules = modules.filter(module => module.kind === 'records' && auth.canAccess(module.id))
  const records = documentIndex.filter(doc => (doc.category === 'meetings' || doc.category === 'updates') && auth.canAccess(doc.category))
  const recent = records.slice(0, 4)
  const lastDate = records[0]?.date?.replaceAll('-', '.')
  // Signed-in members (and the local preview) start with today's state; the welcome shrinks to a header.
  const board = auth.status === 'preview' || (auth.status === 'ready' && auth.access?.approved === true)
  const homeApps = pinned.flatMap(id => apps.filter(app => app.id === id))
  return <>
    <section className={board ? 'welcome welcome-compact' : 'welcome'} aria-labelledby="hub-title">
      <div className="welcome-copy">
        <p className="eyebrow"><span className="gold-dot" />{workspaceName(auth.user)}</p>
        <h1 id="hub-title">MIG DOT</h1>
        <p className="welcome-lede">일상을 위한 작은 앱과 그 앱을 만드는 과정의 기록을 한곳에</p>
        <dl className="welcome-meta">
          <div><dt>내 앱</dt><dd>{apps.length}</dd></div>
          {records.length > 0 && <div><dt>기록</dt><dd>{records.length}</dd></div>}
          {lastDate && <div><dt>마지막 기록</dt><dd><time dateTime={records[0].date}>{lastDate}</time></dd></div>}
        </dl>
      </div>
      <DotsSample />
    </section>
    {board && <DotsCard />}
    {board && <TodayBoard />}
    {auth.status === 'ready' && !auth.access?.approved && <section className="auth-callout"><h2>이용 승인을 기다리고 있습니다</h2><p>운영자가 앱의 권한 관리 화면에서 계정을 확인할 수 있습니다. 승인 후 이용 가능한 앱이 표시됩니다. 아래 ID는 문의할 때만 사용하세요.</p><p className="account-id">{auth.user?.id}</p><button onClick={() => void auth.refresh()}>권한 다시 확인</button><Link className="auth-secondary" to="/apps">앱 둘러보고 신청하기</Link></section>}
    {auth.status === 'loading' && <p role="status">이용 가능한 공간을 확인하는 중입니다…</p>}
    {auth.status === 'error' && <div className="auth-callout" role="alert"><p>{auth.error}</p><button onClick={() => void auth.refresh()}>다시 확인</button></div>}
    {auth.status === 'ready' && auth.access?.approved && auth.access.role === 'owner' && <section className="auth-callout owner-callout" aria-labelledby="owner-title"><div><h2 id="owner-title">사용자 승인과 모듈 관리</h2><p>새로 로그인한 계정을 확인하고 이용 승인과 모듈별 접근 권한을 관리합니다.</p></div><Link className="text-link" to="/settings/access">승인 대기 사용자 확인 <Icon name="arrow" /></Link></section>}
    <section className="apps-section" aria-labelledby="apps-title">
      <div className="section-heading"><h2 id="apps-title">내 앱</h2><span className="count">{homeApps.length}</span><div className="apps-tools">{(auth.status === 'ready' || auth.status === 'preview') && <Link className="text-link" to="/apps">앱 둘러보기</Link>}{apps.length > 0 && <button type="button" className="text-link edit-apps" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? '완료' : '편집'}</button>}</div></div>
      {apps.length === 0 && <div className="empty-apps"><span className="empty-icon"><Icon name="grid" /></span><div><h3>{auth.status === 'anonymous' ? '로그인하고 나의 앱을 확인하세요' : '권한이 필요한 앱은 승인 후 표시됩니다'}</h3><p>이용 승인을 받은 모듈이 이곳에 표시됩니다</p></div>{auth.status === 'ready' ? <Link className="text-link" to="/apps">앱 둘러보고 신청하기 <Icon name="arrow" /></Link> : <Link className="text-link" to="/login">로그인 안내 <Icon name="arrow" /></Link>}</div>}
      {apps.length > 0 && !editing && <>
        <ul className="app-grid">{homeApps.map(app => <li key={app.id}><Link className="app-tile" to={app.path} title={app.description} aria-label={app.title}><span className="app-tile-icon"><AppIcon app={app} /></span><span className="app-tile-name">{app.title.split(' · ')[0]}</span>{app.id === 'execution-tracker' && auth.status === 'preview' && <span className="preview-label">미리보기</span>}</Link></li>)}</ul>
        {homeApps.length === 0 && <p className="apps-hint">홈에 둔 앱이 없어요. 편집에서 자주 여는 앱을 골라 보세요. 모든 앱은 앱 버튼에서 열 수 있어요.</p>}
      </>}
      {apps.length > 0 && editing && <>
        <p className="apps-hint">홈에 둘 앱을 고르세요. 이 기기에만 저장되고, 고르지 않은 앱도 앱 버튼에서 열 수 있어요.</p>
        <ul className="app-grid editing">{apps.map(app => <li key={app.id}><button type="button" className="app-tile" aria-label={app.title} aria-pressed={pinned.includes(app.id)} onClick={() => toggle(app.id)}><span className="app-tile-icon"><AppIcon app={app} /></span><span className="app-tile-name">{app.title.split(' · ')[0]}</span><span className="app-tile-mark" aria-hidden="true"><Icon name={pinned.includes(app.id) ? 'check' : 'plus'} /></span></button></li>)}</ul>
      </>}
    </section>
    {(recordModules.length > 0 || recent.length > 0) && <section className="records-section" aria-labelledby="records-title">
      <div className="section-heading"><h2 id="records-title">만드는 기록</h2><p>이 앱들을 만들며 내린 결정과 사용법</p></div>
      {recordModules.length > 0 && <div className="records-grid">{recordModules.map(module => <Link className={`card shortcut record-card ${module.id}`} key={module.id} to={module.path}><span className="module-icon"><Icon name={module.id} /></span><h3>{module.title}</h3><p>{module.description}</p><Icon name="arrow" /></Link>)}</div>}
      {recent.length > 0 && <div className="recent-list" aria-label="최근 기록">{recent.map(doc => <Link key={doc.path} to={`/${doc.category}?${new URLSearchParams({ doc: doc.path })}`}><span className={`record-type ${doc.category}`}>{doc.category === 'meetings' ? '회의록' : '업데이트'}</span><span className="record-title">{doc.title}</span><time dateTime={doc.date}>{doc.date?.replaceAll('-', '.')}</time><Icon name="arrow" /></Link>)}</div>}
      {recent.length > 0 && auth.canAccess('updates') && <Link className="text-link records-more" to="/updates">업데이트 전체 <Icon name="arrow" /></Link>}
    </section>}
  </>
}

/** Google sign-in fills user_metadata with the profile name; fall back to a neutral label. */
function workspaceName(user: User | null) {
  const meta = user?.user_metadata ?? {}
  const name = [meta.nickname, meta.full_name, meta.name].find((value): value is string => typeof value === 'string' && value.trim() !== '')
  return name ? `${name.trim()}의 작업실` : '나의 작업실'
}

/** The hub's one rich moment: each permitted app is a star tied to the gold MIG DOT. */
/** Each app may set its own tab icon and title; everything else keeps the MIG DOT defaults. */
function useCurrentApp() {
  const { pathname } = useLocation()
  return modules.find(module => module.kind === 'app' && (pathname === module.path || pathname.startsWith(`${module.path}/`)))
}

function useAppIdentity() {
  const app = useCurrentApp()
  const isHangjeok = app?.id === 'hangjeok'
  useEffect(() => {
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
    if (manifest) manifest.href = isHangjeok ? '/hangjeok.webmanifest' : '/manifest.webmanifest'
    if (touch) touch.href = isHangjeok ? '/icons/hangjeok-180.png' : '/apple-touch-icon.png'
  }, [isHangjeok])
  // A glyph SVG gives way to the app's picture tile (scripts/app-art.mjs); an app's own PNG favicon (the executioner's face) stays.
  const favicon = app && appArt.has(app.id) && app.favicon?.endsWith('.svg') ? `/icons/${app.id}-64.png` : app?.favicon
  const title = app ? `${app.title.split(' · ')[0]} · MIG DOT` : 'MIG DOT'
  useEffect(() => {
    document.title = title
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) return
    // Leaving an app restores the hub's M mark (public/favicon-64.png, from scripts/app-art.mjs).
    link.href = favicon ?? '/favicon-64.png'
    link.type = link.href.endsWith('.svg') ? 'image/svg+xml' : 'image/png'
  }, [favicon, title])
}

export default function App() {
  const auth = useAuth()
  const app = useCurrentApp()
  useAppIdentity()
  const routes = <Routes><Route path="/" element={<Home />} /><Route path="/login" element={<LoginPage />} /><Route path="/auth/callback" element={<AuthCallbackPage />} /><Route path="/settings/access" element={<RequireAccess ownerOnly><AccessAdminPage /></RequireAccess>} /><Route path="/notifications" element={<RequireAccess member><NotificationsPage /></RequireAccess>} /><Route path="/apps/:id/guide" element={<RequireAccess signedIn><Suspense fallback={<p role="status">사용 안내를 불러오는 중입니다…</p>}><GuidePage /></Suspense></RequireAccess>} /><Route path="/apps/:id?" element={<RequireAccess signedIn><Suspense fallback={<p role="status">앱 소개를 불러오는 중입니다…</p>}><AppsPage /></Suspense></RequireAccess>} />{modules.map(({ id, accessId, path, kind, component: Page }) => <Route key={id} path={kind === 'app' ? `${path}/*` : path} element={<RequireAccess moduleId={accessId ?? id}><ModuleBoundary key={`${id}:${auth.user?.id ?? 'preview'}`}><Suspense fallback={<p role="status">모듈을 불러오는 중입니다…</p>}><Page /></Suspense></ModuleBoundary></RequireAccess>} />)}<Route path="*" element={<section className="not-found"><p className="eyebrow">404</p><h1>페이지를 찾을 수 없습니다</h1><Link className="text-link" to="/">메인으로 이동 <Icon name="arrow" /></Link></section>} /></Routes>
  // Inside an app the app owns the whole screen; the gold dot is the way back to the hub and to other apps.
  if (app) return <div className="app app-immersive"><a className="skip-link" href="#main">본문으로 이동</a><main id="main" className="main-container">{routes}</main><AppSwitcher variant="dot" currentId={app.id} /></div>
  return <div className="app"><a className="skip-link" href="#main">본문으로 이동</a><header className="site-header"><div className="header-inner"><Link className="brand" to="/" aria-label="MIG DOT 메인">MIG<span className="brand-dot" />DOT</Link><div className="auth-controls"><AppSwitcher variant="header" />{auth.status === 'ready' && auth.user ? <><span className="account-name" title={auth.user.email}>내 계정</span>{auth.access?.role === 'owner' && <Link to="/settings/access">권한 관리</Link>}<button onClick={() => void auth.signOut()}>로그아웃</button></> : <Link to="/login">{auth.status === 'preview' ? '로그인 설정' : '로그인'}</Link>}</div></div></header><main id="main" className="main-container">{routes}</main><footer><span className="footer-brand">MIG<span className="brand-dot" />DOT</span><span>작은 도구들이 연결되는 곳</span><span className="footer-note">goldvedio</span></footer></div>
}
