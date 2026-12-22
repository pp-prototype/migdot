import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { topicName } from './bank'
import { newId, type FlowStep, type LoopData, type Part, type Screen, type Target, type Workspace } from './model'
import { skip } from './research'
import { useDiver } from './store'
import { base, frameNo } from './paths'
import {
  clearWork, MAX_LOOP, MAX_SCREENS, MIN_LOOP, normalizeBox, partKinds, saveScreens, saveSitemap, saveWork, screensOf, workOf,
  type ScreenDraft, type WorkDef, type WorkInput,
} from './works'
import { FlowFigure, LoopFigure, PartCrop, SitemapFigure, Thumb } from './WorkFigure'
import styles from './diver.module.css'

type Props = {
  target: Target
  def: WorkDef
  editing: boolean
  onDone: (after: Workspace) => void
  onCancel: () => void
}

const loopHints = ['행동 · 예: 장애물을 피하며 달린다', '보상 · 예: 코인과 점수를 얻는다', '성장 · 예: 코인으로 캐릭터를 강화한다', '예: 더 멀리 달린다', '', '']
const metaHints = ['예: 재화로 강화한다', '예: 더 어려운 구간에 도전한다', '예: 더 많은 재화를 얻는다', '', '', '']

/** A work's card: why and how, a fixed editor for its kind, a live figure, and draft / done buttons. */
export default function WorkCard({ target, def, editing, onDone, onCancel }: Props) {
  const { ws, today, save, busy, photos, report } = useDiver()
  const existing = workOf(ws, target.id, def.id)
  const library = screensOf(ws, target.id)
  const [note, setNote] = useState(existing?.note ?? '')
  const [drafts, setDrafts] = useState<ScreenDraft[]>(() => library.map(s => ({ id: s.id, photo: s.photo, name: s.name })))
  const [parents, setParents] = useState<Record<string, string | null>>(() => Object.fromEntries(library.map(s => [s.id, s.parent])))
  const [flow, setFlow] = useState(() => existing?.flow ?? { task: '', steps: library.slice(0, 2).map(s => ({ screenId: s.id, action: '' })) })
  const [loop, setLoop] = useState<LoopData>(() => existing?.loop ?? { core: ['', '', ''], meta: [] })
  const [parts, setParts] = useState<Part[]>(() => existing?.parts ?? [])
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState('')
  const [uploading, setUploading] = useState('')
  // Pictures uploaded in this card only: deleted again unless the screens are saved with them.
  const fresh = useRef(new Set<string>())
  const { discard } = photos
  useEffect(() => {
    const draft = fresh.current
    return () => discard([...draft])
  }, [discard])

  const needsScreens = def.kind !== 'screens' && def.kind !== 'loop'
  const input: WorkInput = { note, flow, loop, parts }

  async function store(done: boolean) {
    setProblem('')
    setSaved('')
    let next = ws
    let dropped: string[] = []
    try {
      if (def.kind === 'screens') ({ ws: next, dropped } = saveScreens(next, target.id, drafts, today))
      if (def.kind === 'sitemap') next = saveSitemap(next, target.id, parents)
      next = saveWork(next, target, def, input, done, today)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : '저장하지 못했습니다.')
      return
    }
    // Hand the drafted pictures over before saving: a finished work unmounts this card, and its cleanup must not delete them.
    const handed = [...fresh.current]
    fresh.current.clear()
    if (!(await save(next))) {
      handed.forEach(path => fresh.current.add(path))
      return
    }
    discard(dropped)
    if (done) onDone(next)
    else setSaved('중간 저장했습니다. 이 대상의 질문 카드에서 언제든 이어서 할 수 있습니다.')
  }

  async function pass() {
    await save(skip(ws, target.id, def.id))
  }

  async function erase() {
    if (!window.confirm(`"${def.title}" 작업 결과를 지울까요?${def.kind === 'screens' ? ' 모은 화면은 그대로 남습니다.' : ''}`)) return
    if (await save(clearWork(ws, target.id, def.id))) onCancel()
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, MAX_SCREENS - drafts.length)
    event.target.value = ''
    const problems: string[] = []
    for (const [i, file] of files.entries()) {
      setUploading(`화면 ${i + 1} / ${files.length} 올리는 중…`)
      try {
        const photo = await photos.upload(file)
        fresh.current.add(photo.path)
        setDrafts(d => [...d, { id: newId(), photo, name: '' }])
      } catch (error) {
        problems.push(`${file.name}: ${error instanceof Error ? error.message : '올리지 못했습니다.'}`)
      }
    }
    setUploading('')
    if (problems.length) report(problems.join(' · '))
  }

  function dropDraft(id: string) {
    const gone = drafts.find(d => d.id === id)
    setDrafts(d => d.filter(x => x.id !== id))
    if (gone && fresh.current.delete(gone.photo.path)) discard([gone.photo.path])
  }

  return <section className={styles.card} aria-labelledby="work-title">
    <p className={styles.kicker}>{def.topic}장 {topicName(def.topic)} › {def.section} · 작업{editing && ' · 고치기'}</p>
    <h2 id="work-title" className={styles.ask}>{def.title}</h2>
    <p className={styles.muted}>{def.why}</p>
    <div className={styles.how}>
      <p className={styles.kicker}>하는 방법</p>
      <ol className={styles.steps}>{def.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
    </div>

    {needsScreens && library.length < 2 && <p className={styles.notice}>
      모은 화면이 {library.length}장뿐입니다. <Link className={styles.textLink} to={`${base}/t/${target.id}?w=work.screens`}>화면 수집</Link>에서 먼저 화면을 모아 주세요.
    </p>}

    {def.kind === 'screens' && <ScreensEditor drafts={drafts} setDrafts={setDrafts} onPick={pick} onDrop={dropDraft} uploading={uploading} urls={photos.urls} />}
    {def.kind === 'sitemap' && <SitemapEditor screens={library} parents={parents} setParents={setParents} urls={photos.urls} />}
    {def.kind === 'flow' && <FlowEditor screens={library} flow={flow} setFlow={setFlow} urls={photos.urls} />}
    {def.kind === 'loop' && <LoopEditor loop={loop} setLoop={setLoop} />}
    {def.kind === 'parts' && <PartsEditor screens={library} parts={parts} setParts={setParts} urls={photos.urls} />}

    <label className={styles.field}>
      <span>메모 (선택)</span>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="예: 상점은 세 곳에서 들어갈 수 있어서 가장 자주 쓰는 길을 골랐다" />
    </label>

    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    {saved && <p className={styles.notice} role="status">{saved}</p>}
    <div className={styles.row}>
      <button type="button" className={styles.primary} onClick={() => store(true)} disabled={busy || !!uploading}>{editing ? '고친 작업 저장' : '작업 완료'}</button>
      <button type="button" className={styles.button} onClick={() => store(false)} disabled={busy || !!uploading}>중간 저장</button>
      {!editing && <button type="button" className={styles.quiet} onClick={pass} disabled={busy || !!uploading}>건너뛰기</button>}
      {editing && <button type="button" className={styles.quiet} onClick={onCancel}>취소</button>}
      {editing && existing && <button type="button" className={styles.quiet} onClick={erase} disabled={busy}>작업 결과 지우기</button>}
    </div>
  </section>
}

/* ---- the five editors ---- */

function ScreensEditor({ drafts, setDrafts, onPick, onDrop, uploading, urls }: {
  drafts: ScreenDraft[]; setDrafts: (f: (d: ScreenDraft[]) => ScreenDraft[]) => void; onPick: (e: ChangeEvent<HTMLInputElement>) => void
  onDrop: (id: string) => void; uploading: string; urls: Record<string, string>
}) {
  const room = MAX_SCREENS - drafts.length
  return <div className={styles.field}>
    <p className={styles.legend}>모은 화면 {drafts.length}장</p>
    {drafts.length > 0 && <ul className={styles.frames} aria-label="모은 화면">{drafts.map((d, i) => <li key={d.id}>
      <div className={styles.frame}>
        {urls[d.photo.path] ? <img src={urls[d.photo.path]} alt={d.name || `화면 ${i + 1}`} /> : <span className={styles.muted}>불러오는 중…</span>}
        <span className={styles.frameNo}>{frameNo(i + 1)}</span>
      </div>
      <input aria-label={`화면 ${i + 1} 이름`} value={d.name} placeholder="화면 이름 (예: 로비)"
        onChange={e => setDrafts(list => list.map(x => (x.id === d.id ? { ...x, name: e.target.value } : x)))} />
      <button type="button" className={styles.quiet} onClick={() => onDrop(d.id)}>빼기</button>
    </li>)}</ul>}
    {room > 0 && <label className={styles.upload}>
      <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={onPick} aria-label="화면 사진 고르기" disabled={!!uploading} />
      <span>{uploading || `화면 사진 붙이기 · 여러 장 한 번에 · ${room}장 더`}</span>
    </label>}
  </div>
}

function SitemapEditor({ screens, parents, setParents, urls }: {
  screens: Screen[]; parents: Record<string, string | null>; setParents: (f: (p: Record<string, string | null>) => Record<string, string | null>) => void; urls: Record<string, string>
}) {
  const preview = screens.map(s => ({ ...s, parent: parents[s.id] ?? null }))
  return <div className={styles.editorSplit}>
    <fieldset className={styles.field}>
      <legend>화면마다 들어오는 곳</legend>
      <ul className={styles.editList}>{screens.map(s => <li key={s.id}>
        <span className={styles.treeThumb}><Thumb screen={s} urls={urls} /></span>
        <label className={styles.inlineField}>
          <span>{s.name}</span>
          <select aria-label={`${s.name} 들어오는 곳`} value={parents[s.id] ?? ''} onChange={e => setParents(p => ({ ...p, [s.id]: e.target.value || null }))}>
            <option value="">맨 위 (바로 나오는 화면)</option>
            {screens.filter(o => o.id !== s.id).map(o => <option key={o.id} value={o.id}>{o.name}에서</option>)}
          </select>
        </label>
      </li>)}</ul>
    </fieldset>
    <div className={styles.preview}>
      <p className={styles.legend}>미리 보기</p>
      <SitemapFigure screens={preview} urls={urls} />
    </div>
  </div>
}

type Flow = { task: string; steps: FlowStep[] }

function FlowEditor({ screens, flow, setFlow, urls }: { screens: Screen[]; flow: Flow; setFlow: (f: (x: Flow) => Flow) => void; urls: Record<string, string> }) {
  const setStep = (i: number, change: Partial<FlowStep>) => setFlow(f => ({ ...f, steps: f.steps.map((s, j) => (j === i ? { ...s, ...change } : s)) }))
  const move = (i: number, by: number) => setFlow(f => {
    const steps = [...f.steps]
    const [step] = steps.splice(i, 1)
    steps.splice(i + by, 0, step)
    return { ...f, steps }
  })
  const pickScreen = (label: string, value: string, change: (id: string) => void) => <select aria-label={label} value={value} onChange={e => change(e.target.value)}>
    {!screens.some(s => s.id === value) && <option value={value}>화면 고르기</option>}
    {screens.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
  </select>
  return <div className={styles.stackTight}>
    <label className={styles.field}>
      <span>흐름으로 그릴 일</span>
      <input value={flow.task} onChange={e => setFlow(f => ({ ...f, task: e.target.value }))} placeholder="예: 한 판을 시작해서 결과를 보기까지" />
    </label>
    <fieldset className={styles.field}>
      <legend>단계 {flow.steps.length}개</legend>
      <ol className={styles.editList}>{flow.steps.map((step, i) => {
        const last = i === flow.steps.length - 1
        return <li key={i} className={styles.flowEdit}>
          <span className={styles.flowNo}>{i + 1}</span>
          <div className={styles.flowFields}>
            {pickScreen(`단계 ${i + 1} 화면`, step.screenId, id => setStep(i, { screenId: id }))}
            <input aria-label={`단계 ${i + 1} 다음으로 가는 행동`} value={step.action} onChange={e => setStep(i, { action: e.target.value })}
              placeholder={last ? '마지막 단계는 비워도 됩니다' : '다음 화면으로 가는 행동 (예: 시작 버튼을 누른다)'} />
            {step.branch
              ? <div className={styles.branchFields}>
                <input aria-label={`단계 ${i + 1} 갈림길 조건`} value={step.branch.when} placeholder="언제 (예: 체력이 0이 되면)"
                  onChange={e => setStep(i, { branch: { ...step.branch!, when: e.target.value } })} />
                {pickScreen(`단계 ${i + 1} 갈림길 화면`, step.branch.screenId, id => setStep(i, { branch: { ...step.branch!, screenId: id } }))}
                <button type="button" className={styles.quiet} onClick={() => setStep(i, { branch: undefined })}>갈림길 빼기</button>
              </div>
              : <button type="button" className={styles.textLink} onClick={() => setStep(i, { branch: { when: '', screenId: screens[0]?.id ?? '' } })}>갈림길 더하기</button>}
          </div>
          <div className={styles.stepTools}>
            <button type="button" className={styles.quiet} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`단계 ${i + 1} 위로`}>위로</button>
            <button type="button" className={styles.quiet} onClick={() => move(i, 1)} disabled={last} aria-label={`단계 ${i + 1} 아래로`}>아래로</button>
            <button type="button" className={styles.quiet} onClick={() => setFlow(f => ({ ...f, steps: f.steps.filter((_, j) => j !== i) }))} aria-label={`단계 ${i + 1} 빼기`}>
              <Icon name="trash" style={{ width: 16, height: 16 }} />
            </button>
          </div>
        </li>
      })}</ol>
      <button type="button" className={styles.button} disabled={!screens.length}
        onClick={() => setFlow(f => ({ ...f, steps: [...f.steps, { screenId: screens.find(s => !f.steps.some(x => x.screenId === s.id))?.id ?? screens[0].id, action: '' }] }))}>
        <Icon name="plus" style={{ width: 16, height: 16 }} /> 단계 더하기
      </button>
    </fieldset>
    <div className={styles.preview}>
      <p className={styles.legend}>미리 보기</p>
      <FlowFigure task={flow.task} steps={flow.steps} screens={screens} urls={urls} />
    </div>
  </div>
}

function LoopEditor({ loop, setLoop }: { loop: LoopData; setLoop: (f: (l: LoopData) => LoopData) => void }) {
  const ring = (key: 'core' | 'meta', label: string, hints: string[]) => {
    const steps = loop[key]
    return <fieldset className={styles.field}>
      <legend>{label} · {steps.length}칸, 마지막 칸은 첫 칸으로 이어집니다</legend>
      <ol className={styles.loopInputs}>{steps.map((value, i) => <li key={i}>
        <input aria-label={`${label} ${i + 1}칸`} value={value} placeholder={hints[i] || '다음 칸'}
          onChange={e => setLoop(l => ({ ...l, [key]: l[key].map((x, j) => (j === i ? e.target.value : x)) }))} />
        {steps.length > MIN_LOOP && <button type="button" className={styles.quiet} aria-label={`${label} ${i + 1}칸 빼기`}
          onClick={() => setLoop(l => ({ ...l, [key]: l[key].filter((_, j) => j !== i) }))}><Icon name="trash" style={{ width: 16, height: 16 }} /></button>}
      </li>)}</ol>
      <div className={styles.row}>
        {steps.length < MAX_LOOP && <button type="button" className={styles.button} onClick={() => setLoop(l => ({ ...l, [key]: [...l[key], ''] }))}>
          <Icon name="plus" style={{ width: 16, height: 16 }} /> 칸 더하기
        </button>}
        {key === 'meta' && <button type="button" className={styles.quiet} onClick={() => setLoop(l => ({ ...l, meta: [] }))}>바깥 루프 빼기</button>}
      </div>
    </fieldset>
  }
  return <div className={styles.stackTight}>
    {ring('core', '핵심 루프', loopHints)}
    {loop.meta.length
      ? ring('meta', '바깥 루프', metaHints)
      : <button type="button" className={styles.textLink} onClick={() => setLoop(l => ({ ...l, meta: ['', '', ''] }))}>바깥 루프(판 밖, 며칠에 걸친 고리) 더하기</button>}
    <div className={styles.preview}>
      <p className={styles.legend}>미리 보기</p>
      <LoopFigure loop={loop} />
    </div>
  </div>
}

function PartsEditor({ screens, parts, setParts, urls }: { screens: Screen[]; parts: Part[]; setParts: (f: (p: Part[]) => Part[]) => void; urls: Record<string, string> }) {
  const [screenId, setScreenId] = useState(screens[0]?.id ?? '')
  const [box, setBox] = useState<Part['box'] | null>(null)
  const [drag, setDrag] = useState<{ x: number; y: number; x2: number; y2: number } | null>(null)
  // The drag also lives in a ref: pointer events can outrun renders, and letting go must see the last position.
  const dragRef = useRef<typeof drag>(null)
  const moveDrag = (next: typeof drag) => { dragRef.current = next; setDrag(next) }
  const [kind, setKind] = useState<string>(partKinds[0])
  const [name, setName] = useState('')
  const [variant, setVariant] = useState('')
  const screen = screens.find(s => s.id === screenId)
  const byId = new Map(screens.map(s => [s.id, s]))

  const at = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  const shown = drag ? normalizeBox(drag.x, drag.y, drag.x2, drag.y2) : box

  function add() {
    if (!box || !screen) return
    setParts(p => [...p, { id: newId(), screenId: screen.id, box, kind, name: name.trim() || kind, variant: variant.trim() }])
    setBox(null)
    setName('')
    setVariant('')
  }

  if (!screens.length) return null
  return <div className={styles.stackTight}>
    <fieldset className={styles.field}>
      <legend>부품을 고를 화면</legend>
      <div className={styles.screenPicker}>{screens.map(s => <button key={s.id} type="button" aria-pressed={s.id === screenId} onClick={() => { setScreenId(s.id); setBox(null) }}>
        <span className={styles.treeThumb}><Thumb screen={s} urls={urls} /></span>{s.name}
      </button>)}</div>
    </fieldset>
    {screen && <div className={styles.field}>
      <p className={styles.legend}>사진 위에서 부품을 끌어 네모로 감싸세요</p>
      <div className={styles.cutter}>
        {urls[screen.photo.path] ? <img src={urls[screen.photo.path]} alt={screen.name} draggable={false} /> : <span className={styles.muted}>불러오는 중…</span>}
        <div className={styles.cutLayer} aria-label={`${screen.name}에서 부품 영역 고르기`} role="application"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); moveDrag({ x: p.x, y: p.y, x2: p.x, y2: p.y }) }}
          onPointerMove={e => { const d = dragRef.current; if (d) { const p = at(e); moveDrag({ ...d, x2: p.x, y2: p.y }) } }}
          onPointerUp={e => {
            const d = dragRef.current
            if (!d) return
            const p = at(e)
            setBox(normalizeBox(d.x, d.y, p.x, p.y))
            moveDrag(null)
          }}>
          {parts.filter(p => p.screenId === screen.id).map(p => <span key={p.id} className={styles.cutDone} style={boxStyle(p.box)} title={p.name} />)}
          {shown && <span className={styles.cutBox} style={boxStyle(shown)} />}
        </div>
      </div>
      <button type="button" className={styles.textLink} onClick={() => setBox({ x: 0, y: 0, w: 1, h: 1 })}>영역 없이 화면 전체를 부품으로</button>
    </div>}
    <div className={styles.partForm}>
      <label className={styles.field}>
        <span>종류</span>
        <select value={kind} onChange={e => setKind(e.target.value)}>{partKinds.map(k => <option key={k}>{k}</option>)}</select>
      </label>
      <label className={styles.field}>
        <span>이름</span>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="예: 시작 버튼" />
      </label>
      <label className={styles.field}>
        <span>변형 (선택)</span>
        <input value={variant} onChange={e => setVariant(e.target.value)} placeholder="예: 큰 버튼, 쓸 수 없음" />
      </label>
      <button type="button" className={styles.button} onClick={add} disabled={!box}>
        <Icon name="plus" style={{ width: 16, height: 16 }} /> {box ? '부품 더하기' : '먼저 영역을 고르세요'}
      </button>
    </div>
    {parts.length > 0 && <div className={styles.field}>
      <p className={styles.legend}>모은 부품 {parts.length}개</p>
      <ul className={styles.partGrid} aria-label="모은 부품">{parts.map(p => <li key={p.id}>
        <PartCrop part={p} screen={byId.get(p.screenId)} urls={urls} />
        <span className={styles.screenName}>{p.name}</span>
        <span className={styles.partMeta}>{[p.kind, p.variant].filter(Boolean).join(' · ')}</span>
        <button type="button" className={styles.quiet} onClick={() => setParts(list => list.filter(x => x.id !== p.id))} aria-label={`${p.name} 빼기`}>빼기</button>
      </li>)}</ul>
    </div>}
  </div>
}

const boxStyle = (b: Part['box']) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })
