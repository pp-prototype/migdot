import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../shared/auth/context'
import { Fitting, ItemPreview } from './Fitting'
import ItemEditor from './ItemEditor'
import OutfitBoard from './OutfitBoard'
import { sampleItems } from './samples'
import {
  categories, dateAtLocation, description, feelings, getWeather, outfitName, readWardrobe, slots,
  type Category, type Item, type Outfit, type Profile, type Wardrobe, type Wear, type Weather,
} from './wardrobe'
import s from './wear.module.css'

function Modal({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return <dialog ref={ref} className={s.dialog} aria-label={label} onCancel={event => {
    event.preventDefault()
    onClose()
  }}>{children}</dialog>
}

function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const multiple = Children.count(children) > 1
  function move(direction: number) {
    const element = track.current
    if (!element) return
    const step = (element.firstElementChild?.getBoundingClientRect().width ?? element.clientWidth) + 10
    element.scrollBy({ left: direction * step })
  }
  return <>
    <div ref={track} className={s.track} data-multiple={multiple} tabIndex={multiple ? 0 : undefined} role="region" aria-label={label}>{children}</div>
    {multiple && <div className={s.sliderControls}>
      <button type="button" aria-label={`${label} 이전`} onClick={() => move(-1)}>←</button>
      <button type="button" aria-label={`${label} 다음`} onClick={() => move(1)}>→</button>
    </div>}
  </>
}

function Review({ wear, onSave, onDelete, onClose }: {
  wear: Wear
  onSave: (wear: Wear) => boolean
  onDelete?: () => boolean
  onClose: () => void
}) {
  const [feel, setFeel] = useState(wear.feel)
  const [note, setNote] = useState(wear.note)
  const [error, setError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  return <form className={s.form} onSubmit={event => {
    event.preventDefault()
    if (!onSave({ ...wear, feel, note: note.trim() })) setError(true)
  }}>
    <h2>착용 기록</h2>
    <p>{wear.date} · {outfitName(wear.outfit)}</p>
    <p>{wear.weather ? `${description(wear.weather.code)} · 체감 ${wear.weather.feels}°C` : '날씨 정보 없음'}</p>
    <label>실제 온도감<select value={feel} onChange={event => setFeel(event.target.value)}>
      <option value="">선택 안 함</option>
      {feelings.map(value => <option key={value}>{value}</option>)}
    </select></label>
    <label>착용감과 후기<textarea rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>
    {error && <p role="alert">저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.</p>}
    {deleting && <p>이 착용 기록을 삭제할까요?</p>}
    <div className={s.actions}>
      {onDelete && <button type="button" onClick={() => {
        if (!deleting) setDeleting(true)
        else if (!onDelete()) setError(true)
      }}>{deleting ? '삭제 확인' : '기록 삭제'}</button>}
      <button type="button" onClick={onClose}>닫기</button>
      <button className={s.primary} disabled={deleting}>기록 저장</button>
    </div>
  </form>
}

function WeatherSummary({ weather }: { weather: Weather }) {
  return <>{description(weather.code)} {Math.round(weather.temp)}° · 체감 {Math.round(weather.feels)}° · {Math.round(weather.low)}° / {Math.round(weather.high)}° · 강수 {weather.rain}%</>
}

function Workspace({ storageKey }: { storageKey: string }) {
  const [data, setData] = useState(() => readWardrobe(storageKey))
  const [filter, setFilter] = useState<Category | 'all'>('all')
  const category: Category = filter === 'all' ? 'top' : filter
  const [selected, setSelected] = useState<Partial<Record<Category, string>>>({})
  const [relatedId, setRelatedId] = useState<string>()
  const [editor, setEditor] = useState<{ item?: Item }>()
  const [review, setReview] = useState<{ wear: Wear; existing: boolean }>()
  const [profileOpen, setProfileOpen] = useState(false)
  const [showMannequin, setShowMannequin] = useState(false)
  const [weather, setWeather] = useState<Weather | null>(null)
  const [weatherStatus, setWeatherStatus] = useState('')
  const [message, setMessage] = useState('')
  const [returnLink, setReturnLink] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => () => request.current?.abort(), [])

  const outfit: Outfit = {}
  for (const slot of slots) {
    const item = data.items.find(candidate => candidate.category === slot && candidate.id === selected[slot] && candidate.photoEdited)
    if (item) outfit[slot] = item
  }
  const shown = data.items.filter(item => filter === 'all' || item.category === filter)
  const combination = slots.map(slot => outfit[slot]?.id ?? '').join('|')
  const hasSelection = Object.keys(outfit).length > 0
  const activeWeather = weather && clock.getTime() - Date.parse(weather.observedAt) < 60 * 60 * 1000
    && weather.date === dateAtLocation(clock, weather.timezone) ? weather : null
  const itemIds = new Set(data.items.filter(item => item.photoEdited).map(item => item.id))
  const matchingWears = data.wears.filter(wear => !relatedId || slots.some(slot => wear.outfit[slot]?.id === relatedId))
  const distance = (wear: Wear) => activeWeather && wear.weather
    ? Math.abs(activeWeather.feels - wear.weather.feels)
    : Infinity
  const recommended = matchingWears
    .filter(wear => wear.feel === '적당했어요' && distance(wear) <= 5 && Object.values(wear.outfit).every(item => itemIds.has(item.id)))
    .sort((a, b) => distance(a) - distance(b))[0]
  const catalog = recommended ? [recommended, ...matchingWears.filter(wear => wear.id !== recommended.id)] : matchingWears

  function commit(next: Wardrobe) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setData(next)
      return true
    } catch {
      return false
    }
  }

  function loadWeather() {
    if (!navigator.geolocation) {
      setWeatherStatus('이 브라우저에서 위치를 가져올 수 없어요.')
      return
    }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setWeatherStatus('현재 위치의 날씨를 불러오는 중…')
    navigator.geolocation.getCurrentPosition(position => {
      if (controller.signal.aborted) return
      void getWeather(position.coords.latitude, position.coords.longitude, controller.signal)
        .then(result => {
          if (controller.signal.aborted) return
          setClock(new Date())
          setWeather(result)
          setWeatherStatus('')
        })
        .catch(() => {
          if (!controller.signal.aborted) setWeatherStatus('날씨를 불러오지 못했어요. 다시 시도해 주세요.')
        })
    }, error => {
      if (!controller.signal.aborted) {
        setWeatherStatus(error.code === 1 ? '날씨를 보려면 브라우저에서 위치를 허용해 주세요.' : '현재 위치를 가져오지 못했어요.')
      }
    }, { timeout: 10000, maximumAge: 300000 })
  }

  function choose(item: Item) {
    if (!item.photoEdited) {
      setEditor({ item })
      return
    }
    const removing = selected[item.category] === item.id
    setSelected({ ...selected, [item.category]: removing ? undefined : item.id })
    setReturnLink(true)
    setMessage('')
  }

  function apply(wear: Wear) {
    const next: typeof selected = {}
    for (const slot of slots) {
      const snapshot = wear.outfit[slot]
      const item = snapshot && data.items.find(candidate => candidate.id === snapshot.id)
      if (item?.photoEdited) next[item.category] = item.id
    }
    setSelected(next)
    setReturnLink(true)
    const omitted = Object.keys(wear.outfit).length - Object.keys(next).length
    setMessage(omitted ? `착장을 불러왔어요. 현재 옷장에서 함께 입힐 수 없는 옷 ${omitted}개가 빠졌어요.` : '착장을 불러왔어요.')
  }

  function startReview() {
    const snapshot: Outfit = {}
    for (const slot of slots) {
      const item = outfit[slot]
      if (item) snapshot[slot] = { ...item }
    }
    setReview({ existing: false, wear: {
      id: crypto.randomUUID(), date: dateAtLocation(new Date(), activeWeather?.timezone), outfit: snapshot,
      weather: activeWeather, feel: '', note: '',
    } })
  }

  function updateProfile(profile: Profile) {
    if (!commit({ ...data, profile })) setMessage('아바타 설정을 저장하지 못했어요.')
  }

  return <div className={s.workspace}>
    <header className={s.masthead}>
      <h1>Wear &amp; Out<span>웨어 앤 아웃</span></h1>
      <div className={s.weather}>
        <div><strong>오늘의 날씨</strong><p aria-live="polite">
          {weatherStatus || (activeWeather ? <WeatherSummary weather={activeWeather} /> : '현재 위치에서 기온과 체감온도를 확인하세요.')}
        </p></div>
        <button onClick={loadWeather}> {weather ? '새로고침' : '내 위치 날씨'}</button>
        {activeWeather && <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>}
      </div>
    </header>

    <div className={s.workbench}>
      <section className={s.panel} id="wear-fitting" aria-labelledby="wear-fitting-title">
        <div className={s.heading}><h2 id="wear-fitting-title">시뮬레이터</h2>
          <div className={s.actions}>
            <button aria-pressed={showMannequin} onClick={() => setShowMannequin(!showMannequin)}>마네킹 보기</button>
            {showMannequin && <button onClick={() => setProfileOpen(true)}>아바타 설정</button>}
          </div>
        </div>
        {showMannequin ? <div className={s.stage}><Fitting outfit={outfit} profile={data.profile} /></div>
          : <OutfitBoard outfit={outfit} />}
        <p className={s.selection} aria-live="polite">{outfitName(outfit) || '옷장에서 입어 볼 옷을 골라주세요.'}</p>
        {hasSelection && <p className={s.muted}>이 조합 {data.wears.filter(wear => slots.map(slot => wear.outfit[slot]?.id ?? '').join('|') === combination).length}회 착용</p>}
        <button className={s.primary} disabled={!hasSelection} onClick={startReview}>오늘 입었어요</button>
      </section>

      <section className={s.panel} aria-labelledby="wear-wardrobe-title">
        <div className={s.heading}><h2 id="wear-wardrobe-title">옷장</h2><button onClick={() => setEditor({})}>+ 옷 추가</button></div>
        <div className={s.filters} aria-label="옷 카테고리">
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>전체</button>
          {slots.map(slot => <button key={slot} aria-pressed={filter === slot} onClick={() => setFilter(slot)}>{categories[slot].label}</button>)}
        </div>
        {shown.length ? <div className={s.grid}>
          {shown.map(item => {
            const count = data.wears.filter(wear => slots.some(slot => wear.outfit[slot]?.id === item.id)).length
            const outsideRange = activeWeather && ((item.min !== null && activeWeather.feels < item.min) || (item.max !== null && activeWeather.feels > item.max))
            return <article key={item.id} className={s.gridCard}>
              <button className={s.itemButton} aria-pressed={selected[item.category] === item.id} onClick={() => choose(item)}>
                <ItemPreview item={item} />
                <strong>{item.name}</strong>
              </button>
              <p>{[item.id.startsWith('sample-') && '샘플', !item.photoEdited && '사진 필요', filter === 'all' && categories[item.category].label, item.fit, `${count}회 착용`].filter(Boolean).join(' · ')}</p>
              {outsideRange && <p>오늘 체감온도가 설정 범위를 벗어나요.</p>}
              <div className={s.actions}>
                <button onClick={() => setRelatedId(item.id)}>지난 조합</button>
                <button aria-label={`${item.name} 편집`} onClick={() => setEditor({ item })}>편집</button>
              </div>
            </article>
          })}
        </div> : <p className={s.empty}>{filter === 'all' ? '아직 등록한 옷이 없어요. 사진 한 장으로 첫 옷을 추가해 보세요.' : `등록한 ${categories[filter].label}이 아직 없어요.`}</p>}
      </section>

      <section className={s.panel} aria-labelledby="wear-catalog-title">
        <div className={s.heading}><h2 id="wear-catalog-title">카탈로그</h2><span>{catalog.length}건</span></div>
        {relatedId && <div className={s.heading}>
          <p className={s.muted}>{data.items.find(item => item.id === relatedId)?.name}와 입었던 착장</p>
          <button onClick={() => setRelatedId(undefined)}>전체</button>
        </div>}
        {catalog.length ? <Carousel key={relatedId ?? 'all'} label="착장 카탈로그">
          {catalog.map(wear => <article key={wear.id} className={s.catalogCard}>
            <div className={s.catalogBoard}><OutfitBoard outfit={Object.fromEntries(Object.entries(wear.outfit).map(([slot, item]) => {
              const photo = item.photo || data.items.find(current => current.id === item.id)?.photo || ''
              const sample = sampleItems.find(candidate => candidate.id === item.id && candidate.photo === photo)
              return [slot, { ...item, photo, boardPhoto: item.boardPhoto ?? sample?.boardPhoto }]
            }))} /></div>
            <strong>{outfitName(wear.outfit)}</strong>
            <p>{wear.date}{wear.weather && ` · 체감 ${Math.round(wear.weather.feels)}°`}</p>
            {wear.id === recommended?.id && <p className={s.recommend}>비슷한 날씨에 편했던 조합</p>}
            {wear.feel && <p>{wear.feel}</p>}
            {wear.note && <p>{wear.note}</p>}
            <div className={s.actions}>
              <button onClick={() => apply(wear)}>입혀보기</button>
              <button onClick={() => setReview({ wear, existing: true })}>기록 편집</button>
            </div>
          </article>)}
        </Carousel> : <p className={s.empty}>{relatedId ? '이 옷을 입은 기록이 아직 없어요.' : '착용을 기록하면 여기에 지난 조합이 쌓여요.'}</p>}
        {returnLink && <a className={s.returnLink} href="#wear-fitting" onClick={() => setReturnLink(false)}>착장 보기 ↑</a>}
      </section>
    </div>
    {message && <p className={s.status} role="status">{message}</p>}

    {editor && <Modal label={editor.item ? '옷 편집' : '옷 추가'} onClose={() => setEditor(undefined)}>
      <ItemEditor item={editor.item} category={category} outfit={outfit} profile={data.profile} onClose={() => setEditor(undefined)} onSave={item => {
        const items = editor.item ? data.items.map(current => current.id === item.id ? item : current) : [...data.items, item]
        if (!commit({ ...data, items })) return false
        if (editor.item && editor.item.category !== item.category && selected[editor.item.category] === item.id) {
          setSelected({ ...selected, [editor.item.category]: undefined, [item.category]: item.id })
        }
        if (filter !== 'all') setFilter(item.category)
        setEditor(undefined)
        return true
      }} onDelete={id => {
        if (!commit({ ...data, items: data.items.filter(item => item.id !== id) })) return false
        setSelected(Object.fromEntries(Object.entries(selected).filter(([, selectedId]) => selectedId !== id)))
        if (relatedId === id) setRelatedId(undefined)
        setEditor(undefined)
        return true
      }} />
    </Modal>}

    {review && <Modal label="착용 기록" onClose={() => setReview(undefined)}>
      <Review wear={review.wear} onClose={() => setReview(undefined)}
        onDelete={review.existing ? () => {
          if (!commit({ ...data, wears: data.wears.filter(wear => wear.id !== review.wear.id) })) return false
          setReview(undefined)
          setMessage('착용 기록을 삭제했어요.')
          return true
        } : undefined}
        onSave={wear => {
          const wears = review.existing ? data.wears.map(current => current.id === wear.id ? wear : current) : [wear, ...data.wears]
          if (!commit({ ...data, wears })) return false
          setReview(undefined)
          setRelatedId(undefined)
          setMessage('착용 기록을 저장했어요.')
          return true
        }} />
    </Modal>}

    {profileOpen && <Modal label="아바타 설정" onClose={() => setProfileOpen(false)}>
      <div className={s.form}>
        <h2>아바타 설정</h2>
        <div className={s.catalogStage}><Fitting outfit={outfit} profile={data.profile} /></div>
        <label>체형<select value={data.profile.shape} onChange={event => updateProfile({ ...data.profile, shape: event.target.value as Profile['shape'] })}>
          <option value="straight">균형형</option><option value="soft">둥근형</option><option value="broad">넓은 어깨</option>
        </select></label>
        <label>얼굴 실루엣<select value={data.profile.face} onChange={event => updateProfile({ ...data.profile, face: event.target.value as Profile['face'] })}>
          <option value="oval">타원형</option><option value="round">둥근형</option>
        </select></label>
        <button className={s.primary} onClick={() => setProfileOpen(false)}>완료</button>
      </div>
    </Modal>}
  </div>
}

export default function WearPage() {
  const { user } = useAuth()
  const storageKey = `migdot:wear-and-out:v1:${user?.id ?? 'preview'}`
  return <Workspace key={storageKey} storageKey={storageKey} />
}
