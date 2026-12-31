import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { statusOf, tierOf, TIER_NAMES, type LensWorkspace, type Project, type Showcase } from '../../../supabase/functions/_shared/lens.ts'
import { supabase } from '../../shared/lib/supabase'
import type { Save } from './Dashboard'
import { entriesOf, updateRecord } from './records'
import s from './records.module.css'
import e from './explore.module.css'

const examples: Showcase[] = [
  { alias_name: '새벽별', subject: '일렉기타', goal: '좋아하는 곡을 한 번에 녹음하기', tier: '골드', completed: 7, total: 12,
    intro: '어려운 네 마디만 느리게 반복했어요. 녹음해서 들으니 박자가 흔들리는 구간을 찾기 쉬웠습니다.',
    highlights: ['첫 리프 녹음', '메트로놈 90 BPM에 맞춰 1절 완주'], upcoming: ['브리지와 후렴 이어서 연주하기'], published: '2026-12-28' },
  { alias_name: '달빛상단', subject: '천하제일상 거상', goal: '각성 다문천왕 만들기', tier: '실버', completed: 5, total: 24,
    intro: '사냥과 재료 준비를 나눠 진행하고 있어요. 이번 주에는 다문천왕부에 집중합니다.',
    highlights: ['화포장 오문 사냥터 진입', '다문천왕 230레벨 달성'], upcoming: ['다문천왕부 확보', '상시 강주박 수단 확보'], published: '2026-12-22' },
  { alias_name: '한쪽씩', subject: '독서', goal: '토지 전권 완독', tier: '브론즈', completed: 3, total: 20,
    intro: '등장인물 관계를 직접 그리면서 읽고 있습니다.', highlights: ['1~3권 완독', '인물 관계도 그리기'], upcoming: ['4권 완독'], published: '2026-12-17' },
]

const pageSize = 12

async function browse(preview: boolean, query: string, page: number): Promise<Showcase[]> {
  if (preview) return examples.filter(x => [x.subject, x.goal, x.alias_name].join(' ').toLowerCase().includes(query.toLowerCase()))
  if (!supabase) throw new Error('offline')
  const { data, error } = await supabase.rpc('lens_explore', { search_text: query, skip_rows: page * pageSize })
  if (error) throw error
  return data ?? []
}

function ProjectCard({ card, expanded = false }: { card: Showcase; expanded?: boolean }) {
  const rank = TIER_NAMES.findIndex(name => name === card.tier)
  return <article className={e.card} data-color={Math.max(rank, 0) % 3}>
    <header>
      <span>{card.subject}</span>
      <small>{card.tier}</small>
    </header>
    <h2>{card.goal}</h2>
    <small>{card.alias_name} · {card.published?.slice(0, 10)}</small>
    <progress value={card.completed} max={card.total || 1} aria-label="미션 진행률" />
    <small>미션 {card.completed} / {card.total} 완료</small>
    {card.intro && <p>{card.intro}</p>}
    <details open={expanded}>
      <summary>도전 과정 보기</summary>
      {card.highlights.length > 0 && <><h3>해낸 일</h3><ul>{card.highlights.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
      {card.upcoming.length > 0 && <><h3>다음 도전</h3><ul>{card.upcoming.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
      {!card.highlights.length && !card.upcoming.length && <p>공개한 미션이 없습니다.</p>}
    </details>
  </article>
}

type Props = { workspace: LensWorkspace; save: Save; preview: boolean }

function Directory({ preview }: { preview: boolean }) {
  const [text, setText] = useState('')
  const [request, setRequest] = useState({ query: '', page: 0 })
  const [cards, setCards] = useState<Showcase[]>()
  const [failed, setFailed] = useState(false)
  function load(query: string, page = 0) {
    setCards(undefined)
    setFailed(false)
    setRequest({ query, page })
  }
  useEffect(() => {
    let live = true
    browse(preview, request.query, request.page).then(result => {
      if (live) setCards(result)
    }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [request, preview])
  return <>
    <form className={e.search} onSubmit={event => { event.preventDefault(); load(text.trim()) }}>
      <input type="search" aria-label="공개 프로젝트 검색" placeholder="게임, 목표, 닉네임 검색" maxLength={80}
        value={text} onChange={event => setText(event.target.value)} />
      <button className={s.primary}>검색</button>
      {request.query && <button type="button" onClick={() => { setText(''); load('') }}>초기화</button>}
    </form>
    {failed ? <div role="alert">공개 프로젝트를 불러오지 못했습니다. <button onClick={() => load(request.query, request.page)}>다시 시도</button></div>
      : !cards ? <p role="status">공개 프로젝트를 불러오는 중…</p>
      : cards.length === 0 ? <p>{request.query ? '검색 결과가 없습니다.' : '아직 다른 회원이 공개한 프로젝트가 없습니다.'}</p>
      : <div className={s.grid}>{cards.slice(0, pageSize).map((card, i) => <ProjectCard key={i} card={card} />)}</div>}
    {(request.page > 0 || (cards && cards.length > pageSize)) && <nav>
      <button disabled={!request.page} onClick={() => load(request.query, request.page - 1)}>이전</button>
      <span>{request.page + 1}쪽</span>
      <button disabled={!cards || cards.length <= pageSize} onClick={() => load(request.query, request.page + 1)}>다음</button>
    </nav>}
  </>
}

function Publish({ project, save }: { project: Project; save: Save }) {
  const old = project.showcase
  const [alias, setAlias] = useState(old?.alias_name ?? '')
  const [intro, setIntro] = useState(old?.intro ?? '')
  const [chosen, setChosen] = useState(() => project.achievements.filter(a =>
    (statusOf(project, a.id) === 'cleared' ? old?.highlights : old?.upcoming)?.includes(a.title)).map(a => a.id))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const done = entriesOf(project)
  const pick = (completed: boolean) => project.achievements.filter(a =>
    chosen.includes(a.id) && (statusOf(project, a.id) === 'cleared') === completed).map(a => a.title.slice(0, 160))
  const card: Showcase = {
    alias_name: alias.trim() || '익명', intro: intro.trim(), subject: project.subject.slice(0, 120), goal: project.goal.slice(0, 180),
    completed: done.length, total: project.achievements.length, tier: TIER_NAMES[tierOf(project)] ?? '입문',
    highlights: pick(true), upcoming: pick(false), published: new Date().toISOString(),
  }
  async function publish(visible: boolean) {
    if (busy) return
    setBusy(true)
    const ok = await updateRecord(save, project, { showcase: visible ? { ...card, visible: true } : undefined })
    setMessage(ok ? visible ? '렌즈 회원에게 공개했습니다.' : '공개를 중단했습니다.' : '저장하지 못했습니다. 최신 내용을 확인해 주세요.')
    setBusy(false)
  }
  return <>
    <div className={s.split}>
      <section className={s.panel}>
        <h2>{old ? '공개 중 · 내용 편집' : '비공개 · 공개할 내용 선택'}</h2>
        <p>다른 렌즈 회원에게 미리보기에 표시된 정보만 공개합니다. 이후 변경은 직접 갱신할 때 반영됩니다.</p>
        <p>사진, 소감, 의뢰서와 회신서는 제외됩니다. 목표와 소개에 개인정보가 없는지 확인하세요.</p>
        <fieldset disabled={busy} onChange={() => setMessage('')}>
          <label>공개 닉네임<input maxLength={24} value={alias} placeholder="비우면 익명" onChange={event => setAlias(event.target.value)} /></label>
          <label>프로젝트 소개<textarea rows={3} maxLength={400} value={intro} onChange={event => setIntro(event.target.value)} placeholder="도전하는 이유나 나만의 방법을 적어 보세요." /></label>
          <details className={e.choices}>
            <summary>공개할 미션 선택 · {chosen.length}/10</summary>
            {project.achievements.map(a => <label key={a.id}>
              <input type="checkbox" checked={chosen.includes(a.id)} disabled={chosen.length >= 10 && !chosen.includes(a.id)}
                onChange={event => setChosen(event.target.checked ? [...chosen, a.id] : chosen.filter(id => id !== a.id))} />
              {statusOf(project, a.id) === 'cleared' ? '완료' : '도전'} · {a.title}
            </label>)}
          </details>
        </fieldset>
      </section>
      <section className={s.panel}>
        <h2>공개 미리보기</h2>
        <ProjectCard card={card} expanded />
        <nav>
          <button disabled={busy || chosen.length > 10} className={s.primary} onClick={() => publish(true)}>{old ? '공개 내용 갱신' : '렌즈 회원에게 공개'}</button>
          {old && <button disabled={busy} onClick={() => publish(false)}>공개 중단</button>}
        </nav>
        {message && <p role="status">{message}</p>}
        {old && <details className={e.choices}><summary>현재 회원에게 보이는 내용</summary><ProjectCard card={old} expanded /></details>}
      </section>
    </div>
  </>
}

export function Explore({ workspace, save, preview }: Props) {
  const [manage, setManage] = useState(false)
  const [id, setId] = useState(workspace.activeProject ?? '')
  const project = workspace.projects.find(p => p.id === id) ?? workspace.projects[0]
  return <section className={s.page}>
    <header><div><small>렌즈 · 회원 공간</small><h1>프로젝트 둘러보기</h1></div>
      <nav><Link to="/lens">대시보드</Link><Link to="/lens/library">내 프로젝트</Link></nav>
    </header>
    <nav>
      <button aria-pressed={!manage} onClick={() => setManage(false)}>다른 사람의 도전</button>
      <button aria-pressed={manage} onClick={() => setManage(true)}>내 공개 설정</button>
    </nav>
    {preview && <p className={e.info}>체험용 예시입니다. 실제 회원에게 공개되지 않습니다.</p>}
    {!manage ? <Directory preview={preview} /> : project ? <>
      <select aria-label="공개할 프로젝트" value={project.id} onChange={event => setId(event.target.value)}>
        {workspace.projects.map(p => <option key={p.id} value={p.id}>{p.goal} · {p.showcase ? '공개 중' : '비공개'}</option>)}
      </select>
      <Publish key={project.id} project={project} save={save} />
    </> : <Link to="/lens/new">먼저 프로젝트를 만들어 주세요.</Link>}
  </section>
}
