import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useAuth } from '../../shared/auth/context'
import {
  createDevice, deleteDevice, limits, linkedDevice, listDevices, loadOverlay, loadSprites, sampleOverlay, saveErrorMessage, saveOverlay, seenRecently, setupCommand, spriteBase, styles, toOverlayData,
  type Device, type Overlay, type Sprite,
} from './store'
import s from './recobs.module.css'

export default function RecObsPage() {
  const { user, status } = useAuth()
  return <RecObs key={user?.id ?? 'preview'} owner={user?.id} preview={status === 'preview'} />
}

function RecObs({ owner, preview }: { owner?: string; preview: boolean }) {
  const [overlay, setOverlay] = useState<Overlay | null>(preview ? sampleOverlay : null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!owner) return
    let canceled = false
    loadOverlay(owner).then(result => { if (!canceled) setOverlay(result.overlay) })
      .catch(() => { if (!canceled) setLoadError(true) })
    return () => { canceled = true }
  }, [owner, attempt])

  if (loadError) return <section className="access-panel">
    <h1>REC-OBS</h1><p role="alert">방송 기록을 불러오지 못했습니다.</p>
    <button onClick={() => { setLoadError(false); setAttempt(value => value + 1) }}>다시 불러오기</button>
  </section>
  if (!overlay) return <p role="status">방송 기록을 불러오는 중…</p>

  return <div className={s.page}>
    <header className={s.head}>
      <div>
        <p className={s.kicker}><span className={s.dot} aria-hidden="true" />REC-OBS</p>
        <h1>방송 오버레이</h1>
        <p>여기서 고친 내용은 방송 컴퓨터의 REC-OBS 서버가 가져가 OBS에 표시합니다.</p>
      </div>
    </header>
    {preview && <p className={s.notice}>체험 모드입니다. 저장과 컴퓨터 연결은 MIG DOT 계정에서만 쓸 수 있습니다. 로컬 서버는 <code>npm run rec-obs -- --demo</code>로 체험할 수 있습니다.</p>}
    <div className={s.layout}>
      <Editor initial={overlay} owner={owner} />
      {owner ? <Computers owner={owner} /> : <TrialComputer />}
    </div>
  </div>
}

function Editor({ initial, owner }: { initial: Overlay; owner?: string }) {
  const [overlay, setOverlay] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorText, setErrorText] = useState('')
  const dirty = JSON.stringify(overlay) !== JSON.stringify(saved)
  const set = <K extends keyof Overlay>(key: K, value: Overlay[K]) => { setOverlay(current => ({ ...current, [key]: value })); setState('idle') }
  const count = (value: string) => value === '' ? null : Math.max(0, Math.floor(Number(value)))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!owner) return
    setState('saving')
    try {
      await saveOverlay(owner, overlay)
      setSaved(overlay)
      setState('saved')
    } catch (error) {
      setErrorText(saveErrorMessage(error))
      setState('error')
    }
  }

  return <section className={s.card} aria-labelledby="rec-editor">
    <h2 id="rec-editor">방송 기록</h2>
    <Preview overlay={overlay} />
    <form className={s.form} onSubmit={submit}>
      <fieldset className={s.styles}>
        <legend>오버레이 스타일</legend>
        {styles.map(style => <label key={style.id} className={s.styleOption}>
          <input type="radio" name="rec-obs-style" value={style.id} checked={overlay.style === style.id} onChange={() => set('style', style.id)} />
          <span><strong>{style.name}</strong><small>{style.description}</small></span>
        </label>)}
      </fieldset>
      <p className={s.hint}>스타일은 OBS 주소를 바꾸지 않고 몇 초 안에 바뀝니다. 채팅 글자색은 방송 컴퓨터의 Studio에서 자동 배치를 한 번 더 적용하면 맞춰집니다.</p>
      <div className={s.row}>
        <label>화면 비율<select value={overlay.mode} onChange={e => set('mode', e.target.value as Overlay['mode'])}>
          <option value="wide">16:9 FHD</option><option value="retro">4:3 Retro</option></select></label>
        <label>방송 상태<select value={overlay.broadcast} onChange={e => set('broadcast', e.target.value as Overlay['broadcast'])}>
          <option>PLAYING</option><option>BREAK</option><option>AFK</option></select></label>
        <label>로고<select value={overlay.logo ? 'on' : 'off'} onChange={e => set('logo', e.target.value === 'on')}>
          <option value="on">표시</option><option value="off">숨김</option></select></label>
      </div>
      <SpritePicker value={overlay.sprite} onChange={id => set('sprite', id)} />
      <label>게임명<input value={overlay.game} maxLength={limits.game} onChange={e => set('game', e.target.value)} /></label>
      <label>목표<textarea rows={2} value={overlay.goal} maxLength={limits.goal} onChange={e => set('goal', e.target.value)} /></label>
      <div className={s.row}>
        <label>회차<input value={overlay.run} maxLength={limits.run} onChange={e => set('run', e.target.value)} /></label>
        <label>현재 진행<input type="number" min={0} inputMode="numeric" value={overlay.current ?? ''} onChange={e => set('current', count(e.target.value))} /></label>
        <label>최종 목표<input type="number" min={0} inputMode="numeric" value={overlay.total ?? ''} onChange={e => set('total', count(e.target.value))} /></label>
      </div>
      <label>최고 기록 <small>숫자 또는 문장 · {limits.best}자</small><textarea rows={2} value={overlay.best} maxLength={limits.best} onChange={e => set('best', e.target.value)} /></label>
      <label>플레이 메모 <small>{overlay.notes.length}/{limits.notes}</small><textarea rows={3} value={overlay.notes} maxLength={limits.notes} onChange={e => set('notes', e.target.value)} /></label>
      <p className={s.hint}>최종 목표를 비우거나 0으로 두면 진행 막대를 숨깁니다.</p>
      <div className={s.actions}>
        <button className={s.primary} disabled={!owner || !dirty || state === 'saving'}>{state === 'saving' ? '저장 중…' : '저장'}</button>
        <p role="status" className={state === 'error' ? s.error : undefined}>
          {state === 'saved' ? '저장했습니다. 방송 컴퓨터 서버가 켜져 있으면 몇 초 안에 반영됩니다.'
            : state === 'error' ? errorText
              : dirty ? '저장하지 않은 변경이 있습니다.' : ''}
        </p>
      </div>
    </form>
  </section>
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
    <p className={s.hint}>Pixel Journal의 하단 바 왼쪽 위에 서 있고, 휴식 화면에서는 숨습니다.</p>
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

function TrialComputer() {
  return <section className={s.card} aria-labelledby="rec-computer">
    <h2 id="rec-computer">방송 컴퓨터</h2>
    <LaunchButton enabled={false} reason="체험 모드에서는 Launch를 쓸 수 없습니다." />
    <ol className={s.steps}>
      <li>저장소 폴더에서 <code>npm run rec-obs -- --demo</code> 실행</li>
      <li>OBS 브라우저 소스에 <code>http://127.0.0.1:8765/overlay?mode=wide&amp;chat</code> 입력 (1920 × 1080)</li>
      <li>CMD 창을 닫으면 서버가 종료됩니다.</li>
    </ol>
  </section>
}

function Computers({ owner }: { owner: string }) {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [error, setError] = useState('')
  const [marker, setMarker] = useState(() => linkedDevice.get(owner))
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

  const thisDevice = devices?.find(device => device.id === marker) ?? null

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

  return <section className={s.card} aria-labelledby="rec-computer">
    <h2 id="rec-computer">방송 컴퓨터</h2>
    <LaunchButton enabled={Boolean(thisDevice)}
      reason={thisDevice ? `이 브라우저: ${thisDevice.label}` : '연결된 컴퓨터의 브라우저에서만 실행할 수 있습니다.'} />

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
  </section>
}

function LaunchButton({ enabled, reason }: { enabled: boolean; reason: string }) {
  const [launched, setLaunched] = useState(false)
  return <div className={s.launch}>
    <button type="button" className={s.launchButton} disabled={!enabled} aria-describedby="rec-launch-reason"
      onClick={() => { window.location.href = 'rec-obs://launch'; setLaunched(true) }}>Launch</button>
    <p id="rec-launch-reason">{reason}</p>
    {launched && <p role="status" className={s.hint}>CMD 창이 열리면 실행된 것입니다. 창을 닫으면 서버가 종료됩니다. 아무 일도 없으면 설치 명령을 다시 실행하세요.</p>}
  </div>
}

