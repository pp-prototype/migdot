import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { modules } from '../../shell/modules'
import { documents } from '../../shared/documents/catalog'
import { DocMarkdown } from '../../shared/documents/DocMarkdown'
import { documentRoute } from '../../shared/documents/links'
import { Icon } from '../../shared/Icon'

/* 문서 holds two sets: guides for the people using the apps, and the notes for building and running them. */
const sets: Record<string, { id: string; title: string }[]> = {
  documentations: [{ id: 'documentations', title: '사용 안내' }, { id: 'development', title: '개발 문서' }],
}

export default function ReportsPage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const { pathname } = useLocation()
  const page = modules.find(module => module.path === pathname.replace(/\/$/, ''))!
  const choices = sets[page.id] ?? [{ id: page.id, title: page.title }]
  // Developer notes used to sit beside the guides; a link saved before the split still finds its document.
  const asked = params.get('doc')
  const requested = documents.find(doc => doc.path === asked) ?? documents.find(doc => doc.path === asked?.replace('/docs/documentations/', '/docs/development/'))
  const set = choices.find(choice => choice.id === requested?.category) ?? choices.find(choice => choice.id === params.get('set')) ?? choices[0]
  const category = set.id
  const all = documents.filter(doc => doc.category === category)
  const matches = all.filter(doc => `${doc.title} ${doc.content}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const selected = matches.find(doc => doc.path === requested?.path) ?? matches[0]
  function choose(id: string) {
    setQuery('')
    setParams(id === choices[0].id ? {} : { set: id })
  }

  return <>
    <p className="breadcrumb"><Link to="/">메인</Link><span>/</span>{page.title}</p>
    <h1 className="page-title">{page.title}</h1><p className="intro">{page.description}</p>
    {choices.length > 1 && <nav className="doc-sets" aria-label="문서 묶음">{choices.map(choice => <button key={choice.id} type="button" aria-pressed={choice.id === category} onClick={() => choose(choice.id)}>{choice.title}<span>{documents.filter(doc => doc.category === choice.id).length}</span></button>)}</nav>}
    <button className="document-toggle" aria-expanded={listOpen} aria-controls="document-list" onClick={() => setListOpen(!listOpen)}><Icon name={page.id} />문서 목록 <span>{all.length}</span><Icon name="chevron" /></button>
    <div className={`reports ${listOpen ? 'list-open' : ''}`}><aside id="document-list"><div className="list-heading"><label htmlFor="search">{choices.length > 1 ? `${set.title} 찾기` : '문서 찾기'}</label><span>{matches.length}개</span></div><div className="search-field"><Icon name="search" /><input id="search" type="search" placeholder="제목이나 내용으로 검색" value={query} onChange={e => setQuery(e.target.value)} /></div><ul>{matches.map(doc => <li key={doc.path}><button aria-label={doc.title} aria-current={selected?.path === doc.path ? 'page' : undefined} onClick={() => { setParams({ doc: doc.path }); setListOpen(false) }}><span>{doc.title}</span>{doc.date && <time dateTime={doc.date}>{doc.date.replaceAll('-', '.')}</time>}</button></li>)}</ul>{matches.length === 0 && <p className="no-results">검색 결과가 없습니다.</p>}</aside><article className="markdown">{selected ? <><div className="document-meta"><span><Icon name={page.id} />{choices.length > 1 ? set.title : page.title}</span>{selected.date && <time dateTime={selected.date}>{selected.date.replaceAll('-', '.')}</time>}</div>
      <DocMarkdown content={selected.content} path={selected.path} resolve={documentRoute} onFollow={() => { setQuery(''); setListOpen(false) }} />
    </> : <div className="no-results"><Icon name="search" /><h2>표시할 문서가 없습니다.</h2><p>다른 검색어로 찾아보세요.</p></div>}<div className="document-footer"><Link className="text-link" to="/">MIG DOT 홈으로 <Icon name="arrow" /></Link></div></article></div>
  </>
}
