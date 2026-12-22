import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../shared/auth/context'
import { useAccessRequests } from '../shared/auth/requests'
import { Icon } from '../shared/Icon'
import { documentIndex } from '../shared/documents/index'
import { groups, intros } from './appIntros'
import { modules } from './modules'

/* "앱 둘러보기" (/apps) and each app's introduction (/apps/:id), for every signed-in account. */
const apps = modules.filter(module => module.kind === 'app' && intros[module.id])
type App = (typeof apps)[number]
type Requests = ReturnType<typeof useAccessRequests>
const accessOf = (app: App) => app.accessId ?? app.id
const shortName = (app: App) => app.title.split(' · ')[0]

export default function AppsPage() {
  const { id } = useParams()
  const requests = useAccessRequests()
  if (!id) return <Catalog requests={requests} />
  const app = apps.find(item => item.id === id)
  if (!app) return <section className="not-found"><p className="eyebrow">404</p><h1>소개할 앱을 찾을 수 없습니다</h1><Link className="text-link" to="/apps">앱 둘러보기 <Icon name="arrow" /></Link></section>
  return <Intro key={app.id} app={app} requests={requests} />
}

function useAppState(requests: Requests) {
  const auth = useAuth()
  return (app: App): 'open' | 'requested' | 'closed' => auth.canAccess(accessOf(app)) ? 'open' : requests.requested.includes(accessOf(app)) ? 'requested' : 'closed'
}

function Catalog({ requests }: { requests: Requests }) {
  const stateOf = useAppState(requests)
  const label = { open: '사용 중', requested: '신청함', closed: '' }
  return <>
    <p className="breadcrumb"><Link to="/">메인</Link><span>/</span>앱 둘러보기</p>
    <h1 className="page-title">앱 둘러보기</h1>
    <p className="intro">MIG DOT에 있는 작은 앱들입니다. 소개를 읽고, 쓰고 싶은 앱은 이용 신청을 남겨 주세요.</p>
    {groups.map(group => {
      const members = apps.filter(app => intros[app.id].group === group.id)
      return members.length > 0 && <section className="catalog-group" key={group.id} aria-labelledby={`group-${group.id}`}>
        <div className="section-heading"><h2 id={`group-${group.id}`}>{group.title}</h2><p>{group.description}</p></div>
        <div className="catalog-grid">{members.map(app => {
          const state = stateOf(app)
          return <Link className="card catalog-card" key={app.id} to={`/apps/${app.id}`} aria-label={`${app.title} 소개`}>
            <span className="module-icon"><Icon name={app.icon ?? 'grid'} /></span>
            <span className="catalog-name"><strong>{shortName(app)}</strong>{state !== 'closed' && <span className={`catalog-state ${state}`}>{label[state]}</span>}</span>
            <span className="catalog-tagline">{intros[app.id].tagline}</span>
          </Link>
        })}</div>
      </section>
    })}
  </>
}

function Intro({ app, requests }: { app: App; requests: Requests }) {
  const auth = useAuth()
  const intro = intros[app.id]
  const state = useAppState(requests)(app)
  const doc = intro.doc && auth.canAccess('documentations') && documentIndex.some(entry => entry.path === intro.doc) ? intro.doc : null
  const pairs = intro.pairs.flatMap(id => apps.filter(item => item.id === id))
  return <article className="app-intro">
    <p className="breadcrumb"><Link to="/">메인</Link><span>/</span><Link to="/apps">앱 둘러보기</Link><span>/</span>{shortName(app)}</p>
    <header className="intro-hero">
      <span className="intro-icon"><Icon name={app.icon ?? 'grid'} /></span>
      <div className="intro-copy">
        <h1>{app.title}</h1>
        <p>{intro.tagline}</p>
      </div>
      <div className="intro-action"><Action app={app} state={state} requests={requests} /></div>
    </header>
    <div className="intro-columns">
      <section aria-labelledby="good-for"><h2 id="good-for">이럴 때 좋아요</h2><ul className="intro-good">{intro.goodFor.map(line => <li key={line}><Icon name="check" />{line}</li>)}</ul></section>
      <section aria-labelledby="steps"><h2 id="steps">이렇게 시작해요</h2><ol className="intro-steps">{intro.steps.map(step => <li key={step}>{step}</li>)}</ol></section>
    </div>
    {pairs.length > 0 && <section className="intro-pairs" aria-labelledby="pairs"><h2 id="pairs">함께 쓰면 좋아요</h2><div>{pairs.map(item => <Link key={item.id} to={`/apps/${item.id}`}><Icon name={item.icon ?? 'grid'} />{shortName(item)}</Link>)}</div></section>}
    {doc && <Link className="text-link intro-doc" to={`/documentations?${new URLSearchParams({ doc })}`}>자세한 사용법 보기 <Icon name="arrow" /></Link>}
  </article>
}

function Action({ app, state, requests }: { app: App; state: 'open' | 'requested' | 'closed'; requests: Requests }) {
  const auth = useAuth()
  const pending = auth.status === 'ready' && !auth.access?.approved
  if (state === 'open') return <Link className="primary-action" to={app.path}>{shortName(app)} 열기 <Icon name="arrow" /></Link>
  if (requests.status === 'loading') return <p role="status" className="action-note">신청 상태를 확인하는 중입니다…</p>
  if (requests.status === 'unavailable') return <><button type="button" className="primary-action" disabled>이용 신청 준비 중</button><p className="action-note">이용 신청은 운영 설정을 마친 뒤 열립니다. 그전에는 운영자에게 직접 알려 주세요.</p></>
  if (state === 'requested') return <>
    <p className="request-done" role="status"><Icon name="check" />이용 신청을 남겼어요</p>
    <p className="action-note">운영자가 확인하면 이 앱이 내 앱에 나타납니다.</p>
    <button type="button" className="secondary-action" disabled={requests.busy} onClick={() => void requests.cancel(accessOf(app))}>신청 취소</button>
    {requests.error && <p className="auth-error" role="alert">{requests.error}</p>}
  </>
  return <>
    <button type="button" className="primary-action" disabled={requests.busy} onClick={() => void requests.request(accessOf(app))}>이용 신청</button>
    {app.accessId && <p className="action-note">{shortName(modules.find(module => module.id === app.accessId) as App)}와 함께 열립니다.</p>}
    {pending && <p className="action-note">계정 승인과 함께 확인됩니다.</p>}
    {requests.error && <p className="auth-error" role="alert">{requests.error}</p>}
  </>
}
