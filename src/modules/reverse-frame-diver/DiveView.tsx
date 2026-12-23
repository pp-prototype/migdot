import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { questionById, topicName, type Question } from './bank'
import type { Concept } from './concepts'
import { MAX_PHOTOS_PER_ANSWER, type Observation, type Photo, type Status, type Target, type Workspace } from './model'
import { answer, answerProblem, cards, clearAnswer, conceptsOf, isOpen, observationOf, progressOf, questionsOf, skip } from './research'
import { isWorkOpen, workById, workProgressOf, worksOf } from './works'
import WorkCard from './WorkCard'
import { useDiver } from './store'
import { MissingTarget, TargetHeader } from './parts'
import { base, frameNo, useTarget } from './paths'
import styles from './diver.module.css'

type Found = { ask: string; concepts: Concept[]; opened: Question[]; works: string[] }

export default function DiveView() {
  const target = useTarget()
  const { ws } = useDiver()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [found, setFound] = useState<Found | null>(null)
  if (!target) return <MissingTarget />

  const asked = params.get('q')
  const chosen = asked ? questionById.get(asked) : undefined
  const editing = chosen && questionsOf(target).includes(chosen) && isOpen(ws, target, chosen) ? chosen : undefined
  // ?w= opens one work, from the paper or from a work in progress.
  const wanted = params.get('w')
  const chosenWork = wanted ? workById.get(wanted) : undefined
  const editingWork = !editing && chosenWork && worksOf(target).includes(chosenWork) && isWorkOpen(ws, target, chosenWork) ? chosenWork : undefined
  const waiting = cards(ws, target)
  const next = waiting[0]
  const q = editing ?? (!editingWork && next?.kind === 'question' ? next.q : undefined)
  const work = editingWork ?? (!editing && next?.kind === 'work' ? next.def : undefined)

  function done(before: Workspace, after: Workspace, answered: Question) {
    const t = after.targets.find(x => x.id === target!.id)!
    const opened = questionsOf(t).filter(x => !isOpen(before, t, x) && isOpen(after, t, x))
    const works = worksOf(t).filter(w => !isWorkOpen(before, t, w) && isWorkOpen(after, t, w)).map(w => w.title)
    setFound({ ask: answered.ask, concepts: conceptsOf(answered, observationOf(after, t.id, answered.id)), opened, works })
    if (editing) navigate(`${base}/t/${t.id}/paper#q-${answered.id}`)
    else window.scrollTo({ top: 0 })
  }

  function workDone() {
    setFound(null)
    if (editingWork) navigate(`${base}/t/${target!.id}/paper#w-${editingWork.id}`)
    else window.scrollTo({ top: 0 })
  }

  return <div className={styles.stack}>
    <TargetHeader target={target} />
    <div className={styles.dive}>
    {found && !editing && !editingWork && (found.concepts.length > 0 || found.opened.length > 0 || found.works.length > 0) && <section className={styles.found} aria-label="방금 건져 올린 것">
      <p className={styles.kicker}>방금 답에서 · {found.ask}</p>
      {found.concepts.length > 0 && <ul className={styles.conceptList}>{found.concepts.map(c => <li key={c.id}>
        <b>{c.name}</b> <span className={styles.aka}>{c.aka}</span>
        <p>{c.summary}</p>
      </li>)}</ul>}
      {found.opened.length > 0 && <p className={styles.opened}>새로 열린 질문 {found.opened.length}개 · {found.opened.map(x => x.section).filter((s, i, all) => all.indexOf(s) === i).join(', ')}</p>}
      {found.works.length > 0 && <p className={styles.opened}>새로 열린 작업 · {found.works.join(', ')}</p>}
    </section>}
    {work
      ? <WorkCard key={`${target.id}:${work.id}`} target={target} def={work} editing={!!editingWork}
        onDone={workDone} onCancel={() => navigate(`${base}/t/${target.id}/paper`)} />
      : q
      ? <QuestionCard key={`${target.id}:${q.id}:${editing ? 'edit' : 'new'}`} target={target} q={q} existing={observationOf(ws, target.id, q.id)}
        waiting={waiting.length} editing={!!editing} onDone={done} onCancel={() => navigate(`${base}/t/${target.id}/paper`)} />
      : <Finished target={target} />}
    </div>
  </div>
}

function Finished({ target }: { target: Target }) {
  const { ws } = useDiver()
  const locked = progressOf(ws, target).locked + workProgressOf(ws, target).locked
  return <section className={styles.panel} aria-label="열린 질문 끝">
    <h2>지금 열린 질문에 모두 답했습니다</h2>
    <p className={styles.muted}>{locked > 0
      ? `질문과 작업 ${locked}개는 앞선 답이나 모은 화면이 조건에 닿지 않아 열리지 않았습니다. 답을 고치거나 화면을 더 모으면 열릴 수 있습니다.`
      : '이 묶음의 질문을 모두 답했습니다.'} 미확인으로 남긴 답은 연구서에서 다시 열어 고칠 수 있습니다.</p>
    <div className={styles.row}>
      <Link className={styles.primary} to={`${base}/t/${target.id}/paper`}>연구서 읽기</Link>
      <Link className={styles.button} to={`${base}/search`}>개념 찾기</Link>
    </div>
  </section>
}

const statuses: { value: Status; label: string; hint: string }[] = [
  { value: 'confirmed', label: '확인', hint: '직접 봤다' },
  { value: 'inferred', label: '추론', hint: '본 것에서 짐작했다' },
  { value: 'unknown', label: '미확인', hint: '아직 모른다' },
]

type CardProps = {
  target: Target
  q: Question
  existing?: Observation
  waiting: number
  editing: boolean
  onDone: (before: Workspace, after: Workspace, q: Question) => void
  onCancel: () => void
}

function QuestionCard({ target, q, existing, waiting, editing, onDone, onCancel }: CardProps) {
  const { ws, today, save, busy, photos } = useDiver()
  const [value, setValue] = useState(existing?.answer ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [status, setStatus] = useState<Status>(existing?.status ?? 'confirmed')
  const [list, setList] = useState<Photo[]>(existing?.photos ?? [])
  const [uploading, setUploading] = useState('')
  const [problem, setProblem] = useState('')
  // Pictures uploaded for this draft only: deleted again unless the answer is saved with them.
  const fresh = useRef(new Set<string>())
  const { discard } = photos
  useEffect(() => {
    const draft = fresh.current
    return () => discard([...draft])
  }, [discard])

  const input = { answer: value, note, status, photos: list }
  const room = MAX_PHOTOS_PER_ANSWER - list.length
  const unknown = status === 'unknown'

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, room)
    event.target.value = ''
    const problems: string[] = []
    for (const [i, file] of files.entries()) {
      setUploading(`사진 ${i + 1} / ${files.length} 올리는 중…`)
      try {
        const photo = await photos.upload(file)
        fresh.current.add(photo.path)
        setList(l => [...l, photo])
      } catch (error) {
        problems.push(`${file.name}: ${error instanceof Error ? error.message : '올리지 못했습니다.'}`)
      }
    }
    setUploading('')
    setProblem(problems.join(' · '))
  }

  function drop(photo: Photo) {
    setList(l => l.filter(p => p.id !== photo.id))
    if (fresh.current.delete(photo.path)) discard([photo.path])
  }

  async function submit() {
    const found = answerProblem(q, input)
    if (found) { setProblem(found); return }
    const result = answer(ws, target.id, q, input, today)
    // Hand the draft's pictures to the answer before saving: a successful save can unmount this card (and run its
    // cleanup) before the await below returns, and the cleanup must not delete pictures the answer now holds.
    const handed = [...fresh.current]
    fresh.current.clear()
    if (!(await save(result.ws))) {
      handed.forEach(path => fresh.current.add(path))
      return
    }
    discard(result.dropped)
    onDone(ws, result.ws, q)
  }

  async function pass() {
    await save(skip(ws, target.id, q.id))
  }

  async function erase() {
    const result = clearAnswer(ws, target.id, q.id)
    if (!(await save(result.ws))) return
    discard(result.dropped)
    onCancel()
  }

  const name = `answer-${q.id}`
  return <section className={styles.card} aria-labelledby="question-ask">
    <p className={styles.kicker}>{q.topic}장 {topicName(q.topic)} › {q.section}{!editing && ` · 남은 질문·작업 ${waiting}개`}{editing && ' · 답 고치기'}</p>
    <h2 id="question-ask" className={styles.ask}>{q.ask}</h2>
    <div className={styles.how}>
      <p className={styles.kicker}>관찰 방법</p>
      <p>{q.how}</p>
    </div>

    <fieldset className={styles.field} disabled={unknown}>
      <legend>답{unknown && ' · 미확인은 답 없이 이유만 남깁니다'}</legend>
      {q.answer.kind === 'text'
        ? <textarea aria-label="답 적기" value={value} onChange={e => setValue(e.target.value)} placeholder={q.answer.placeholder} rows={3} />
        : <div className={styles.options}>{(q.answer.kind === 'yesno'
          ? [{ value: 'yes', label: '예' }, { value: 'no', label: '아니요' }]
          : q.answer.options).map(o => <label key={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => setValue(o.value)} />
          <span>{o.label}</span>
        </label>)}</div>}
    </fieldset>

    <fieldset className={styles.field}>
      <legend>이 답은</legend>
      <div className={styles.statusPick}>{statuses.map(s => <label key={s.value} data-status={s.value}>
        <input type="radio" name={`status-${q.id}`} checked={status === s.value} onChange={() => setStatus(s.value)} />
        <span><i aria-hidden="true" /><b>{s.label}</b> {s.hint}</span>
      </label>)}</div>
    </fieldset>

    <div className={styles.field}>
      <p className={styles.legend}>관찰 사진{q.photo && <span className={styles.muted}> · 이 질문은 사진이 있으면 나중에 다시 확인하기 쉽습니다</span>}</p>
      {list.length > 0 && <ul className={styles.frames} aria-label="붙인 사진">{list.map((photo, i) => <li key={photo.id}>
        <div className={styles.frame}>
          {photos.urls[photo.path] ? <img src={photos.urls[photo.path]} alt={photo.caption || `관찰 사진 ${i + 1}`} /> : <span className={styles.muted}>불러오는 중…</span>}
          <span className={styles.frameNo}>{frameNo(i + 1)}</span>
        </div>
        <input aria-label={`사진 ${i + 1} 설명`} value={photo.caption} placeholder="무엇이 찍혔나 (선택)"
          onChange={e => setList(l => l.map(p => (p.id === photo.id ? { ...p, caption: e.target.value } : p)))} />
        <button type="button" className={styles.quiet} onClick={() => drop(photo)}>빼기</button>
      </li>)}</ul>}
      {room > 0 && <label className={styles.upload}>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={pick} aria-label="관찰 사진 고르기" disabled={!!uploading} />
        <span>{uploading || `사진 붙이기 · ${room}장 더`}</span>
      </label>}
    </div>

    <label className={styles.field}>
      <span>{unknown ? '아직 모르는 이유' : '메모 (선택)'}</span>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={2}
        placeholder={unknown ? '예: 녹화가 30fps라 프레임 차이를 셀 수 없었다' : '예: 세 번 시도해서 세 번 모두 같았다'} />
    </label>

    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    <div className={styles.row}>
      <button type="button" className={styles.primary} onClick={submit} disabled={busy || !!uploading}>{editing ? '고친 답 저장' : '저장하고 다음 질문'}</button>
      {!editing && <button type="button" className={styles.button} onClick={pass} disabled={busy || !!uploading}>건너뛰기</button>}
      {editing && <button type="button" className={styles.button} onClick={onCancel}>취소</button>}
      {editing && existing && <button type="button" className={styles.quiet} onClick={erase} disabled={busy}>답 지우고 다시 묻기</button>}
    </div>
  </section>
}
