import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useAuth } from '../../shared/auth/context'
import { randomId } from '../../shared/lib/uuid'
import {
  boardOf, createDevice, milestoneLimit, deleteDevice, gamesMigration, limits, milestonesMigration, linkedDevice, listDevices, loadBoards, loadOverlay, loadSprites, nextNoteLimit, offeredStyles,
  sameGame, sampleBoards, sampleOverlay, saveBoard, saveErrorMessage, saveOverlay, seenRecently, setupCommand, spriteBase, styles, toOverlayData,
  type Board, type Device, type Milestone, type Overlay, type SavedBoard, type Sprite,
} from './store'
import s from './recobs.module.css'

export default function RecObsPage() {
  const { user, status } = useAuth()
  return <RecObs key={user?.id ?? 'preview'} owner={user?.id} preview={status === 'preview'} />
}

/** Which R3 migration the database still lacks, if any. */
type Missing = { games: boolean; milestones: boolean }
type Loaded = { overlay: Overlay; boards: SavedBoard[]; missing: Missing }

function RecObs({ owner, preview }: { owner?: string; preview: boolean }) {
  const [loaded, setLoaded] = useState<Loaded | null>(preview ? { overlay: sampleOverlay, boards: sampleBoards, missing: { games: false, milestones: false } } : null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!owner) return
    let canceled = false
    Promise.all([loadOverlay(owner), loadBoards()])
      .then(([{ overlay, milestones }, { boards, missing }]) => { if (!canceled) setLoaded({ overlay, boards, missing: { games: missing, milestones: !milestones } }) })
      .catch(() => { if (!canceled) setLoadError(true) })
    return () => { canceled = true }
  }, [owner, attempt])

  if (loadError) return <section className="access-panel">
    <h1>REC-OBS</h1><p role="alert">기록판을 불러오지 못했습니다.</p>
    <button onClick={() => { setLoadError(false); setAttempt(value => value + 1) }}>다시 불러오기</button>
  </section>
  if (!loaded) return <p role="status">기록판을 불러오는 중…</p>

  return <div className={s.page}>
    <Studio initial={loaded} owner={owner} />
    {preview && <p className={s.notice}>체험 모드입니다. 저장과 컴퓨터 연결은 MIG DOT 계정에서만 쓸 수 있습니다. 로컬 서버는 <code>npm run rec-obs -- --demo</code>로 체험할 수 있습니다.</p>}
  </div>
}

/**
 * The record board on one screen (service card, item 3): pick a game, Launch, and edit right here.
 * The board itself is the director: it speaks once, in the Launch line, and never during the broadcast.
 */
function Studio({ initial, owner }: { initial: Loaded; owner?: string }) {
  const [boards, setBoards] = useState(initial.boards)
  const [missing, setMissing] = useState(initial.missing)
  const findBoard = (game: string) => boards.find(board => sameGame(board.game, game)) ?? null
  // The board loaded for editing; its name is the key a rename moves.
  const [loadedAs, setLoadedAs] = useState<string | null>(() => initial.boards.find(board => sameGame(board.game, initial.overlay.game))?.game ?? null)
  const [overlay, setOverlay] = useState(initial.overlay)
  const [nextNote, setNextNote] = useState(() => initial.boards.find(board => sameGame(board.game, initial.overlay.game))?.nextNote ?? '')
  const [saved, setSaved] = useState({ overlay: initial.overlay, nextNote })
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorText, setErrorText] = useState('')
  const [adding, setAdding] = useState(false)
  // Which linked computer this browser is; shared by Launch and the computer list.
  const [marker, setMarker] = useState(() => owner ? linkedDevice.get(owner) : null)
  const dirty = JSON.stringify({ overlay, nextNote }) !== JSON.stringify(saved)
  const set = <K extends keyof Overlay>(key: K, value: Overlay[K]) => { setOverlay(current => ({ ...current, [key]: value })); setState('idle') }
  const count = (value: string) => value === '' ? null : Math.max(0, Math.floor(Number(value)))
  // The Launch line reads what was saved last time, not what is being typed now.
  const spoken = loadedAs ? findBoard(loadedAs) : null

  async function commit(next: Overlay, note: string, previous: string | null) {
    if (!owner) { setSaved({ overlay: next, nextNote: note }); return }
    setState('saving')
    try {
      const withMilestones = await saveOverlay(owner, next)
      const board = boardOf(next, note)
      const kept = await saveBoard(owner, board, previous)
      if (!kept || !withMilestones) setMissing(current => ({ games: current.games || !kept, milestones: current.milestones || !withMilestones }))
      setSaved({ overlay: next, nextNote: note })
      if (kept && next.game.trim()) {
        setBoards(list => [{ ...board, game: next.game.trim(), updatedAt: new Date().toISOString() },
          ...list.filter(item => !sameGame(item.game, next.game) && !(previous && sameGame(item.game, previous)))])
        setLoadedAs(next.game.trim())
      }
      setState('saved')
    } catch (error) {
      setErrorText(saveErrorMessage(error))
      setState('error')
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void commit(overlay, nextNote, loadedAs)
  }

  /** Switching games puts that game's last board on air at once; unsaved edits are asked about first. */
  function pick(board: SavedBoard | null, name = '') {
    if (dirty && !confirm('저장하지 않은 변경이 있습니다. 버리고 바꿀까요?')) return
    const next: Overlay = board
      ? { ...overlay, game: board.game, goal: board.goal, run: board.run, best: board.best, current: board.current, total: board.total, notes: board.notes, milestones: board.milestones, broadcast: 'PLAYING' }
      : { ...overlay, game: name, goal: '', run: '1', best: '', current: null, total: null, notes: '', milestones: [], broadcast: 'PLAYING' }
    const note = board?.nextNote ?? ''
    setOverlay(next)
    setNextNote(note)
    setLoadedAs(board?.game ?? null)
    setAdding(false)
    if (board || name.trim()) void commit(next, note, board?.game ?? null)
  }

  /** Sticking a milestone puts it on air at once: the overlay pops it, then logs it in the corner (card, item 9). */
  function stick(text: string) {
    const milestone: Milestone = { id: randomId(), text: text.trim(), at: new Date().toISOString() }
    const next = { ...overlay, milestones: [...overlay.milestones, milestone].slice(-milestoneLimit.count) }
    setOverlay(next)
    void commit(next, nextNote, loadedAs)
  }
  function unstick(id: string) {
    const next = { ...overlay, milestones: overlay.milestones.filter(item => item.id !== id) }
    setOverlay(next)
    void commit(next, nextNote, loadedAs)
  }

  return <>
    <header className={s.board}>
      <div className={s.boardHead}>
        <p className={s.kicker}><span className={s.dot} aria-hidden="true" />REC-OBS 기록판</p>
        <LaunchLine board={spoken} empty={boards.length === 0} />
      </div>
      <Launch owner={owner} marker={marker} />
      <nav className={s.games} aria-label="게임">
        {boards.map(board => <button key={board.game} type="button" aria-pressed={sameGame(board.game, overlay.game)} onClick={() => sameGame(board.game, overlay.game) || pick(board)}>
          <strong>{board.game}</strong><small>{board.run ? `회차 ${board.run}` : '회차 없음'}</small>
        </button>)}
        {adding
          ? <NewGame taken={name => Boolean(findBoard(name))} onCancel={() => setAdding(false)} onAdd={name => pick(null, name)} />
          : <button type="button" className={s.addGame} onClick={() => setAdding(true)}>+ 새 게임</button>}
      </nav>
      {(missing.games || missing.milestones) && <p role="alert" className={s.warn}>
        {missing.games ? '게임별 기록판' : '마일스톤'}을 아직 저장할 수 없습니다. Supabase SQL Editor에서{' '}
        {[missing.games && gamesMigration, missing.milestones && milestonesMigration].filter(Boolean).map((file, i) => <span key={String(file)}>{i > 0 && ', 그다음 '}<code>{file}</code></span>)}을
        실행하세요. 나머지 방송 화면은 그대로 저장됩니다.</p>}
    </header>

    <form className={s.desk} onSubmit={submit}>
      <div className={s.stage}>
        <Preview overlay={overlay} />
        <p className={s.hint}>방송 화면 미리보기입니다. 저장하면 방송 컴퓨터 서버가 몇 초 안에 가져갑니다.</p>
      </div>

      <section className={s.fields} aria-labelledby="rec-now">
        <h2 id="rec-now">지금 고치는 칸</h2>
        <fieldset className={s.onAir}>
          <legend>방송 상태</legend>
          {(['PLAYING', 'BREAK', 'AFK'] as const).map(value => <label key={value}>
            <input type="radio" name="rec-obs-broadcast" checked={overlay.broadcast === value} onChange={() => set('broadcast', value)} />
            <span>{{ PLAYING: '플레이 중', BREAK: '쉬는 중', AFK: '자리 비움' }[value]}</span>
          </label>)}
        </fieldset>
        <Milestones items={overlay.milestones} disabled={state === 'saving'} onStick={stick} onRemove={unstick} />
        <div className={s.counters}>
          <Stepper label="회차" value={overlay.run} maxLength={limits.run} onChange={value => set('run', value)} />
          <Stepper label="현재 진행" numeric value={overlay.current === null ? '' : String(overlay.current)} onChange={value => set('current', count(value))} />
          <label>최종 목표<input type="number" min={0} inputMode="numeric" value={overlay.total ?? ''} onChange={e => set('total', count(e.target.value))} /></label>
        </div>
        <label>최고 기록 <small>숫자 또는 문장 · {limits.best}자</small><textarea rows={2} value={overlay.best} maxLength={limits.best} onChange={e => set('best', e.target.value)} /></label>
        <label>플레이 메모 <small>방송 화면에 나옵니다 · {overlay.notes.length}/{limits.notes}</small><textarea rows={2} value={overlay.notes} maxLength={limits.notes} onChange={e => set('notes', e.target.value)} /></label>
        <label className={s.nextNote}>다음 방송 메모 <small>방송 화면에 나오지 않고, 다음 Launch 때 맨 위에 보입니다 · {nextNote.length}/{nextNoteLimit}</small>
          <textarea rows={2} value={nextNote} maxLength={nextNoteLimit} placeholder="다음 방송 때 고칠 것" onChange={e => { setNextNote(e.target.value); setState('idle') }} /></label>
        <details className={s.more}>
          <summary>게임명과 목표</summary>
          <label>게임명<input value={overlay.game} maxLength={limits.game} onChange={e => set('game', e.target.value)} /></label>
          <label>목표<textarea rows={2} value={overlay.goal} maxLength={limits.goal} onChange={e => set('goal', e.target.value)} /></label>
          <p className={s.hint}>최종 목표를 비우거나 0으로 두면 진행 막대를 숨깁니다.</p>
        </details>
        <div className={s.actions}>
          <button className={s.primary} disabled={!owner || !dirty || state === 'saving'}>{state === 'saving' ? '저장 중…' : '저장'}</button>
          <p role="status" className={state === 'error' ? s.error : undefined}>
            {state === 'saved' ? '저장했습니다. 몇 초 안에 방송 화면에 반영됩니다.'
              : state === 'error' ? errorText
                : dirty ? '저장하지 않은 변경이 있습니다.' : ''}
          </p>
        </div>
      </section>

      <details className={s.setup}>
        <summary>방송 꾸미기 <small>{styles.find(style => style.id === overlay.style)?.name} · {overlay.mode === 'retro' ? '4:3' : '16:9'}</small></summary>
        <div className={s.setupBody}>
          <fieldset className={s.styles}>
            <legend>오버레이 스타일</legend>
            {styles.filter(style => offeredStyles.includes(style.id) || style.id === overlay.style).map(style => <label key={style.id} className={s.styleOption}>
              <input type="radio" name="rec-obs-style" value={style.id} checked={overlay.style === style.id} onChange={() => set('style', style.id)} />
              <span><strong>{style.name}</strong><small>{style.description}</small></span>
            </label>)}
          </fieldset>
          <p className={s.hint}>스타일은 OBS 주소를 바꾸지 않고 몇 초 안에 바뀝니다. 채팅 글자색은 방송 컴퓨터의 Studio에서 자동 배치를 한 번 더 적용하면 맞춰집니다.</p>
          <div className={s.row}>
            <label>화면 비율<select value={overlay.mode} onChange={e => set('mode', e.target.value as Overlay['mode'])}>
              <option value="wide">16:9 FHD</option><option value="retro">4:3 Retro</option></select></label>
            <label>로고<select value={overlay.logo ? 'on' : 'off'} onChange={e => set('logo', e.target.value === 'on')}>
              <option value="on">표시</option><option value="off">숨김</option></select></label>
          </div>
          <SpritePicker value={overlay.sprite} onChange={id => set('sprite', id)} />
          <p className={s.hint}>꾸미기도 아래 저장 버튼으로 저장합니다.</p>
        </div>
      </details>
    </form>

    <details className={s.setup}>
      <summary>방송 컴퓨터 <small>연결 키와 Launch 권한</small></summary>
      <div className={s.setupBody}>{owner ? <Computers owner={owner} marker={marker} setMarker={setMarker} /> : <TrialComputer />}</div>
    </details>
  </>
}

/** Write a milestone and stick it: one line, Enter or the button. The latest few are listed for undoing a slip. */
function Milestones({ items, disabled, onStick, onRemove }: { items: Milestone[]; disabled: boolean; onStick: (text: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const stick = () => { if (!text.trim() || disabled) return; onStick(text); setText('') }
  const shown = [...items].reverse().slice(0, all ? undefined : 3)
  return <div className={s.milestones}>
    <label>마일스톤 붙이기 <small>붙이는 즉시 방송 화면에 뜹니다 · {milestoneLimit.text}자</small>
      <span className={s.stickRow}>
        <input value={text} maxLength={milestoneLimit.text} placeholder="예: 50층 수문장 격파" onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); stick() } }} />
        <button type="button" className={s.stick} disabled={!text.trim() || disabled} onClick={stick}>붙이기</button>
      </span>
    </label>
    {items.length > 0 && <ol className={s.milestoneList} aria-label="붙인 마일스톤">
      {shown.map(item => <li key={item.id}>
        <span>{item.text}</span><time dateTime={item.at}>{shortTime(item.at)}</time>
        <button type="button" aria-label={`'${item.text}' 떼기`} disabled={disabled} onClick={() => onRemove(item.id)}>×</button>
      </li>)}
    </ol>}
    {items.length > 3 && <button type="button" className={s.linkButton} onClick={() => setAll(value => !value)}>{all ? '최근 3개만' : `전체 ${items.length}개 보기`}</button>}
  </div>
}

function shortTime(at: string) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  const sameDay = date.toDateString() === new Date().toDateString()
  return sameDay ? date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : `${date.getMonth() + 1}/${date.getDate()}`
}

/** The only line the board says: last time's state and memo, at Launch. */
function LaunchLine({ board, empty }: { board: Board | null; empty: boolean }) {
  if (!board) return <h1 className={s.line}>{empty
    ? '첫 기록판입니다. 게임을 적고 저장하면 다음 방송부터 그대로 돌아옵니다.'
    : '새 기록판입니다. 저장하면 이 게임의 기록이 남습니다.'}</h1>
  return <h1 className={s.line}>
    <span className={s.lineGame}>『{board.game}』</span>
    {board.run && <span> 마지막 회차 <b>{board.run}</b></span>}
    <span className={s.lineMemo}>{board.nextNote ? <>지난 메모: <b>{board.nextNote}</b></> : '남긴 메모 없음'}</span>
  </h1>
}

function NewGame({ taken, onAdd, onCancel }: { taken: (name: string) => boolean; onAdd: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const clash = taken(name)
  return <form className={s.newGame} onSubmit={event => { event.preventDefault(); if (name.trim() && !clash) onAdd(name.trim()) }}>
    <input autoFocus aria-label="새 게임 이름" placeholder="게임 이름" value={name} maxLength={limits.game} onChange={e => setName(e.target.value)}
      onKeyDown={e => { if (e.key === 'Escape') onCancel() }} />
    <button disabled={!name.trim() || clash}>시작</button>
    <button type="button" onClick={onCancel}>취소</button>
    {clash && <small>이미 있는 게임입니다. 위에서 고르세요.</small>}
  </form>
}

/** A field with −/+ for the values that change mid-broadcast. Text counters (회차 "12-2") step their last number. */
function Stepper({ label, value, onChange, maxLength, numeric }: { label: string; value: string; onChange: (value: string) => void; maxLength?: number; numeric?: boolean }) {
  const step = (delta: number) => {
    const match = /(\d+)(?!.*\d)/.exec(value)
    if (!match) return onChange(delta > 0 ? (value ? value + '1' : '1') : value)
    const next = Math.max(0, Number(match[1]) + delta)
    onChange(value.slice(0, match.index) + next + value.slice(match.index + match[1].length))
  }
  return <div className={s.stepper}>
    <label>{label}<input value={value} maxLength={maxLength} type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined}
      inputMode={numeric ? 'numeric' : undefined} onChange={e => onChange(e.target.value)} /></label>
    <button type="button" aria-label={`${label} 1 빼기`} onClick={() => step(-1)}>−</button>
    <button type="button" aria-label={`${label} 1 더하기`} onClick={() => step(1)}>+</button>
  </div>
}

/** Built-in characters from the sprite catalog, each playing its own animation. Add one with sprite-strip.mjs. */
function SpritePicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const [sprites, setSprites] = useState<Sprite[]>([])
  useEffect(() => {
    let canceled = false
    loadSprites().then(list => { if (!canceled) setSprites(list) }).catch(() => {})
    return () => { canceled = true }
  }, [])
  return <fieldset className={s.sprites}>
    <legend>캐릭터 애니메이션</legend>
    <label className={s.spriteOption}>
      <input type="radio" name="rec-obs-sprite" checked={!value} onChange={() => onChange(null)} />
      <span className={s.spriteNone} aria-hidden="true">—</span><span>없음</span>
    </label>
    {sprites.map(sprite => <label key={sprite.id} className={s.spriteOption}>
      <input type="radio" name="rec-obs-sprite" checked={value === sprite.id} onChange={() => onChange(sprite.id)} />
      <span className={s.spriteThumb} aria-hidden="true"><i style={{
        '--frames': sprite.frames, '--ms': sprite.frameMs, '--ratio': sprite.frameWidth / sprite.frameHeight,
        backgroundImage: `url("${spriteBase}${sprite.file}")`,
      } as CSSProperties} /></span>
      <span>{sprite.name}</span>
    </label>)}
    <p className={s.hint}>하단 바 왼쪽 위에 서 있고, 휴식 화면에서는 숨습니다.</p>
  </fieldset>
}

/** Renders the real overlay.html scaled down; values arrive by postMessage, not from a server. */
function Preview({ overlay }: { overlay: Overlay }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.3)
  const [loaded, setLoaded] = useState(0)
  // Fixed per visit so the preview timecode counts like a broadcast that started 1h 42m ago.
  const [liveSince] = useState(() => new Date(Date.now() - (102 * 60 + 17) * 1000).toISOString())
  const src = `/_rec-obs/styles/${overlay.style}/overlay.html?embed&chat&mode=${overlay.mode}`

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 1920))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    frame.current?.contentWindow?.postMessage({ type: 'rec-obs:data', data: toOverlayData(overlay, liveSince) }, location.origin)
  }, [overlay, loaded, liveSince])

  return <div ref={box} className={s.preview} style={{ height: 1080 * scale }}>
    <iframe ref={frame} key={`${overlay.style}:${overlay.mode}`} src={src} title="오버레이 미리보기" tabIndex={-1}
      style={{ transform: `scale(${scale})` }} onLoad={() => setLoaded(value => value + 1)} />
  </div>
}

/** Launch sits with the game list; whether this browser may launch comes from the linked-computer marker. */
function Launch({ owner, marker }: { owner?: string; marker: string | null }) {
  const [devices, setDevices] = useState<Device[] | null>(null)
  useEffect(() => {
    if (!owner || !marker) return
    let canceled = false
    listDevices().then(list => { if (!canceled) setDevices(list) }).catch(() => { if (!canceled) setDevices([]) })
    return () => { canceled = true }
  }, [owner, marker])
  const device = devices?.find(item => item.id === marker) ?? null
  const reason = !owner ? '체험 모드에서는 Launch를 쓸 수 없습니다.'
    : !marker ? '방송 컴퓨터로 연결한 브라우저에서만 실행합니다. 아래 "방송 컴퓨터"에서 연결하세요.'
      : devices === null ? '연결 확인 중…'
        : device ? `${device.label}${seenRecently(device) ? ' · 실행 중으로 보임' : ''}` : '이 브라우저의 연결이 지워졌습니다. 아래 "방송 컴퓨터"에서 다시 연결하세요.'
  return <LaunchButton enabled={Boolean(device)} reason={reason} />
}

function TrialComputer() {
  return <div className={s.computers}>
    <ol className={s.steps}>
      <li>저장소 폴더에서 <code>npm run rec-obs -- --demo</code> 실행</li>
      <li>OBS 브라우저 소스에 <code>http://127.0.0.1:8765/overlay?mode=wide&amp;chat</code> 입력 (1920 × 1080)</li>
      <li>CMD 창을 닫으면 서버가 종료됩니다.</li>
    </ol>
  </div>
}

function Computers({ owner, marker, setMarker }: { owner: string; marker: string | null; setMarker: (id: string | null) => void }) {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState('')
  const [label, setLabel] = useState('방송 컴퓨터')
  const [issued, setIssued] = useState<{ id: string; key: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function refresh() {
    try { setDevices(await listDevices()); setError('') } catch { setError('연결된 컴퓨터를 불러오지 못했습니다.') }
  }
  useEffect(() => {
    let canceled = false
    listDevices().then(list => { if (!canceled) setDevices(list) })
      .catch(() => { if (!canceled) setError('연결된 컴퓨터를 불러오지 못했습니다.') })
    return () => { canceled = true }
  }, [])

  async function link(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const key = await createDevice(label.trim())
      const list = await listDevices()
      const created = list.filter(device => !devices?.some(old => old.id === device.id)).at(-1)
      setDevices(list)
      if (created) { linkedDevice.set(owner, created.id); setMarker(created.id); setIssued({ id: created.id, key }) }
      setError('')
    } catch { setError('연결 키를 만들지 못했습니다. 컴퓨터는 최대 5대까지 연결할 수 있습니다.') } finally { setBusy(false) }
  }

  async function remove(device: Device) {
    if (!confirm(`'${device.label}' 연결을 삭제할까요? 그 컴퓨터의 REC-OBS 서버는 더 이상 내용을 가져오지 못합니다.`)) return
    try {
      await deleteDevice(device.id)
      if (device.id === marker) { linkedDevice.clear(owner); setMarker(null) }
      if (issued?.id === device.id) setIssued(null)
      await refresh()
    } catch { setError('삭제하지 못했습니다.') }
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setCopied(false) }
  }

  return <div className={s.computers}>
    {issued && <div className={s.issued}>
      <h3>설치 명령 (한 번만 표시)</h3>
      <p>이 컴퓨터의 MIG DOT 저장소 폴더에서 아래 명령을 실행하세요. 키는 다시 볼 수 없습니다.</p>
      <pre aria-label="설치 명령">{setupCommand(issued.key)}</pre>
      <div className={s.actions}>
        <button type="button" onClick={() => void copy(setupCommand(issued.key))}>{copied ? '복사했습니다' : '명령 복사'}</button>
        <button type="button" onClick={() => setIssued(null)}>설치를 마쳤습니다</button>
      </div>
    </div>}

    {error && <p role="alert" className={s.error}>{error}</p>}
    {devices === null ? <p role="status">불러오는 중…</p> : <ul className={s.devices} aria-label="연결된 컴퓨터">
      {devices.length === 0 && <li className={s.empty}>연결된 컴퓨터가 없습니다.</li>}
      {devices.map(device => <li key={device.id}>
        <div>
          <strong>{device.label}{device.id === marker && <span className={s.badge}>이 브라우저</span>}</strong>
          <small>{seenRecently(device) ? '실행 중으로 보임' : device.last_seen_at ? `마지막 확인 ${new Date(device.last_seen_at).toLocaleString()}` : '아직 실행한 적 없음'}</small>
        </div>
        <div className={s.deviceActions}>
          {device.id !== marker
            ? <button type="button" onClick={() => { linkedDevice.set(owner, device.id); setMarker(device.id) }}>이 브라우저로 표시</button>
            : <button type="button" onClick={() => { linkedDevice.clear(owner); setMarker(null) }}>표시 해제</button>}
          <button type="button" onClick={() => void remove(device)}>삭제</button>
        </div>
      </li>)}
    </ul>}

    {!issued && <form className={s.linkForm} onSubmit={link}>
      <label>이 컴퓨터 연결<input value={label} maxLength={40} required onChange={e => setLabel(e.target.value)} aria-describedby="rec-link-hint" /></label>
      <button disabled={busy || !label.trim()}>{busy ? '만드는 중…' : '연결 키 발급'}</button>
      <p id="rec-link-hint" className={s.hint}>방송 컴퓨터의 브라우저에서 누르세요. 이 브라우저가 Launch를 쓸 수 있는 컴퓨터로 표시됩니다.</p>
    </form>}
    <button type="button" className={s.refresh} onClick={() => void refresh()}>상태 새로고침</button>
  </div>
}

function LaunchButton({ enabled, reason }: { enabled: boolean; reason: string }) {
  const [launched, setLaunched] = useState(false)
  return <div className={s.launch}>
    <button type="button" className={s.launchButton} disabled={!enabled} aria-describedby="rec-launch-reason"
      onClick={() => { window.location.href = 'rec-obs://launch'; setLaunched(true) }}>Launch</button>
    <p id="rec-launch-reason">{launched ? 'CMD 창이 열리면 실행된 것입니다. 여기서 바로 고치면 됩니다. 창을 닫으면 서버가 종료됩니다.' : reason}</p>
  </div>
}
