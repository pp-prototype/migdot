import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { forecastTier, requirementsOf, tiersOf, type Project } from '../../../supabase/functions/_shared/lens.ts'
import { buildPrompt, projectFromAnswer, readAnswer } from '../../../supabase/functions/_shared/lens-answer.ts'
import type { Photos, Save } from './Dashboard'
import { randomId } from '../../shared/lib/uuid'
import s from './lens.module.css'

type NewInput = { subject: string; goal: string; weeklyHours: number; resetWeekday: number; startLevel: number; maxLevel: number; focus: number }

function newProject(input: NewInput, now: Date): Project {
  const at = now.toISOString()
  return {
    id: randomId(), ...input, createdAt: at, focusSetAt: at, status: 'active',
    achievements: [], chores: [], presses: [], clears: [], captures: [], focusHistory: [],
  }
}

export function Intake({ save, photos, today }: { save: Save; photos: Photos; today: string }) {
  const navigate = useNavigate()
  const [goal, setGoal] = useState('')
  const [subject, setSubject] = useState('')
  const [state, setState] = useState('')
  const [file, setFile] = useState<File>()
  const [prompt, setPrompt] = useState('')
  const [raw, setRaw] = useState('')
  const [copied, setCopied] = useState(false)
  const [preview, setPreview] = useState<Project>()
  const [hours, setHours] = useState(3)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const reply = useRef<HTMLTextAreaElement>(null)
  const original = useRef<HTMLDetailsElement>(null)
  const answer = useMemo(() => readAnswer(raw), [raw])
  const profile = { subject: subject.trim(), goal: goal.trim() }
  const ready = !!(profile.subject && profile.goal)
  const unresolved = answer.missing.some(item => item.startsWith('티어 '))
  const tiers = preview ? tiersOf(preview) : []
  const forecast = preview ? forecastTier(preview, hours) : -1

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setError('')
      reply.current?.focus()
    } catch {
      if (original.current) original.current.open = true
      setError('원문을 직접 복사해 주세요.')
    }
  }

  async function start() {
    if (busy || !ready) return
    setBusy(true)
    setError('')
    let photo: string | undefined
    try {
      if (file) photo = await photos.upload(file)
      const now = new Date()
      const project = preview
        ? projectFromAnswer(answer, { ...profile, weeklyHours: hours, now, prompt, raw, photo })
        : { ...newProject({ ...profile, weeklyHours: hours, resetWeekday: 0, startLevel: 1, maxLevel: 10, focus: 3 }, now), photo }
      const saved = await save(w => ({ ...w, activeProject: project.id, projects: [...w.projects, project] }))
      if (saved) {
        navigate('/lens/p/' + project.id, { replace: true })
        return
      }
      if (photo) photos.remove([photo])
    } catch {
      if (photo) photos.remove([photo])
      setError('시즌을 만들지 못했습니다. 사진과 연결 상태를 확인해 주세요.')
    }
    setBusy(false)
  }

  if (busy) return <p role="status" className={s.intake}>[SYSTEM] 시즌을 세팅하는 중</p>
  return <section className={s.form + ' ' + s.intake}>
    <small>렌즈 시즌 / {preview ? '03 미리보기' : prompt ? '02 분석' : '01 프로필'}</small>
    {error && <p role="alert" className={s.notice}>{error}</p>}
    {preview ? <div className={s.preview}>
      <h1>시즌 미리보기</h1>
      <strong>{goal} · 미션 {preview.achievements.length}개 · 첫 목표 {tiers[0].name}</strong>
      <div className={s.hourChoices}>{[3, 6, 10].map(n =>
        <button key={n} className={hours === n ? s.primary : s.secondary} aria-pressed={hours === n} onClick={() => setHours(n)}>주 {n}시간</button>)}</div>
      <b>이번 시즌 예상: {tiers[forecast]?.name ?? '입문'}</b>
      <small>12주 동안 가능한 미션 중 짧은 것부터 깬다고 가정합니다.</small>
      <ol>{tiers.map((t, i) => <li key={t.name} aria-current={i === forecast}>
        <img width="36" height="36" alt="" src={new URL(`./art/tier-${i}.svg`, import.meta.url).href} />
        <b>{t.name}</b> {t.need.toLocaleString('ko-KR')}점
        {t.outcome && <small>{t.outcome}</small>}
        {requirementsOf(preview, t).filter(a => a.id !== t.gate).map(a => <small key={a.id}>필수: {a.title}</small>)}
        {t.gate && <small>관문: {preview.achievements.find(a => a.id === t.gate)?.title}</small>}
      </li>)}</ol>
      <div className={s.formActions}>
        <button className={s.secondary} onClick={() => setPreview(undefined)}>회신서 수정</button>
        <button className={s.primary} onClick={start}>실행</button>
      </div>
    </div> : prompt ? <div className={s.letter}>
      <h1>분석 의뢰서</h1>
      <strong>{subject} · {goal}</strong>
      <p>사용하는 AI에서 웹 검색을 켜고 의뢰서를 보내세요. 답변 전체를 아래에 붙여 넣으세요.</p>
      <details ref={original}><summary>원문 보기</summary><pre>{prompt}</pre></details>
      <button className={s.primary} onClick={copy}>의뢰서 복사</button>
      {copied && <b className={s.copied}>복사 완료</b>}
      <label>회신서<textarea aria-label="회신서" ref={reply} rows={8} value={raw} onChange={e => setRaw(e.target.value)} /></label>
      {raw && (answer.achievements.length ? <>
        <b>업적 {answer.achievements.length} · 숙제 {answer.chores.length} · 티어 10 · 근거 {answer.sources.length}</b>
        {answer.tierNote !== 'given' && <span>티어는 앱이 계산했습니다.</span>}
        {!!(answer.unread.length + answer.missing.length) && <details><summary>읽지 못한 줄과 연결 확인</summary>
          <pre>{[...answer.unread, ...answer.missing].join('\n')}</pre></details>}
      </> : <p role="alert">업적을 하나도 읽지 못했습니다. 답변 전체를 붙여 넣어 주세요.</p>)}
      {unresolved && <p role="alert">관문과 필수 미션의 이름을 업적 제목과 같게 고쳐 주세요.</p>}
      <div className={s.formActions}>
        <button className={s.secondary} onClick={() => { setPrompt(''); setCopied(false); setError('') }}>프로필 수정</button>
        <button className={s.primary} disabled={!answer.achievements.length || unresolved} onClick={() => {
          setError('')
          setPreview(projectFromAnswer(answer, { ...profile, weeklyHours: hours, now: new Date(), prompt, raw }))
        }}>제출</button>
      </div>
    </div> : <>
      <h1>새 프로젝트</h1>
      <label>목표<input value={goal} onChange={e => setGoal(e.target.value)} placeholder="토지 완독" /></label>
      <label>대상<input value={subject} onChange={e => setSubject(e.target.value)} placeholder="박경리 토지" /></label>
      <label>지금 상태 (선택)<textarea value={state} onChange={e => setState(e.target.value)} placeholder="비우면 처음부터 시작합니다." /></label>
      <label>시즌 사진 (선택)<input type="file" accept="image/*" onChange={e => setFile(e.target.files?.[0])} />{file?.name}</label>
      <button className={s.primary} disabled={!ready} onClick={() => {
        const [year, month] = today.split('-')
        setPrompt(buildPrompt({ ...profile, state: state.trim(), asOf: year + '년 ' + Number(month) + '월' }))
      }}>의뢰서 발급</button>
      <div className={s.formActions}><Link className={s.secondary} to="/lens/library">취소</Link>
        <button className={s.secondary} disabled={!ready} onClick={start}>빈 보드로 시작</button></div>
    </>}
  </section>
}
