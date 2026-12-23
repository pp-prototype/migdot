import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../shared/auth/context'
import { DocMarkdown } from '../shared/documents/DocMarkdown'
import { documentRoute } from '../shared/documents/links'
import { Icon } from '../shared/Icon'
import { AppIcon } from '../shared/AppIcon'
import { intros } from './appIntros'
import { modules } from './modules'

/*
 * An app's user guide (/apps/:id/guide), for every signed-in account like the introduction it hangs off: the guides are
 * how someone decides to ask for an app and how they start once it opens. Only the user guides are bundled here; the
 * developer documents stay behind the 문서 permission.
 */
const guides = import.meta.glob('/docs/documentations/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const apps = modules.filter(module => module.kind === 'app' && intros[module.id]?.doc)
const shortName = (title: string) => title.split(' · ')[0]

export default function GuidePage() {
  const { id } = useParams()
  const auth = useAuth()
  const app = apps.find(item => item.id === id)
  const intro = app && intros[app.id]
  const content = intro?.doc && guides[intro.doc]
  if (!app || !intro?.doc || !content) return <section className="not-found"><p className="eyebrow">404</p><h1>사용 안내를 찾을 수 없습니다</h1><Link className="text-link" to="/apps">앱 둘러보기 <Icon name="arrow" /></Link></section>
  const name = shortName(app.title)
  const canOpen = auth.canAccess(app.accessId ?? app.id)
  function resolve(doc: { path: string; category: string }, hash: string) {
    const guide = apps.find(item => intros[item.id].doc === doc.path)
    if (guide) return `/apps/${guide.id}/guide${hash}`
    return auth.canAccess(doc.category === 'development' ? 'documentations' : doc.category) ? documentRoute(doc, hash) : null
  }
  return <article className="guide-page">
    <p className="breadcrumb"><Link to="/">메인</Link><span>/</span><Link to="/apps">앱 둘러보기</Link><span>/</span><Link to={`/apps/${app.id}`}>{name}</Link><span>/</span>사용 안내</p>
    <div className="guide-bar">
      <span className="intro-icon"><AppIcon app={app} /></span>
      <p><strong>{name} 사용 안내</strong><span>{intro.tagline}</span></p>
      {canOpen ? <Link className="primary-action" to={app.path}>{name} 열기 <Icon name="arrow" /></Link> : <Link className="secondary-action" to={`/apps/${app.id}`}>소개와 이용 신청</Link>}
    </div>
    <div className="markdown"><DocMarkdown content={content} path={intro.doc} resolve={resolve} /></div>
  </article>
}
