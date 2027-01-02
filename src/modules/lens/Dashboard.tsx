import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  choreDone, clear, nextGoal, outcomeOf, requirementsOf, pointsFor, pointsOf, press, seasonOf, statusOf, systemLine, tierOf, tiersOf, unclear, unpress,
  type Achievement, type Day, type LensEvent, type LensWorkspace, type Project,
} from '../../../supabase/functions/_shared/lens.ts'
import { Profile, ProjectShelf } from './Profile'
import heroDefault from './art/hero-default.svg?url'
import s from './lens.module.css'
import { MissionRow, WeeklyRow, type MissionState } from './Missions'

/** Applies `make` to the latest saved board, after any save still running. The saved board, or null when it was not saved. */
export type Save = (make: (w: LensWorkspace) => LensWorkspace) => Promise<LensWorkspace | null>
/** Where photos go: a private folder when signed in, the page's memory in the preview. */
export type Photos = { url: (path: string) => string | undefined; upload: (file: File) => Promise<string>; remove: (paths: string[]) => void }

const emblems = import.meta.glob('./art/tier-*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const emblem = (i: number) => emblems[`./art/tier-${i}.svg`]
const fmt = (n: number) => n.toLocaleString('ko-KR')
type Tab = 'area' | 'play' | 'level' | 'gate' | 'collect' | 'weekly'
const TABS: [Tab, string][] = [['level', '레벨'], ['gate', '관문'], ['collect', '수집·제작'], ['area', '지역 입장'], ['play', '플레이 탐구'], ['weekly', '주간 성장']]

function categoryOf(a: Achievement, gates: Set<string>): Tab {
  // A tier's gate belongs with the gates even when its title says 레벨.
  if (gates.has(a.id) || a.type === 'BOSS' || a.type === 'FINISH') return 'gate'
  if (a.type === 'PLAY') return 'play'
  if (/격파|토벌/.test(a.title)) return 'gate'
  if (a.type === 'AREA' || /입장|진입|첫 방문/.test(a.title)) return 'area'
  if (a.type === 'SKILL' || a.type === 'FIRST') return 'play'
  return /레벨/.test(a.title) ? 'level' : 'collect'
}
type Float = { id: number; x: number; y: number; text: string; tone: 'points' | 'weekly' }

export function Dashboard({ workspace, project, today, save, photos }: { workspace: LensWorkspace; project: Project; today: Day; save: Save; photos: Photos }) {
  const navigate = useNavigate()
  const tiers = tiersOf(project)
  const tier = tierOf(project)
  const gates = new Set(tiers.flatMap(t => (t.gate ? [t.gate] : [])))
  const [tab, setTab] = useState<Tab>(() => {
    const categories = project.achievements.map(a => categoryOf(a, gates))
    return categories.includes('level') ? 'level' : categories[0] ?? (project.chores.length ? 'weekly' : 'level')
  })
  const [picked, setPicked] = useState<number | null>(null)
  const [toast, setToast] = useState<{ text: string; big: boolean } | null>(null)
  const [floats, setFloats] = useState<Float[]>([])
  const [shaking, setShaking] = useState<string | null>(null)
  const [bump, setBump] = useState(0)
  const timers = useRef<number[]>([])
  const floatId = useRef(0)
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])
  const later = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)) }
  const say = (event: LensEvent, big = false) => {
    const text = systemLine(event)
    setToast({ text, big })
    later(3600, () => setToast(current => (current?.text === text ? null : current)))
  }
  const rise = (x: number, y: number, text: string, tone: Float['tone']) => {
    const id = ++floatId.current
    setFloats(list => [...list, { id, x: x - 24, y: y - 16, text, tone }])
    later(950, () => setFloats(list => list.filter(item => item.id !== id)))
  }
  /** Changes this project on top of the latest saved board and makes it the one that opens first next time. */
  const change = (make: (p: Project) => Project) => {
    const seen: { before?: Project; after?: Project } = {}
    return save(w => {
      const p = w.projects.find(item => item.id === project.id)
      if (!p) return w
      const next = make(p)
      seen.before = p
      seen.after = next
      return next === p ? w : { ...w, activeProject: project.id, projects: w.projects.map(item => (item.id === project.id ? next : item)) }
    }).then(saved => (saved && seen.before && seen.after && seen.after !== seen.before ? { before: seen.before, after: seen.after } : null))
  }

  const points = pointsOf(project)
  const current = tier >= 0 ? tiers[tier] : null
  const nextTier = tiers[tier + 1]
  const shown = picked ?? Math.min(tier + 1, tiers.length - 1)
  const season = seasonOf(project, today)
  const weekly = project.chores.filter(c => choreDone(project, c.id, today)).length
  const goal = nextGoal(project)
  const isCleared = (id: string) => project.clears.some(c => c.achievement === id)
  const hero = (project.photo && photos.url(project.photo)) || heroDefault
  const span = current ? current.need : 0
  const progress = nextTier ? Math.min(100, Math.max(0, ((points - span) / (nextTier.need - span)) * 100)) : 100
  const weeksFor = (a: Achievement) => Math.max(1, Math.ceil((a.estimate ? (a.estimate.min + a.estimate.max) / 120 : 10) / Math.max(1, project.weeklyHours)))

  const duration = (a: Achievement) => a.estimate && a.estimate.max <= 60
    ? `약 ${Math.ceil(a.estimate.expected)}분` : `약 ${weeksFor(a)}주`

  const tapMission = async (event: MouseEvent, a: Achievement, state: MissionState) => {
    if (state === 'locked') {
      setShaking(a.id)
      later(320, () => setShaking(null))
      say({ kind: 'locked', needs: a.after.flatMap(id => (isCleared(id) ? [] : project.achievements.filter(x => x.id === id).map(x => x.title))) })
      return
    }
    if (state === 'cleared') return navigate('/lens/gallery/' + project.id + '/' + a.id)
    const at = new Date(), x = event.clientX, y = event.clientY
    const done = await change(p => clear(p, a.id, at))
    if (!done) return
    rise(x, y, `+${fmt(pointsFor(a))}`, 'points')
    const from = tierOf(done.before), to = tierOf(done.after)
    if (to > from) {
      setBump(n => n + 1)
      const reached = tiersOf(done.after)[to]
      say({ kind: 'tier', from: from >= 0 ? tiers[from].name : '입문', to: reached.name, outcome: outcomeOf(done.after, reached) }, true)
    } else {
      say({ kind: 'achievement', title: a.title, unlock: a.unlock })
    }
  }
  const claim = async (event: MouseEvent, id: string, done: boolean) => {
    if (done) {
      if (window.confirm('이번 주에 완료한 것을 되돌릴까요?')) await change(p => unpress(p, id, today))
      return
    }
    const at = new Date(), x = event.clientX, y = event.clientY
    if (await change(p => press(p, id, at))) rise(x, y, '완료', 'weekly')
  }
  const attach = async (id: string, file: File) => {
    let path: string
    try { path = await photos.upload(file) } catch (error) {
      setToast({ text: error instanceof Error ? error.message : '사진을 올리지 못했습니다.', big: false })
      return
    }
    const done = await change(p => {
      const cover = p.captures.find(c => c.achievement === id)
      return { ...p, captures: [{ achievement: id, path, at: new Date().toISOString() }, ...p.captures.filter(c => c !== cover)] }
    })
    const old = done?.before.captures.find(c => c.achievement === id)
    photos.remove(!done ? [path] : old ? [old.path] : [])
  }
  const takeBack = async (a: Achievement) => {
    if (window.confirm(`'${a.title}'을 깨기 전으로 되돌릴까요? 붙인 사진은 남습니다.`)) await change(p => unclear(p, a.id))
  }
  const missions = project.achievements.filter(a => categoryOf(a, gates) === tab)
  const noteOf = (a: Achievement, state: MissionState) => state === 'cleared' ? '완료 · 전시실 보기'
    : state === 'locked' ? `선행: ${a.after.filter(id => !isCleared(id)).map(id => project.achievements.find(x => x.id === id)?.title).filter(Boolean).join(', ')}`
    : `${goal?.id === a.id ? '다음 목표 · ' : ''}${duration(a)}`
  const t = tiers[shown]
  const required = requirementsOf(project, t)
  const completed = required.filter(a => isCleared(a.id)).length
  const detail = useRef<HTMLElement>(null)

  return <>
    <Profile workspace={workspace} project={project} save={save} photos={photos} />
    <ProjectShelf workspace={workspace} project={project} photos={photos} />
    <nav className={s.projectActions} aria-label="프로젝트 도구">
        <Link className={s.secondary} to={`/lens/p/${project.id}/growth`}>성장 기록</Link>
        <Link className={s.secondary} to={`/lens/p/${project.id}/supplement`}>프로젝트 보완</Link>
        <Link className={s.secondary} to={`/lens/p/${project.id}/edit`}>고치기</Link>
    </nav>

    <section className={s.band} style={{ backgroundImage: `url("${hero}")` }}>
      <div className={s.bandText}>
        <small>렌즈 시즌 · {project.subject}</small>
        <h1>{project.goal}</h1>
        <span className={s.pill}>{season.ended ? '시즌 종료' : `남은 기간 D-${season.daysLeft}`} · {season.week}/{season.weeks}주</span>
        <span className={s.pill}>이번 주 숙제 {weekly}/{project.chores.length}</span>
      </div>
      <div className={s.purse}>
        <div><small>렌즈 포인트</small><b>{fmt(points)}</b></div>
        <div aria-label={`누적 숙제 ${project.presses.length}회`}><small>누적 숙제</small><b>{project.presses.length}회</b></div>
      </div>
    </section>

    <div className={s.dashGrid}>
      <section className={s.win} aria-label={`내 티어 ${current?.name ?? '입문'}`} style={{ '--tc': current ? `var(--t${tier})` : '#97a0c8' } as CSSProperties}>
        <div className={s.winTitle}><span>내 티어</span><span>{season.week}주차</span></div>
        <div className={s.myTier}>
          {current ? <img key={bump} className={s.emblemBig} data-bump={bump || undefined} src={emblem(tier)} alt="" /> : <div className={s.emblemEmpty} />}
          <h2>{current?.name ?? '입문'}</h2>
          {current && <p className={s.outcome}>{outcomeOf(project, current)}</p>}
          <p className={s.myPoints}><b>{fmt(points)}점</b></p>
          <div className={s.bar}><i style={{ width: `${progress}%` }} /></div>
          <p className={s.nextLine}>{nextTier ? points >= nextTier.need ? `${nextTier.name} 필수 미션 남음` : `${nextTier.name}까지 ${fmt(Math.max(0, nextTier.need - points))}점 남음` : '최고 티어'}</p>
          {nextTier && <p className={s.gateNote}>다음 단계 · {outcomeOf(project, nextTier)}</p>}
        </div>
      </section>

      <section className={`${s.win} ${s.missionWin}`}>
        <div className={s.winTitle}><span>미션</span><span>완료 {project.clears.filter(c => project.achievements.some(a => a.id === c.achievement)).length} / {project.achievements.length}</span></div>
        <div className={s.missionTabs} role="tablist" aria-label="미션">
          {TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
        </div>
        <div key={tab} className={s.missionList} role="tabpanel" aria-label={TABS.find(([key]) => key === tab)?.[1]}>
          {tab === 'weekly'
            ? <><small className={s.hintDark}>매주 반복 · 이번 주 {weekly}/{project.chores.length} 완료</small>{project.chores.map(c => { const done = choreDone(project, c.id, today); return <WeeklyRow key={c.id} chore={c} done={done} onClaim={event => claim(event, c.id, done)} /> })}</>
            : missions.length ? missions.map(a => {
              const state = statusOf(project, a.id)
              const capture = project.captures.find(c => c.achievement === a.id)
              return <div key={a.id} className={shaking === a.id ? s.shake : undefined}><MissionRow a={a} points={pointsFor(a)} state={state} next={goal?.id === a.id} note={noteOf(a, state)}
                photo={capture && photos.url(capture.path)} onTap={event => tapMission(event, a, state)} onPick={file => attach(a.id, file)} onUndo={() => takeBack(a)} /></div>
            }) : <p className={s.hintDark}>이 분류의 미션이 없습니다.</p>}
        </div>
      </section>

      <div className={s.sideCol}>
        <section className={s.win}>
          <div className={s.winTitle}><span>다음 목표</span></div>
          {goal ? <div className={s.goal}>
            <b className={s.goalPoints}>+{fmt(pointsFor(goal))}</b>
            <h3>{goal.title}</h3>
            <p>주 {project.weeklyHours}시간이면 {duration(goal)}{goal.unlock ? ` · ${goal.unlock}` : ''}</p>
          </div> : <p className={s.hintDark}>모든 미션을 깼습니다.</p>}
        </section>
        <section ref={detail} tabIndex={-1} className={s.win} aria-label={`${t.name} 도달 조건`}>
          <div className={s.winTitle}><span>{t.name} 도달 조건</span><span>{shown <= tier ? '달성' : fmt(t.need) + '점 필요'}</span></div>
          <p className={s.outcome}>{outcomeOf(project, t)}</p>
          {required.length > 0 ? <>
            <strong>필수 미션 {completed}/{required.length}</strong>
            <ul className={s.conditions}>{required.map(a => <li key={a.id} data-done={isCleared(a.id)}>
              <span>{isCleared(a.id) ? '완료' : '남음'}</span> {a.title}
            </li>)}</ul>
          </> : <Link className={s.linkButton} to={`/lens/p/${project.id}/edit`}>고치기에서 필수 미션 지정</Link>}
          {shown > tier + 1 && <p className={s.hintDark}>이전 티어 조건도 모두 충족해야 합니다.</p>}
          {t.reward && <p>내가 정한 보상 · {t.reward}</p>}
        </section>
      </div>

      <div className={s.ladder}>
        {tiers.map((x, i) => <button key={x.name} type="button" className={s.rung} data-state={i < tier ? 'done' : i === tier ? 'now' : 'lock'} aria-pressed={i === shown}
          aria-label={`${x.name} ${fmt(x.need)}점`} onClick={() => { setPicked(i); detail.current?.focus({ preventScroll: true }); detail.current?.scrollIntoView({ block: 'nearest' }) }}>
          {x.gate && <span className={s.gateMark}>관문</span>}
          <img src={emblem(i)} alt="" />
          <b>{x.name}</b><small>{fmt(x.need)}</small>
        </button>)}
      </div>
    </div>

    {floats.map(f => <span key={f.id} className={`${s.float} ${f.tone === 'weekly' ? s.floatCoin : s.floatPoints}`} style={{ left: f.x, top: f.y }} aria-hidden>{f.text}</span>)}
    <div className={s.toast} role="status" aria-live="polite" data-tone={toast?.big ? 'tier' : undefined} data-hidden={toast ? undefined : true}>{toast?.text}</div>
  </>
}
