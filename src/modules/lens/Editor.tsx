import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { problemsOf, setFocus, type Achievement, type Chore, type LensType, type LensWorkspace, type Project } from '../../../supabase/functions/_shared/lens.ts'
import { randomId } from '../../shared/lib/uuid'
import type { Save } from './Board'
import s from './lens.module.css'
import { ICON_KEYS, iconSrc, TYPE_STYLE } from './sprites'

type NewInput = { subject: string; goal: string; weeklyHours: number; resetWeekday: number; startLevel: number; maxLevel: number; focus: number }

export function newProject(input: NewInput, now: Date): Project {
  const at = now.toISOString()
  return {
    id: randomId(), ...input, createdAt: at, focusSetAt: at, status: 'active',
    achievements: [], chores: [], presses: [], clears: [], captures: [], focusHistory: [],
  }
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const TYPES = Object.keys(TYPE_STYLE) as LensType[]
/** 으로 or 로 after a number read in Korean (2 이, 4 사, 5 오, 8 팔, 9 구 take 로). */
const ro = (n: number) => ([2, 4, 5, 8, 9].includes(n % 10) ? `${n}로` : `${n}으로`)
const num = (value: string, fallback: number) => (Number.isFinite(Number(value)) && value.trim() !== '' ? Number(value) : fallback)

export function NewProject({ save }: { save: Save }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ subject: '', goal: '', weeklyHours: '', resetWeekday: '0', startLevel: '1', maxLevel: '10', focus: '3' })
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm(current => ({ ...current, [key]: event.target.value }))
  const ready = form.subject.trim() && form.goal.trim() && num(form.weeklyHours, 0) > 0
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    const startLevel = Math.max(1, num(form.startLevel, 1)), maxLevel = Math.max(startLevel, num(form.maxLevel, 10))
    const project = newProject({
      subject: form.subject.trim(), goal: form.goal.trim(), weeklyHours: num(form.weeklyHours, 1), resetWeekday: num(form.resetWeekday, 0),
      startLevel, maxLevel, focus: Math.min(maxLevel, Math.max(startLevel, num(form.focus, startLevel))),
    }, new Date())
    if (await save(w => ({ ...w, activeProject: project.id, projects: [...w.projects, project] }))) navigate(`/lens/p/${project.id}/edit`)
  }
  return <form className={s.form} onSubmit={submit} aria-labelledby="lens-new">
    <h1 id="lens-new">새 프로젝트</h1>
    <label>대상<input value={form.subject} onChange={set('subject')} placeholder="메이플스토리, 일렉기타, 토지" /></label>
    <label>목표<input value={form.goal} onChange={set('goal')} placeholder="검은마법사 솔로 격파" /></label>
    <label>한 주에 쓸 시간<input value={form.weeklyHours} onChange={set('weeklyHours')} inputMode="decimal" placeholder="시간" /></label>
    <details>
      <summary>더 정하기</summary>
      <label>리셋 요일<select value={form.resetWeekday} onChange={set('resetWeekday')}>
        {WEEKDAYS.map((day, i) => <option key={day} value={i}>{day}요일</option>)}
      </select></label>
      <label>시작 레벨<input value={form.startLevel} onChange={set('startLevel')} inputMode="numeric" /></label>
      <label>레벨 상한<input value={form.maxLevel} onChange={set('maxLevel')} inputMode="numeric" /></label>
      <label>초점 레벨<input value={form.focus} onChange={set('focus')} inputMode="numeric" /></label>
    </details>
    <div className={s.formActions}>
      <Link className={s.secondary} to="/lens/library">취소</Link>
      <button type="submit" className={s.primary} disabled={!ready}>만들기</button>
    </div>
    {!ready && <p className={s.hint}>대상, 목표, 한 주에 쓸 시간을 적으면 만들 수 있습니다.</p>}
  </form>
}

type Draft =
  | { kind: 'achievement'; value: Achievement; isNew: boolean }
  | { kind: 'chore'; value: Chore; isNew: boolean }
  | { kind: 'project' }

export function Editor({ project, save }: { project: Project; save: Save }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const change = (make: (p: Project) => Project) => save((w: LensWorkspace) => ({ ...w, projects: w.projects.map(p => (p.id === project.id ? make(p) : p)) }))
  // An empty board has nothing to add up yet.
  const reward = project.achievements.length ? problemsOf(project).find(problem => problem.kind === 'reward') : undefined
  const fitted = reward ? project.startLevel + reward.total : 0

  const removeAchievement = (a: Achievement) => {
    if (!window.confirm(`'${a.title}' 카드를 지울까요? 깬 기록은 레벨에서 빠집니다.`)) return
    change(p => ({
      ...p,
      achievements: p.achievements.filter(item => item.id !== a.id).map(item => ({ ...item, after: item.after.filter(id => id !== a.id) })),
      chores: p.chores.map(chore => (chore.feeds === a.id ? { ...chore, feeds: undefined } : chore)),
    }))
  }
  const removeChore = (chore: Chore) => {
    if (!window.confirm(`'${chore.title}' 카드를 지울까요? 쌓인 짬은 그대로 남습니다.`)) return
    change(p => ({ ...p, chores: p.chores.filter(item => item.id !== chore.id) }))
  }

  return <section aria-labelledby="lens-edit">
    <div className={s.pageHead}>
      <div>
        <h1 id="lens-edit">{project.goal} 고치기</h1>
        <p className={s.hint}>{project.subject}, Lv.{project.startLevel} → 상한 Lv.{project.maxLevel}, 초점 Lv.{project.focus}</p>
      </div>
      <span className={s.tabLinks}>
        <button type="button" className={s.secondary} onClick={() => setDraft({ kind: 'project' })}>프로젝트 설정</button>
        <Link className={s.secondary} to={`/lens/p/${project.id}`}>보드로</Link>
      </span>
    </div>
    {reward && <p className={s.notice}>
      [SYSTEM] 보상 합이 상한과 다릅니다. 상한을 {ro(fitted)} 맞출까요?{' '}
      <button type="button" className={s.primary} onClick={() => change(p => ({ ...p, maxLevel: fitted, focus: Math.min(p.focus, fitted) }))}>맞추기</button>
    </p>}

    <div className={s.editCols}>
      <div>
        <div className={s.listHead}><h2>업적</h2>
          <button type="button" className={s.primary} onClick={() => setDraft({ kind: 'achievement', isNew: true, value: { id: randomId(), title: '', type: 'REACH', reward: 1, after: [], unlock: '' } })}>업적 더하기</button>
        </div>
        <ul className={s.editList}>
          {project.achievements.map(a => <li key={a.id}>
            <img src={iconSrc(a.icon, a.type)} alt="" />
            <span><strong>{a.title}</strong> <small>{TYPE_STYLE[a.type].label} · +{a.reward} LV</small></span>
            <button type="button" className={s.secondary} aria-label={`${a.title} 고치기`} onClick={() => setDraft({ kind: 'achievement', isNew: false, value: a })}>고치기</button>
            <button type="button" className={s.secondary} aria-label={`${a.title} 지우기`} onClick={() => removeAchievement(a)}>지우기</button>
          </li>)}
        </ul>
      </div>
      <div>
        <div className={s.listHead}><h2>숙제</h2>
          <button type="button" className={s.primary} onClick={() => setDraft({ kind: 'chore', isNew: true, value: { id: randomId(), title: '', note: '', minutes: 30 } })}>숙제 더하기</button>
        </div>
        <ul className={s.editList}>
          {project.chores.map(chore => <li key={chore.id}>
            <img src={iconSrc(chore.icon)} alt="" />
            <span><strong>{chore.title}</strong> <small>{chore.minutes}분</small></span>
            <button type="button" className={s.secondary} aria-label={`${chore.title} 고치기`} onClick={() => setDraft({ kind: 'chore', isNew: false, value: chore })}>고치기</button>
            <button type="button" className={s.secondary} aria-label={`${chore.title} 지우기`} onClick={() => removeChore(chore)}>지우기</button>
          </li>)}
        </ul>
      </div>
    </div>

    {draft?.kind === 'achievement' && <AchievementSheet project={project} draft={draft.value} onClose={() => setDraft(null)}
      onSave={value => change(p => ({ ...p, achievements: draft.isNew ? [...p.achievements, value] : p.achievements.map(a => (a.id === value.id ? value : a)) })).then(ok => { if (ok) setDraft(null) })} />}
    {draft?.kind === 'project' && <ProjectSheet project={project} onClose={() => setDraft(null)}
      onSave={settings => change(p => {
        const next = { ...p, ...settings, focus: p.focus }
        return settings.focus === p.focus ? next : setFocus(next, settings.focus, new Date())
      }).then(ok => { if (ok) setDraft(null) })} />}
    {draft?.kind === 'chore' && <ChoreSheet project={project} draft={draft.value} onClose={() => setDraft(null)}
      onSave={value => change(p => ({ ...p, chores: draft.isNew ? [...p.chores, value] : p.chores.map(c => (c.id === value.id ? value : c)) })).then(ok => { if (ok) setDraft(null) })} />}
  </section>
}

function Sheet({ title, children, onClose, onSubmit, blocked }: { title: string; children: ReactNode; onClose: () => void; onSubmit: () => void; blocked?: string }) {
  return <div className={s.sheetBack}>
    <form className={s.sheet} role="dialog" aria-modal="true" aria-label={title} onSubmit={event => { event.preventDefault(); if (!blocked) onSubmit() }}>
      <h2>{title}</h2>
      {children}
      {blocked && <p className={s.blocked} role="alert">{blocked}</p>}
      <div className={s.formActions}>
        <button type="button" className={s.secondary} onClick={onClose}>취소</button>
        <button type="submit" className={s.primary} disabled={!!blocked}>저장</button>
      </div>
    </form>
  </div>
}

type Settings = Pick<Project, 'subject' | 'goal' | 'weeklyHours' | 'resetWeekday' | 'maxLevel' | 'focus' | 'status'>

/** The project's own facts. Choosing a new focus starts a new board window (setFocus). */
function ProjectSheet({ project, onSave, onClose }: { project: Project; onSave: (settings: Settings) => void; onClose: () => void }) {
  const [form, setForm] = useState({
    subject: project.subject, goal: project.goal, weeklyHours: String(project.weeklyHours), resetWeekday: String(project.resetWeekday),
    maxLevel: String(project.maxLevel), focus: String(project.focus), status: project.status,
  })
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm(current => ({ ...current, [key]: event.target.value }))
  const maxLevel = Math.max(project.startLevel, num(form.maxLevel, project.maxLevel))
  const focus = num(form.focus, project.focus)
  const blocked = !form.subject.trim() || !form.goal.trim() ? '대상과 목표를 적어 주세요.'
    : focus < project.startLevel || focus > maxLevel ? `초점은 Lv.${project.startLevel}부터 Lv.${maxLevel}까지 고를 수 있습니다.` : undefined
  return <Sheet title="프로젝트 설정" onClose={onClose} blocked={blocked} onSubmit={() => onSave({
    subject: form.subject.trim(), goal: form.goal.trim(), weeklyHours: Math.max(0, num(form.weeklyHours, project.weeklyHours)),
    resetWeekday: num(form.resetWeekday, project.resetWeekday), maxLevel, focus, status: form.status as Project['status'],
  })}>
    <label>대상<input value={form.subject} onChange={set('subject')} /></label>
    <label>목표<input value={form.goal} onChange={set('goal')} /></label>
    <label>한 주에 쓸 시간<input value={form.weeklyHours} onChange={set('weeklyHours')} inputMode="decimal" /></label>
    <label>리셋 요일<select value={form.resetWeekday} onChange={set('resetWeekday')}>
      {WEEKDAYS.map((day, i) => <option key={day} value={i}>{day}요일</option>)}
    </select></label>
    <label>레벨 상한<input value={form.maxLevel} onChange={set('maxLevel')} inputMode="numeric" /></label>
    <label>초점 레벨<input value={form.focus} onChange={set('focus')} inputMode="numeric" /></label>
    <label>상태<select value={form.status} onChange={set('status')}>
      <option value="active">진행 중</option><option value="paused">보류</option><option value="closed">끝냄</option>
    </select></label>
  </Sheet>
}

function AchievementSheet({ project, draft, onSave, onClose }: { project: Project; draft: Achievement; onSave: (a: Achievement) => void; onClose: () => void }) {
  const [value, setValue] = useState(draft)
  const set = <K extends keyof Achievement>(key: K, next: Achievement[K]) => setValue(current => ({ ...current, [key]: next }))
  const others = project.achievements.filter(a => a.id !== value.id)
  const order = [...project.achievements.map(a => (a.id === value.id ? value : a)), ...(project.achievements.some(a => a.id === value.id) ? [] : [value])]
  const cycle = problemsOf({ ...project, achievements: order }).find(problem => problem.kind === 'cycle')
  const titleOf = (id: string) => order.find(a => a.id === id)?.title ?? id
  const blocked = !value.title.trim() ? '제목을 적어 주세요.' : cycle?.kind === 'cycle' ? `선행 순서가 돌고 있습니다: ${cycle.ids.map(titleOf).join(' → ')}` : undefined
  return <Sheet title={value.title ? `업적: ${value.title}` : '새 업적'} onClose={onClose} blocked={blocked} onSubmit={() => onSave({ ...value, title: value.title.trim() })}>
    <label>제목<input value={value.title} onChange={event => set('title', event.target.value)} autoFocus /></label>
    <label>유형<select value={value.type} onChange={event => set('type', event.target.value as LensType)}>
      {TYPES.map(type => <option key={type} value={type}>{TYPE_STYLE[type].label} · {TYPE_STYLE[type].name}</option>)}
    </select></label>
    <label>보상 레벨<input value={value.reward} onChange={event => set('reward', Math.max(0, num(event.target.value, 0)))} inputMode="numeric" /></label>
    <label>준비 칸 수<input value={value.prep ?? ''} onChange={event => set('prep', event.target.value.trim() ? Math.max(1, num(event.target.value, 1)) : undefined)} inputMode="numeric" placeholder="없음" /></label>
    <label>이제 할 수 있는 것<input value={value.unlock} onChange={event => set('unlock', event.target.value)} placeholder="깨면 새로 할 수 있게 되는 것" /></label>
    <label>아이콘<select value={value.icon ?? ''} onChange={event => set('icon', event.target.value || undefined)}>
      <option value="">기본 그림</option>
      {ICON_KEYS.map(key => <option key={key} value={key}>{key}</option>)}
    </select></label>
    {others.length > 0 && <fieldset><legend>먼저 깨야 하는 업적</legend>
      {others.map(a => <label key={a.id} className={s.check}>
        <input type="checkbox" checked={value.after.includes(a.id)}
          onChange={event => set('after', event.target.checked ? [...value.after, a.id] : value.after.filter(id => id !== a.id))} />{a.title}
      </label>)}
    </fieldset>}
  </Sheet>
}

function ChoreSheet({ project, draft, onSave, onClose }: { project: Project; draft: Chore; onSave: (c: Chore) => void; onClose: () => void }) {
  const [value, setValue] = useState(draft)
  const set = <K extends keyof Chore>(key: K, next: Chore[K]) => setValue(current => ({ ...current, [key]: next }))
  return <Sheet title={value.title ? `숙제: ${value.title}` : '새 숙제'} onClose={onClose} blocked={value.title.trim() ? undefined : '제목을 적어 주세요.'}
    onSubmit={() => onSave({ ...value, title: value.title.trim() })}>
    <label>제목<input value={value.title} onChange={event => set('title', event.target.value)} autoFocus /></label>
    <label>메모<input value={value.note} onChange={event => set('note', event.target.value)} placeholder="주 1회, 15분" /></label>
    <label>예상 분<input value={value.minutes} onChange={event => set('minutes', Math.max(0, num(event.target.value, 0)))} inputMode="numeric" /></label>
    <label>채우는 업적<select value={value.feeds ?? ''} onChange={event => set('feeds', event.target.value || undefined)}>
      <option value="">없음</option>
      {project.achievements.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
    </select></label>
    <label>아이콘<select value={value.icon ?? ''} onChange={event => set('icon', event.target.value || undefined)}>
      <option value="">기본</option>
      {ICON_KEYS.map(key => <option key={key} value={key}>{key}</option>)}
    </select></label>
    <label className={s.check}><input type="checkbox" checked={!!value.wide} onChange={event => set('wide', event.target.checked || undefined)} />넓은 카드(여러 개를 묶은 숙제)</label>
  </Sheet>
}
