import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { pointsFor, tiersOf, TIER_NAMES, type Tier, problemsOf, setFocus, type Achievement, type Chore, type LensType, type LensWorkspace, type Project } from '../../../supabase/functions/_shared/lens.ts'
import { randomId } from '../../shared/lib/uuid'
import type { Save } from './Dashboard'
import s from './lens.module.css'
import { ICON_KEYS, iconSrc, TYPE_STYLE } from './sprites'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const TYPES = Object.keys(TYPE_STYLE) as LensType[]
const num = (value: string, fallback: number) => (Number.isFinite(Number(value)) && value.trim() !== '' ? Number(value) : fallback)

type Draft =
  | { kind: 'achievement'; value: Achievement; isNew: boolean }
  | { kind: 'chore'; value: Chore; isNew: boolean }
  | { kind: 'project' | 'tiers' }

export function Editor({ project, save }: { project: Project; save: Save }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const change = (make: (p: Project) => Project) => save((w: LensWorkspace) => ({ ...w, projects: w.projects.map(p => (p.id === project.id ? make(p) : p)) }))
  const removeAchievement = (a: Achievement) => {
    if (!window.confirm(`'${a.title}' 카드를 지울까요? 깬 기록은 점수에서 빠집니다.`)) return
    change(p => ({
      ...p,
      tiers: p.tiers?.map(t => t.gate === a.id || t.required?.includes(a.id)
        ? { ...t, outcome: undefined, gate: t.gate === a.id ? undefined : t.gate, required: t.required?.filter(id => id !== a.id) } : t),
      achievements: p.achievements.filter(item => item.id !== a.id).map(item => ({ ...item, after: item.after.filter(id => id !== a.id) })),
      chores: p.chores.map(chore => (chore.feeds === a.id ? { ...chore, feeds: undefined } : chore)),
    }))
  }
  const removeChore = (chore: Chore) => {
    if (!window.confirm(`'${chore.title}' 카드를 지울까요? 누적 숙제 기록은 남습니다.`)) return
    change(p => ({ ...p, chores: p.chores.filter(item => item.id !== chore.id) }))
  }

  return <section aria-labelledby="lens-edit">
    <div className={s.pageHead}>
      <div>
        <h1 id="lens-edit">{project.goal} 고치기</h1>
        <p className={s.hint}>{project.subject} · 주 {project.weeklyHours}시간</p>
      </div>
      <span className={s.tabLinks}>
        <Link className={s.secondary} to={`/lens/p/${project.id}/supplement`}>프로젝트 보완</Link>
        <button type="button" className={s.secondary} onClick={() => setDraft({ kind: 'tiers' })}>티어 고치기</button>
        <button type="button" className={s.secondary} onClick={() => setDraft({ kind: 'project' })}>프로젝트 설정</button>
        <Link className={s.secondary} to={`/lens/p/${project.id}`}>보드로</Link>
      </span>
    </div>
    {project.analysis && <details className={s.original}>
      <summary>의뢰서와 회신서 원문 보기</summary>
      <h2>의뢰서</h2><pre>{project.analysis.prompt}</pre>
      <h2>회신서</h2><pre>{project.analysis.raw}</pre>
    </details>}
    <div className={s.editCols}>
      <div>
        <div className={s.listHead}><h2>업적</h2>
          <button type="button" className={s.primary} onClick={() => setDraft({ kind: 'achievement', isNew: true, value: { id: randomId(), title: '', type: 'REACH', reward: 1, after: [], unlock: '' } })}>업적 더하기</button>
        </div>
        <ul className={s.editList}>
          {project.achievements.map(a => <li key={a.id}>
            <img src={iconSrc(a.icon, a.type)} alt="" />
            <span><strong>{a.title}</strong> <small>{TYPE_STYLE[a.type].label} · +{pointsFor(a).toLocaleString('ko-KR')}점</small></span>
            <button type="button" className={s.secondary} aria-label={`${a.title} 고치기`} onClick={() => setDraft({ kind: 'achievement', isNew: false, value: a })}>고치기</button>
            <button type="button" className={s.secondary} aria-label={`${a.title} 지우기`} onClick={() => removeAchievement(a)}>지우기</button>
          </li>)}
        </ul>
      </div>
      <div>
        <div className={s.listHead}><h2>숙제</h2>
          <button type="button" className={s.primary} onClick={() => setDraft({ kind: 'chore', isNew: true, value: { id: randomId(), title: '', note: '', minutes: 10 } })}>숙제 더하기</button>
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

    {draft?.kind === 'tiers' && <TierSheet project={project} onClose={() => setDraft(null)}
      onSave={tiers => change(p => ({ ...p, tiers })).then(ok => { if (ok) setDraft(null) })} />}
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
    {!project.tiers && <>
    <label>레벨 상한<input value={form.maxLevel} onChange={set('maxLevel')} inputMode="numeric" /></label>
    <label>초점 레벨<input value={form.focus} onChange={set('focus')} inputMode="numeric" /></label>
    </>}
    <label>상태<select value={form.status} onChange={set('status')}>
      <option value="active">진행 중</option><option value="paused">보류</option><option value="closed">끝냄</option>
    </select></label>
  </Sheet>
}

function AchievementSheet({ project, draft, onSave, onClose }: { project: Project; draft: Achievement; onSave: (a: Achievement) => void; onClose: () => void }) {
  const [points, setPoints] = useState(String(pointsFor(draft)))
  const [value, setValue] = useState(draft)
  const set = <K extends keyof Achievement>(key: K, next: Achievement[K]) => setValue(current => ({ ...current, [key]: next }))
  const others = project.achievements.filter(a => a.id !== value.id)
  const order = [...project.achievements.map(a => (a.id === value.id ? value : a)), ...(project.achievements.some(a => a.id === value.id) ? [] : [value])]
  const cycle = problemsOf({ ...project, achievements: order }).find(problem => problem.kind === 'cycle')
  const titleOf = (id: string) => order.find(a => a.id === id)?.title ?? id
  const blocked = !value.title.trim() ? '제목을 적어 주세요.' : !Number.isSafeInteger(+points) || +points <= 0 ? '점수는 양의 정수로 적어 주세요.' : cycle?.kind === 'cycle' ? `선행 순서가 돌고 있습니다: ${cycle.ids.map(titleOf).join(' → ')}` : undefined
  return <Sheet title={value.title ? `업적: ${value.title}` : '새 업적'} onClose={onClose} blocked={blocked} onSubmit={() => onSave({ ...value, points: +points, title: value.title.trim() })}>
    <label>제목<input value={value.title} onChange={event => set('title', event.target.value)} autoFocus /></label>
    <label>유형<select value={value.type} onChange={event => set('type', event.target.value as LensType)}>
      {TYPES.map(type => <option key={type} value={type}>{TYPE_STYLE[type].label} · {TYPE_STYLE[type].name}</option>)}
    </select></label>
    <label>점수<input value={points} onChange={event => setPoints(event.target.value)} inputMode="numeric" /></label>
    <label>준비 칸 수<input value={value.prep ?? ''} onChange={event => set('prep', event.target.value.trim() ? Math.max(1, num(event.target.value, 1)) : undefined)} inputMode="numeric" placeholder="없음" /></label>
    <label>{value.type === 'PLAY' ? '탐구 질문과 의미' : '이제 할 수 있는 것'}<input value={value.unlock} onChange={event => set('unlock', event.target.value)} placeholder="깨면 새로 할 수 있게 되는 것" /></label>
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

function TierSheet({ project, onClose, onSave }: { project: Project; onClose: () => void; onSave: (tiers: Tier[]) => void }) {
  const [rows, setRows] = useState(() => tiersOf(project).map(({ need, gate, reward, required, outcome }) => ({ need: String(need), gate, reward, required, outcome })))
  const update = (index: number, patch: Partial<typeof rows[number]>) =>
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row))
  const invalid = rows.some(({ need }, i) => !Number.isSafeInteger(+need) || +need <= (i ? +rows[i - 1].need : 0))
  return <Sheet title="티어 고치기" onClose={onClose} blocked={invalid ? '문턱은 아래 티어보다 커야 합니다. 양의 정수로 적어 주세요.' : undefined}
    onSubmit={() => onSave(rows.map(row => ({ ...row, need: +row.need })))}>
    {TIER_NAMES.map((name, i) => <fieldset key={name} className={s.tierEdit}>
      <legend>{name}</legend>
      <label>{name} 문턱<input inputMode="numeric" value={rows[i].need} onChange={e => update(i, { need: e.target.value })} /></label>
      <label>{name} 관문<select value={rows[i].gate ?? ''} onChange={e => update(i, { gate: e.target.value || undefined })}>
        <option value="">없음</option>
        {project.achievements.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
      </select></label>
      <label className={s.fullRow}>{name} 도달 상태<input value={rows[i].outcome ?? ''} onChange={e => update(i, { outcome: e.target.value })} /></label>
      <details className={s.fullRow}>
        <summary>{name} 필수 미션 선택 ({rows[i].required?.length ?? 0})</summary>
        {project.achievements.map(a => <label className={s.check} key={a.id}>
          <input type="checkbox" checked={rows[i].required?.includes(a.id) ?? false}
            onChange={e => update(i, { required: e.target.checked ? [...(rows[i].required ?? []), a.id] : rows[i].required?.filter(id => id !== a.id) })} />
          {a.title}
        </label>)}
      </details>
      <label>{name} 개인 보상 (선택)<input value={rows[i].reward ?? ''} onChange={e => update(i, { reward: e.target.value || undefined })} /></label>
    </fieldset>)}
  </Sheet>
}
