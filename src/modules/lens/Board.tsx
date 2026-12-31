import '@fontsource/press-start-2p/400.css'
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  boardOf, clear, JJ_PER_LEVEL, jjOf, levelOf, press, systemLine, unclear, unpress,
  type Day, type LensEvent, type LensWorkspace, type Project,
} from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc, TYPE_STYLE } from './sprites'
import { AchievementTile, ChoreTile } from './Tiles'

/** Applies `make` to the latest saved board, after any save still running. The saved board, or null when it was not saved. */
export type Save = (make: (w: LensWorkspace) => LensWorkspace) => Promise<LensWorkspace | null>
/** Where photos of cleared moments go: a private folder when signed in, the page's memory in the preview. */
export type Photos = { url: (path: string) => string | undefined; upload: (file: File) => Promise<string>; remove: (paths: string[]) => void }

const DAY = 86_400_000

function Cells({ total, on, className = '' }: { total: number; on: number; className?: string }) {
  return <span className={`${s.cells} ${className}`} aria-hidden>
    {Array.from({ length: total }, (_, i) => <i key={i} data-on={i < on || undefined} />)}
  </span>
}

type Float = { id: number; x: number; y: number; text: string; gold: boolean }

export function Board({ workspace, project, today, save, photos }: { workspace: LensWorkspace; project: Project; today: Day; save: Save; photos: Photos }) {
  const navigate = useNavigate()
  const [toast, setToast] = useState<{ text: string; gold: boolean } | null>(null)
  const [floats, setFloats] = useState<Float[]>([])
  const [shaking, setShaking] = useState<string | null>(null)
  const [bump, setBump] = useState<{ level: number; jj: number }>({ level: 0, jj: 0 })
  const timers = useRef<number[]>([])
  const floatId = useRef(0)
  useEffect(() => () => timers.current.forEach(window.clearTimeout), [])
  const later = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)) }

  const say = (event: LensEvent, gold: boolean) => {
    setToast({ text: systemLine(event), gold })
    later(3400, () => setToast(current => (current?.text === systemLine(event) ? null : current)))
  }
  const rise = (event: { clientX: number; clientY: number }, text: string, gold = false) => {
    const id = ++floatId.current
    setFloats(list => [...list, { id, x: event.clientX - 20, y: event.clientY - 14, text, gold }])
    later(950, () => setFloats(list => list.filter(item => item.id !== id)))
  }
  /** Changes this project and makes it the one that opens first next time. */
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

  const level = levelOf(project), jj = jjOf(project)
  const board = boardOf(project, today)
  const cleared = project.achievements.filter(a => project.clears.some(c => c.achievement === a.id))
  const captured = cleared.filter(a => project.captures.some(c => c.achievement === a.id))
  const choresDone = board.chores.filter(c => c.done).length
  const days = Math.max(1, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(project.createdAt)) / DAY) + 1)
  const hero = [...project.achievements].sort((a, b) => b.reward - a.reward)[0]
  const types = [...new Set(project.achievements.map(a => a.type))]

  const pressChore = async (event: MouseEvent, id: string, done: boolean) => {
    if (done) {
      if (window.confirm('이번 주기에 누른 것을 되돌릴까요?')) await change(p => unpress(p, id, today))
      return
    }
    const at = new Date(), x = event.clientX, y = event.clientY
    const result = await change(p => press(p, id, at))
    if (!result) return
    rise({ clientX: x, clientY: y }, '+1 짬')
    const after = jjOf(result.after)
    if (after.level > jjOf(result.before).level) {
      setBump(b => ({ ...b, jj: b.jj + 1 }))
      say({ kind: 'jj', level: after.level, hours: Math.round(after.minutes / 60) }, false)
    }
  }

  const attach = async (id: string, file: File) => {
    let path: string
    try { path = await photos.upload(file) } catch (error) {
      setToast({ text: error instanceof Error ? error.message : '사진을 올리지 못했습니다.', gold: false })
      return
    }
    const done = await change(p => ({ ...p, captures: [...p.captures.filter(c => c.achievement !== id), { achievement: id, path, at: new Date().toISOString() }] }))
    photos.remove(done ? done.before.captures.filter(c => c.achievement === id).map(c => c.path) : [path])
  }
  const takeBack = async (id: string) => {
    const a = project.achievements.find(item => item.id === id)!
    if (window.confirm(`'${a.title}'을 깨기 전으로 되돌릴까요? 붙인 사진은 남습니다.`)) await change(p => unclear(p, id))
  }

  const tapAchievement = async (event: MouseEvent, id: string, status: 'open' | 'locked' | 'cleared') => {
    const a = project.achievements.find(item => item.id === id)!
    if (status === 'locked') {
      setShaking(id)
      later(320, () => setShaking(null))
      const needs = a.after.flatMap(before => {
        const found = project.achievements.find(item => item.id === before)
        return found && !project.clears.some(c => c.achievement === before) ? [found.title] : []
      })
      say({ kind: 'locked', needs }, false)
      return
    }
    if (status === 'cleared') return
    const at = new Date(), x = event.clientX, y = event.clientY
    const done = await change(p => clear(p, id, at))
    if (!done) return
    rise({ clientX: x, clientY: y }, `+${a.reward} LV`, true)
    setBump(b => ({ ...b, level: b.level + 1 }))
    say({ kind: 'level', from: levelOf(done.before), to: levelOf(done.after), unlock: a.unlock }, true)
    if (done.after.focusHistory.length > done.before.focusHistory.length) later(3600, () => say({ kind: 'focus', level: done.after.focus }, true))
  }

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

    <section className={s.dash} aria-label="내 진행">
      <div className={s.avatar}><img src={iconSrc(hero?.icon, hero?.type)} alt="" /></div>
      <div className={s.who}>
        <h1>{project.goal}</h1>
        <p>{project.subject}, 시작한 지 {days}일</p>
      </div>
      <div className={`${s.badge} ${s.badgeJJ}`} aria-label={`짬 Lv.${jj.level}`}>
        <div className={s.ring} key={`jj${bump.jj}`} data-bump={bump.jj || undefined}><span>{jj.level}</span></div>
        <small><b>짬</b>누적 약 {Math.round(jj.minutes / 60)}시간</small>
      </div>
      <div className={`${s.badge} ${s.badgeLevel}`} aria-label={`레벨 ${level}`}>
        <div className={s.ring} key={`lv${bump.level}`} data-bump={bump.level || undefined}><span>{level}</span></div>
        <small><b>레벨</b>업적으로만 오름</small>
      </div>
      <div className={s.bars}>
        <span className={s.barName}><b>레벨</b> 실력</span>
        <Cells total={project.focus} on={Math.min(level, project.focus)} className={s.gold} />
        <span className={s.barText}>Lv.{level} · 초점 Lv.{project.focus}</span>
        <span className={s.barName}><b>짬</b> 몰입</span>
        <Cells total={JJ_PER_LEVEL} on={jj.inLevel} />
        <span className={s.barText}>짬 {jj.inLevel}/{JJ_PER_LEVEL}칸</span>
      </div>
      <div className={s.stats}>
        <div className={s.stat}><span>초점 Lv.{project.focus}까지</span><strong>{Math.max(0, project.focus - level)} <small>레벨 남음</small></strong>
          <Cells total={project.focus} on={Math.min(level, project.focus)} className={`${s.gold} ${s.small}`} /></div>
        <div className={s.stat}><span>궁극 Lv.{project.maxLevel}</span><strong>{Math.round(level / project.maxLevel * 100)}<small>%</small></strong>
          <Cells total={project.maxLevel} on={level} className={`${s.gold} ${s.tiny}`} /></div>
        <div className={s.stat}><span>이번 주 숙제</span><strong>{choresDone} <small>/ {board.chores.length}</small></strong>
          <Cells total={board.chores.length} on={choresDone} className={`${s.green} ${s.small}`} /></div>
        <div className={s.stat}><span>포착한 순간</span><strong>{captured.length} <small>/ 깬 업적 {cleared.length}</small></strong>
          <Cells total={Math.max(cleared.length, 1)} on={captured.length} className={`${s.gold} ${s.small}`} /></div>
      </div>
    </section>

    <div className={s.boardHead}>
      <h2>이번 주 보드</h2>
      <div className={s.legend}>
        {types.map(type => <span key={type}>
          <span className={`${s.tag} ${s.tagSmall} ${TYPE_STYLE[type].dark ? s.tagDark : ''}`} style={{ '--c': TYPE_STYLE[type].color } as CSSProperties}>{TYPE_STYLE[type].label}</span> {TYPE_STYLE[type].name}
        </span>)}
      </div>
    </div>

    {board.achievements.length + board.chores.length === 0
      ? <p className={s.empty}>아직 카드가 없습니다. <Link to={`/lens/p/${project.id}/edit`}>고치기</Link>에서 숙제와 업적 카드를 더해 주세요.</p>
      : <div className={s.board}>
        {board.achievements.map(item => <AchievementTile key={item.achievement.id} item={item} project={project} shaking={shaking === item.achievement.id}
          onClick={event => tapAchievement(event, item.achievement.id, item.status)}
          moment={{ photo: item.capture && photos.url(item.capture.path), onPick: file => attach(item.achievement.id, file), onUndo: () => takeBack(item.achievement.id) }} />)}
        {board.chores.map(item => <ChoreTile key={item.chore.id} item={item} onClick={event => pressChore(event, item.chore.id, item.done)} />)}
      </div>}

    {floats.map(f => <span key={f.id} className={`${s.float} ${f.gold ? s.floatGold : ''}`} style={{ left: f.x, top: f.y }} aria-hidden>{f.text}</span>)}
    <div className={s.toast} role="status" aria-live="polite" data-tone={toast?.gold ? 'gold' : undefined} data-hidden={toast ? undefined : true}>{toast?.text}</div>
  </>
}
