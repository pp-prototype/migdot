import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { statusOf, type Project } from '../../../supabase/functions/_shared/lens.ts'
import { randomId } from '../../shared/lib/uuid'
import type { Save } from './Dashboard'
import { parseSupplement, supplementPlan, supplementPrompt } from './supplement-plan'
import s from './lens.module.css'

export function Supplement({ project, save }: { project: Project; save: Save }) {
  const navigate = useNavigate()
  const [base, setBase] = useState(project)
  const [request, setRequest] = useState('')
  const [target, setTarget] = useState('')
  const [prompt, setPrompt] = useState('')
  const [raw, setRaw] = useState('')
  const [excluded, setExcluded] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [copyState, setCopyState] = useState('')
  const reply = useRef<HTMLTextAreaElement>(null)
  const original = useRef<HTMLDetailsElement>(null)
  const back = '/lens/p/' + project.id
  const { items, errors, skipped } = parseSupplement(raw)
  const selected = items.filter((_, i) => !excluded.includes(i))
  const plan = supplementPlan(base, selected)
  const issues = [...errors, ...plan.errors]
  const title = (ref: string) => (ref.startsWith('M') ? base.achievements[Number(ref.slice(1)) - 1] : items.find(x => x.key === ref))?.title ?? ref
  const changed = base !== project
  const ready = !changed && !busy && selected.length > 0 && !issues.length

  function reset() {
    setBase(project)
    setPrompt('')
    setRaw('')
    setExcluded([])
    setCopyState('')
    if (changed) setTarget('')
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyState('복사 완료')
      reply.current?.focus()
    } catch {
      if (original.current) original.current.open = true
      setCopyState('원문을 직접 복사해 주세요.')
    }
  }
  async function apply() {
    if (!ready) return
    setBusy(true)
    const next = supplementPlan(base, selected, randomId).project
    let applied = false
    const saved = await save(w => {
      if (!w.projects.includes(base)) return w
      applied = true
      return { ...w, projects: w.projects.map(p => p === base ? next : p), activeProject: base.id }
    })
    setBusy(false)
    if (saved && applied) navigate(back + '/edit', { replace: true })
  }

  return <section className={s.form + ' ' + s.intake}>
    <small>{base.subject} · {base.goal}</small>
    <h1>프로젝트 보완</h1>
    {changed && <p role="alert" className={s.notice}>프로젝트가 바뀌었습니다. 최신 목록으로 의뢰서를 다시 만들어 주세요.</p>}
    {changed && <button className={s.secondary} onClick={reset}>최신 목록으로 다시 시작</button>}
    {!prompt ? <>
      <label>집중 구간<select value={target} onChange={e => setTarget(e.target.value)}>
        <option value="">전체 경로에서 빠진 단계 찾기</option>
        {base.achievements.map(a => statusOf(base, a.id) !== 'cleared' && <option key={a.id} value={a.id}>{a.title} 직전</option>)}
      </select></label>
      <label>보완할 내용 (선택)<textarea rows={4} value={request} onChange={e => setRequest(e.target.value)}
        placeholder="예: 전직 전에 필요한 재료와 구하는 장소가 빠졌어요. 먼저 해야 할 일과 반복할 일을 나눠 주세요." /></label>
      <p className={s.hint}>현재 티어와 미션 목록, 완료 여부, 숙제를 의뢰서에 담습니다. 사진은 포함하지 않습니다.</p>
      <button className={s.primary} disabled={changed} onClick={() => setPrompt(supplementPrompt(base, request, target))}>보완 의뢰서 만들기</button>
    </> : <>
      <p>의뢰서를 사용하는 AI에 보내고 답변을 붙여 넣으세요. 선택한 항목만 기존 프로젝트에 추가됩니다.</p>
      <details ref={original}><summary>보완 의뢰서 원문 보기</summary><pre>{prompt}</pre></details>
      <button className={s.primary} disabled={changed} onClick={copy}>보완 의뢰서 복사</button>
      {copyState && <span role="status">{copyState}</span>}
      <label>보완 회신서<textarea ref={reply} rows={6} value={raw} disabled={busy} onChange={e => {
        setRaw(e.target.value)
        setExcluded([])
      }} /></label>
      {!!skipped.length && <details className={s.hint}>
        <summary>항목 번호가 없어 제외한 줄 {skipped.length}개 보기</summary>
        <pre>{skipped.join('\n')}</pre>
      </details>}
      {!!items.length && <>
        <h2>추가할 항목 · {selected.length}/{items.length}</h2>
        <p className={s.hint}>선택한 미션 {selected.filter(x => x.type).length}/10개 · 주간 숙제 {selected.filter(x => !x.type).length}/5개. 기존 기록, 사진, 티어 문턱은 유지됩니다. 새 미션의 점수는 완료할 때 반영됩니다.</p>
        {items.map((item, i) => <label key={i} className={s.proposal}>
          <input type="checkbox" disabled={busy} checked={!excluded.includes(i)} onChange={e => setExcluded(e.target.checked ? excluded.filter(n => n !== i) : [...excluded, i])} />
          <span><strong>{item.key} · {item.title}</strong>
            <small>{item.type ? '미션 · +' + item.points + '점' : '주간 숙제'} · {item.minutes}분</small>
            {!!item.refs.length && <small>{item.type ? '선행' : '연결'} · {item.refs.map(title).join(', ')}</small>}
            {item.unlock && <small>완료 후 · {item.unlock}</small>}
            {item.before && <b>이 미션을 완료해야 ‘{title(item.before)}’을 진행할 수 있습니다.</b>}
          </span>
        </label>)}
      </>}
      {!!issues.length && <div role="alert" className={s.notice}>{issues.map((x, i) => <div key={i}>{x}</div>)}</div>}
      <button className={s.primary} disabled={!ready} onClick={apply}>{busy ? '저장 중' : '선택한 항목 추가'}</button>
      {!changed && <button className={s.secondary} disabled={busy} onClick={reset}>요청 다시 작성</button>}
    </>}
    {!busy && <Link className={s.secondary} to={back}>취소</Link>}
  </section>
}
