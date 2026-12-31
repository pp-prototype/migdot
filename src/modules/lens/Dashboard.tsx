import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  choreDone, clear, coinsOf, nextGoal, passOf, pointsFor, pointsOf, press, seasonOf, statusOf, systemLine, tierOf, tiersOf, unclear, unpress,
  type Achievement, type Day, type LensEvent, type LensWorkspace, type Project,
} from '../../../supabase/functions/_shared/lens.ts'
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
type Tab = 'level' | 'gate' | 'collect' | 'weekly'
const TABS: [Tab, string][] = [['level', '레벨'], ['gate', '관문'], ['collect', '수집·제작'], ['weekly', '주간 성장']]

function categoryOf(a: Achievement, gates: Set<string>): Tab {
  // A tier's gate belongs with the gates even when its title says 레벨.
  if (gates.has(a.id) || a.type === 'BOSS' || a.type === 'FINISH') return 'gate'
  return /레벨/.test(a.title) ? 'level' : 'collect'
}
const rewardText = (name: string, mine?: string) => [`${name} 훈장`, '칭호', ...(mine ? [mine] : [])].join(', ')

type Float = { id: number; x: number; y: number; text: string; tone: 'points' | 'coin' }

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
  const [writing, setWriting] = useState(false)
  const [draft, setDraft] = useState('')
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
  const pass = passOf(project, today)
  const goal = nextGoal(project)
  const isCleared = (id: string) => project.clears.some(c => c.achievement === id)
  const hero = (project.photo && photos.url(project.photo)) || heroDefault
  const span = current ? current.need : 0
  const progress = nextTier ? Math.min(100, Math.max(0, ((points - span) / (nextTier.need - span)) * 100)) : 100
  const weeksFor = (a: Achievement) => Math.max(1, Math.ceil((a.estimate ? (a.estimate.min + a.estimate.max) / 120 : 10) / Math.max(1, project.weeklyHours)))

  const tapMission = async (event: MouseEvent, a: Achievement, state: MissionState) => {
    if (state === 'locked') {
      setShaking(a.id)
      later(320, () => setShaking(null))
      say({ kind: 'locked', needs: a.after.flatMap(id => (isCleared(id) ? [] : project.achievements.filter(x => x.id === id).map(x => x.title))) })
      return
    }
    if (state === 'cleared') return
    const at = new Date(), x = event.clientX, y = event.clientY
    const done = await change(p => clear(p, a.id, at))
    if (!done) return
    rise(x, y, `+${fmt(pointsFor(a))}`, 'points')
    const from = tierOf(done.before), to = tierOf(done.after)
    if (to > from) {
      setBump(n => n + 1)
      const reached = tiersOf(done.after)[to]
      say({ kind: 'tier', from: from >= 0 ? tiers[from].name : '입문', to: reached.name, reward: rewardText(reached.name, reached.reward) }, true)
    }
  }
  const claim = async (event: MouseEvent, id: string, done: boolean) => {
    if (done) {
      if (window.confirm('이번 주에 완료한 것을 되돌릴까요?')) await change(p => unpress(p, id, today))
      return
    }
    const at = new Date(), x = event.clientX, y = event.clientY
    if (await change(p => press(p, id, at))) rise(x, y, '+300', 'coin')
  }
  const attach = async (id: string, file: File) => {
    let path: string
    try { path = await photos.upload(file) } catch (error) {
      setToast({ text: error instanceof Error ? error.message : '사진을 올리지 못했습니다.', big: false })
      return
    }
    const done = await change(p => ({ ...p, captures: [...p.captures.filter(c => c.achievement !== id), { achievement: id, path, at: new Date().toISOString() }] }))
    photos.remove(done ? done.before.captures.filter(c => c.achievement === id).map(c => c.path) : [path])
  }
  const takeBack = async (a: Achievement) => {
    if (window.confirm(`'${a.title}'을 깨기 전으로 되돌릴까요? 붙인 사진은 남습니다.`)) await change(p => unclear(p, a.id))
  }
  const saveReward = async () => {
    const reward = draft.trim()
    const done = await change(p => ({
      ...p,
      tiers: tiersOf(p).map(({ need, gate, reward: old }, i) => {
        const mine = i === shown ? reward : old
        return { need, ...(gate ? { gate } : {}), ...(mine ? { reward: mine } : {}) }
      }),
    }))
    if (done) setWriting(false)
  }

  const missions = project.achievements.filter(a => categoryOf(a, gates) === tab)
  const noteOf = (a: Achievement, state: MissionState) => state === 'cleared' ? '완료'
    : state === 'locked' ? `선행: ${a.after.filter(id => !isCleared(id)).map(id => project.achievements.find(x => x.id === id)?.title).filter(Boolean).join(', ')}`
    : `${goal?.id === a.id ? '다음 목표 · ' : ''}약 ${weeksFor(a)}주`
  const t = tiers[shown]

  return <>
    <div className={s.tabs} role="tablist" aria-label="프로젝트">
      {workspace.projects.filter(p => p.status !== 'closed').map(p =>
        <button key={p.id} type="button" role="tab" className={s.tab} aria-selected={p.id === project.id}
          onClick={() => navigate(`/lens/p/${p.id}`)}>{p.subject} · {p.goal}</button>)}
      <span className={s.tabLinks}>
        <Link className={s.secondary} to={`/lens/p/${project.id}/edit`}>고치기</Link>
        <Link className={s.secondary} to="/lens/library">프로젝트</Link>
      </span>
    </div>

    <section className={s.band} style={{ backgroundImage: `url("${hero}")` }}>
      <div className={s.bandText}>
        <small>렌즈 시즌 · {project.subject}</small>
        <h1>{project.goal}</h1>
        <span className={s.pill}>{season.ended ? '시즌 종료' : `남은 기간 D-${season.daysLeft}`} · {season.week}/{season.weeks}주</span>
        <span className={s.pill}>이번 주 패스 {pass.points}/{pass.cap}</span>
      </div>
      <div className={s.purse}>
        <div><small>렌즈 포인트</small><b>{fmt(points)}</b></div>
        <div aria-label={`짬 코인 ${fmt(coinsOf(project))}`}><small>짬 코인</small><b className={s.coin}>{fmt(coinsOf(project))}</b></div>
      </div>
    </section>

    <div className={s.dashGrid}>
      <section className={s.win} aria-label={`내 티어 ${current?.name ?? '입문'}`} style={{ '--tc': current ? `var(--t${tier})` : '#97a0c8' } as CSSProperties}>
        <div className={s.winTitle}><span>내 티어</span><span>{season.week}주차</span></div>
        <div className={s.myTier}>
          {current ? <img key={bump} className={s.emblemBig} data-bump={bump || undefined} src={emblem(tier)} alt="" /> : <div className={s.emblemEmpty} />}
          <h2>{current?.name ?? '입문'}</h2>
          <p className={s.myPoints}><b>{fmt(points)}점</b></p>
          <div className={s.bar}><i style={{ width: `${progress}%` }} /></div>
          <p className={s.nextLine}>{nextTier ? `${nextTier.name}까지 ${fmt(Math.max(0, nextTier.need - points))}점 남음` : '최고 티어'}</p>
          {nextTier?.gate && !isCleared(nextTier.gate) && <p className={s.gateNote}>{nextTier.name}는 점수와 함께 <b>{project.achievements.find(a => a.id === nextTier.gate)?.title}</b>이 필요합니다.</p>}
        </div>
      </section>

      <section className={`${s.win} ${s.missionWin}`}>
        <div className={s.winTitle}><span>미션</span><span>완료 {project.clears.filter(c => project.achievements.some(a => a.id === c.achievement)).length} / {project.achievements.length}</span></div>
        <div className={s.missionTabs} role="tablist" aria-label="미션">
          {TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
        </div>
        <div className={s.missionList}>
          {tab === 'weekly'
            ? project.chores.map(c => { const done = choreDone(project, c.id, today); return <WeeklyRow key={c.id} chore={c} done={done} onClaim={event => claim(event, c.id, done)} /> })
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
            <p>주 {project.weeklyHours}시간이면 약 {weeksFor(goal)}주{goal.unlock ? ` · ${goal.unlock}` : ''}</p>
          </div> : <p className={s.hintDark}>모든 미션을 깼습니다.</p>}
        </section>
        <section className={s.win} aria-label={`${t.name} 보상`}>
          <div className={s.winTitle}><span>{t.name} 보상</span><span>{fmt(t.need)}점</span></div>
          <div className={s.rewards}>
            <div><img src={emblem(shown)} alt="" />{t.name} 훈장</div>
            <div><span className={s.rewardMark}>칭호</span>{t.name} 도전자</div>
            <div><span className={s.rewardMark}>♥</span>{t.reward ?? '비어 있음'}</div>
          </div>
          <p className={s.hintDark}>{t.gate ? `관문: ${project.achievements.find(a => a.id === t.gate)?.title ?? ''}` : '점수만 채우면 달성'}</p>
          {writing
            ? <div className={s.rewardForm}>
              <label className={s.srOnly} htmlFor="lens-reward">내가 정한 보상</label>
              <input id="lens-reward" value={draft} onChange={event => setDraft(event.target.value)} placeholder="예: 치킨" autoFocus />
              <button type="button" className={s.primary} onClick={saveReward}>저장</button>
            </div>
            : <button type="button" className={s.linkButton} onClick={() => { setDraft(t.reward ?? ''); setWriting(true) }}>내가 정한 보상 적기</button>}
        </section>
        <section className={s.win}>
          <div className={s.winTitle}><span>이번 주 패스</span><span>{pass.points}/{pass.cap}</span></div>
          <div className={s.passCells} aria-hidden>{Array.from({ length: 10 }, (_, i) => <i key={i} data-on={i < pass.points / 50 || undefined} />)}</div>
          <p className={s.hintDark}>주간 성장 하나에 +100. 일주일에 {pass.cap}까지 쌓입니다.</p>
        </section>
      </div>

      <div className={s.ladder}>
        {tiers.map((x, i) => <button key={x.name} type="button" className={s.rung} data-state={i < tier ? 'done' : i === tier ? 'now' : 'lock'} aria-pressed={i === shown}
          aria-label={`${x.name} ${fmt(x.need)}점`} onClick={() => { setPicked(i); setWriting(false) }}>
          {x.gate && <span className={s.gateMark}>관문</span>}
          <img src={emblem(i)} alt="" />
          <b>{x.name}</b><small>{fmt(x.need)}</small>
        </button>)}
      </div>
    </div>

    {floats.map(f => <span key={f.id} className={`${s.float} ${f.tone === 'coin' ? s.floatCoin : s.floatPoints}`} style={{ left: f.x, top: f.y }} aria-hidden>{f.text}</span>)}
    <div className={s.toast} role="status" aria-live="polite" data-tone={toast?.big ? 'tier' : undefined} data-hidden={toast ? undefined : true}>{toast?.text}</div>
  </>
}
