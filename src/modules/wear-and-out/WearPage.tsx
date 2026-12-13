import { Children, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../shared/auth/context'
import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { Fitting, ItemPreview } from './Fitting'
import ItemEditor from './ItemEditor'
import OutfitBoard from './OutfitBoard'
import { PhotoSource } from './photoSource'
import { fitDiff } from './fit'
import { isWish, newOutfits, shopLink, similarOwned, sortWishes, won, type WishSort } from './wishlist'
import { cloudPhoto, cloudStore, localStore, photoRefs, signedFor, WardrobeConflict, type WardrobeStore } from './store'
import { basicItems } from './basics'
import { sampleItems } from './samples'
import {
  ago, categories, comboKey, dateAtLocation, daysSince, description, feelings, getWeather, outfitName, recentDays, slotCategory, slotLabel, slots, wearIds, wearSlots,
  type Category, type Item, type Outfit, priorities, type Preset, type Profile, type Selection, type Wardrobe, type Wear, type Weather,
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
  onSave: (wear: Wear) => Promise<boolean>
  onDelete?: () => Promise<boolean>
  onClose: () => void
}) {
  const [feel, setFeel] = useState(wear.feel)
  const [note, setNote] = useState(wear.note)
  const [error, setError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  async function run(action: () => Promise<boolean>) {
    setBusy(true)
    const done = await action()
    setBusy(false)
    if (!done) setError(true)
  }
  return <form className={s.form} onSubmit={event => {
    event.preventDefault()
    void run(() => onSave({ ...wear, feel, note: note.trim() }))
  }}>
    <h2>착용 기록</h2>
    <p>{wear.date} · {outfitName(wear.outfit)}</p>
    <p>{wear.weather ? `${description(wear.weather.code)} · 체감 ${wear.weather.feels}°C` : '날씨 정보 없음'}</p>
    <label>실제 온도감<select value={feel} onChange={event => setFeel(event.target.value)}>
      <option value="">선택 안 함</option>
      {feelings.map(value => <option key={value}>{value}</option>)}
    </select></label>
    <label>착용감과 후기<textarea rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></label>
    {error && <p role="alert">저장하지 못했습니다. 연결이나 저장 공간을 확인해 주세요.</p>}
    {deleting && <p>이 착용 기록을 삭제할까요?</p>}
    <div className={s.actions}>
      {onDelete && <button type="button" onClick={() => {
        if (!deleting) setDeleting(true)
        else void run(onDelete)
      }} disabled={busy}>{deleting ? '삭제 확인' : '기록 삭제'}</button>}
      <button type="button" onClick={onClose}>닫기</button>
      <button className={s.primary} disabled={deleting || busy}>기록 저장</button>
    </div>
  </form>
}

function WeatherSummary({ weather }: { weather: Weather }) {
  return <>{description(weather.code)} {Math.round(weather.temp)}° · 체감 {Math.round(weather.feels)}° · {Math.round(weather.low)}° / {Math.round(weather.high)}° · 강수 {weather.rain}%</>
}

function PresetCard({ preset, items, lastWorn, onApply, onDelete }: {
  preset: Preset
  items: Item[]
  lastWorn?: string
  onApply: () => void
  onDelete: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  const outfit: Outfit = {}
  for (const slot of wearSlots) {
    const item = items.find(candidate => candidate.id === preset.outfit[slot])
    if (item) outfit[slot] = item
  }
  const missing = Object.keys(preset.outfit).length - Object.keys(outfit).length
  return <article className={s.catalogCard}>
    <div className={s.catalogBoard}><OutfitBoard outfit={outfit} /></div>
    <strong>{outfitName(outfit) || '옷장에서 삭제된 조합'}</strong>
    <p>{lastWorn ? `마지막 착용 ${lastWorn}` : '아직 입지 않은 조합'}</p>
    {missing > 0 && <p>옷장에서 삭제된 옷 {missing}개</p>}
    <div className={s.actions}>
      <button onClick={onApply}>입혀보기</button>
      <button onClick={() => deleting ? onDelete() : setDeleting(true)}>{deleting ? '삭제 확인' : '삭제'}</button>
    </div>
  </article>
}

// Re-sign cloud photos well before their signed URLs run out.
const resignAfter = signedFor * 1000 / 2

function Workspace({ store, initial }: { store: WardrobeStore; initial: Wardrobe }) {
  const [data, setData] = useState(initial)
  const latest = useRef(initial)
  const saving = useRef<Promise<unknown>>(Promise.resolve())
  const [photoUrls, setPhotoUrls] = useState<{ urls: Record<string, string>; at: number }>({ urls: {}, at: 0 })
  const resolving = useRef(new Set<string>())
  const [filter, setFilter] = useState<Category | 'all'>('all')
  const category: Category = filter === 'all' ? 'top' : filter
  const [selected, setSelected] = useState<Selection>({})
  const [sort, setSort] = useState<'default' | 'rest'>('default')
  const [shelf, setShelf] = useState<'owned' | 'wish'>('owned')
  const [wishSort, setWishSort] = useState<WishSort>('priority')
  const [view, setView] = useState<'presets' | 'wears'>(() => initial.presets.length ? 'presets' : 'wears')
  const catalogRef = useRef<HTMLElement>(null)
  const [relatedId, setRelatedId] = useState<string>()
  const [editor, setEditor] = useState<{ item?: Item }>()
  const [review, setReview] = useState<{ wear: Wear; existing: boolean }>()
  // The avatar being adjusted; saved once when the dialog closes, not on every slider step.
  const [profileDraft, setProfileDraft] = useState<Profile>()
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

  useEffect(() => {
    const stale = clock.getTime() - photoUrls.at > resignAfter
    const wanted = [...photoRefs(data)].filter(ref => (stale || !photoUrls.urls[ref]) && !resolving.current.has(ref))
    if (!wanted.length) return
    wanted.forEach(ref => resolving.current.add(ref))
    const at = Date.now()
    void store.resolve(wanted).then(urls => {
      setPhotoUrls(current => ({ urls: { ...current.urls, ...urls }, at: stale || !current.at ? at : current.at }))
    }).catch(() => undefined).finally(() => wanted.forEach(ref => resolving.current.delete(ref)))
  }, [data, clock, photoUrls, store])
  const photoSource = useCallback((photo: string) => photo.startsWith(cloudPhoto) ? photoUrls.urls[photo] : photo, [photoUrls])

  const outfit: Outfit = {}
  for (const slot of wearSlots) {
    const item = data.items.find(candidate => candidate.category === slotCategory(slot) && candidate.id === selected[slot] && candidate.photoEdited)
    if (item) outfit[slot] = item
  }
  const combination = comboKey(Object.fromEntries(wearSlots.flatMap(slot => outfit[slot] ? [[slot, outfit[slot]!.id]] : [])))
  const hasSelection = Object.keys(outfit).length > 0
  const plannedInOutfit = wearSlots.flatMap(slot => outfit[slot]?.status === 'planned' ? [outfit[slot]!.name] : [])
  const activeWeather = weather && clock.getTime() - Date.parse(weather.observedAt) < 60 * 60 * 1000
    && weather.date === dateAtLocation(clock, weather.timezone) ? weather : null
  const today = dateAtLocation(clock, activeWeather?.timezone)
  const itemLastWorn = new Map<string, string>()
  const comboLastWorn = new Map<string, string>()
  const comboCount = new Map<string, number>()
  for (const wear of data.wears) {
    const key = comboKey(wearIds(wear))
    comboCount.set(key, (comboCount.get(key) ?? 0) + 1)
    if (wear.date > (comboLastWorn.get(key) ?? '')) comboLastWorn.set(key, wear.date)
    for (const item of Object.values(wear.outfit)) {
      if (wear.date > (itemLastWorn.get(item.id) ?? '')) itemLastWorn.set(item.id, wear.date)
    }
  }
  const lastCombo = comboLastWorn.get(combination)
  const recentCombo = lastCombo !== undefined && daysSince(lastCombo, today) < recentDays
  const savedPreset = data.presets.some(preset => comboKey(preset.outfit) === combination)
  const wishes = data.items.filter(isWish)
  const ownedCount = data.items.length - wishes.length
  const priced = wishes.filter(item => item.price != null)
  const filtered = data.items.filter(item => (shelf === 'wish') === isWish(item) && (filter === 'all' || item.category === filter))
  const shown = shelf === 'wish' ? sortWishes(filtered, wishSort)
    : sort === 'default' ? filtered : [...filtered].sort((a, b) => (itemLastWorn.get(a.id) ?? '').localeCompare(itemLastWorn.get(b.id) ?? ''))
  // Other wishes of the same kind, to swap in place of a wish being tried on.
  const candidates = wearSlots.flatMap(slot => {
    const current = outfit[slot]
    if (!current || !isWish(current)) return []
    const items = wishes.filter(item => item.photoEdited && item.category === current.category && item.id !== current.id && !Object.values(selected).includes(item.id))
    return items.length ? [{ slot, items }] : []
  })
  const presets = data.presets.filter(preset => !relatedId || Object.values(preset.outfit).includes(relatedId))
  const itemIds = new Set(data.items.filter(item => item.photoEdited).map(item => item.id))
  const matchingWears = data.wears.filter(wear => !relatedId || wearSlots.some(slot => wear.outfit[slot]?.id === relatedId))
  const distance = (wear: Wear) => activeWeather && wear.weather
    ? Math.abs(activeWeather.feels - wear.weather.feels)
    : Infinity
  const recommended = matchingWears
    .filter(wear => wear.feel === '적당했어요' && distance(wear) <= 5 && Object.values(wear.outfit).every(item => itemIds.has(item.id)))
    .sort((a, b) => distance(a) - distance(b))[0]
  const catalog = recommended ? [recommended, ...matchingWears.filter(wear => wear.id !== recommended.id)] : matchingWears

  /** Saves in order, each change built on the last saved wardrobe. Photos nothing uses anymore are removed afterwards. */
  function commit(change: (current: Wardrobe) => Wardrobe) {
    const run = saving.current.then(async () => {
      const before = latest.current
      const next = change(before)
      try {
        await store.save(next)
      } catch (error) {
        setMessage(error instanceof WardrobeConflict
          ? '다른 기기나 탭에서 옷장이 바뀌었어요. 새로고침한 뒤 다시 저장해 주세요.'
          : '저장하지 못했어요. 연결이나 저장 공간을 확인해 주세요.')
        return false
      }
      latest.current = next
      setData(next)
      const kept = photoRefs(next)
      const unused = [...photoRefs(before)].filter(ref => !kept.has(ref))
      if (unused.length) void store.removePhotos(unused).catch(() => undefined)
      return true
    })
    saving.current = run
    return run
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
    if (selected.inner === item.id) {
      setSelected({ ...selected, inner: undefined })
    } else {
      const removing = selected[item.category] === item.id
      setSelected({ ...selected, [item.category]: removing ? undefined : item.id })
    }
    setReturnLink(true)
    setMessage('')
  }

  function wearInner(item: Item) {
    const removing = selected.inner === item.id
    setSelected({ ...selected, inner: removing ? undefined : item.id, top: selected.top === item.id ? undefined : selected.top })
    setReturnLink(true)
    setMessage('')
  }

  function apply(ids: Selection) {
    const next: Selection = {}
    for (const slot of wearSlots) {
      const item = data.items.find(candidate => candidate.id === ids[slot])
      if (item?.photoEdited && item.category === slotCategory(slot)) next[slot] = item.id
    }
    setSelected(next)
    setReturnLink(true)
    const omitted = Object.keys(ids).length - Object.keys(next).length
    setMessage(omitted ? `착장을 불러왔어요. 현재 옷장에서 함께 입힐 수 없는 옷 ${omitted}개가 빠졌어요.` : '착장을 불러왔어요.')
  }

  async function savePreset() {
    const preset: Preset = { id: randomId(), outfit: Object.fromEntries(wearSlots.flatMap(slot => outfit[slot] ? [[slot, outfit[slot]!.id]] : [])), createdAt: new Date().toISOString() }
    if (!await commit(current => ({ ...current, presets: [preset, ...current.presets] }))) return
    setView('presets')
    setMessage('조합을 저장했어요.')
  }

  const referenceOf = (category: Category) => {
    const id = data.references?.[category]
    return data.items.find(item => item.id === id && item.category === category)
  }

  function swap(slot: keyof Selection, id: string) {
    setSelected({ ...selected, [slot]: id })
    setMessage('')
  }

  async function purchase(item: Item) {
    const day = dateAtLocation(new Date(), activeWeather?.timezone)
    const done = await commit(current => ({
      ...current,
      items: current.items.map(other => other.id === item.id
        ? { ...other, status: 'owned' as const, purchasedAt: day, purchasePrice: other.price ?? null } : other),
    }))
    if (done) setMessage(`${item.name} 구매를 기록하고 보유 옷으로 옮겼어요.`)
  }

  function showRelated(id: string) {
    setRelatedId(relatedId === id ? undefined : id)
    catalogRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  function startReview() {
    const snapshot: Outfit = {}
    for (const slot of wearSlots) {
      const item = outfit[slot]
      // The record keeps the item as it was, but not the original photo kept only for re-editing.
      if (item) snapshot[slot] = { ...item, originalPhoto: undefined }
    }
    setReview({ existing: false, wear: {
      id: randomId(), date: dateAtLocation(new Date(), activeWeather?.timezone), outfit: snapshot,
      weather: activeWeather, feel: '', note: '',
    } })
  }

  function closeProfile() {
    const profile = profileDraft
    setProfileDraft(undefined)
    if (profile && JSON.stringify(profile) !== JSON.stringify(data.profile)) void commit(current => ({ ...current, profile }))
  }

  return <PhotoSource.Provider value={photoSource}><div className={s.workspace}>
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
            {showMannequin && <button onClick={() => setProfileDraft(data.profile)}>아바타 설정</button>}
          </div>
        </div>
        {showMannequin ? <div className={s.stage}><Fitting outfit={outfit} profile={data.profile} /></div>
          : <OutfitBoard outfit={outfit} />}
        <p className={s.selection} aria-live="polite">{outfitName(outfit) || '옷장에서 입어 볼 옷을 골라주세요.'}</p>
        {hasSelection && <p className={s.muted}>{lastCombo ? `이 조합 ${comboCount.get(combination)}회 착용 · 마지막 ${ago(daysSince(lastCombo, today))}` : '아직 입은 적 없는 조합이에요.'}</p>}
        {hasSelection && recentCombo && <p className={s.warning}>최근 {recentDays}일 안에 입은 조합이에요. 한두 벌을 바꿔 보세요.</p>}
        <div className={s.actions}>
          <button disabled={!hasSelection || savedPreset} onClick={() => void savePreset()}>{savedPreset ? '저장한 조합' : '조합 저장'}</button>
          <button className={s.primary} disabled={!hasSelection || plannedInOutfit.length > 0} onClick={startReview}>오늘 입었어요</button>
        </div>
        {candidates.map(({ slot, items }) => <div key={slot} className={s.candidates} role="group" aria-label={`${slotLabel(slot)} 위시 후보 바꿔 입기`}>
          <span>{slotLabel(slot)} 후보</span>
          {items.map(item => <button key={item.id} onClick={() => swap(slot, item.id)}>{item.name}</button>)}
        </div>)}
        {plannedInOutfit.length > 0 && <p className={s.muted}>위시리스트의 옷이 있어 입은 기록은 남길 수 없어요({plannedInOutfit.join(', ')}). 사면 위시리스트에서 "샀어요"를 눌러 주세요.</p>}
      </section>

      <section className={s.panel} aria-labelledby="wear-wardrobe-title">
        <div className={s.heading}><h2 id="wear-wardrobe-title">옷장</h2>
          <button onClick={() => setEditor({})}>{shelf === 'wish' ? '+ 위시 추가' : '+ 옷 추가'}</button></div>
        <div className={s.shelves} aria-label="옷장 보기">
          <button aria-pressed={shelf === 'owned'} onClick={() => setShelf('owned')}>보유 옷 {ownedCount}</button>
          <button aria-pressed={shelf === 'wish'} onClick={() => setShelf('wish')}>위시리스트 {wishes.length}</button>
        </div>
        <div className={s.filters} aria-label="옷 카테고리">
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>전체</button>
          {slots.map(slot => <button key={slot} aria-pressed={filter === slot} onClick={() => setFilter(slot)}>{categories[slot].label}</button>)}
        </div>
        {!data.basicsOffered && <div className={s.offer}>
          <p>기본 옷장 계획의 {basicItems.length}벌(보유 {basicItems.filter(item => item.status === 'owned').length}벌 · 구매 예정 {basicItems.filter(item => item.status === 'planned').length}벌)을 일러스트로 옷장에 넣을 수 있어요.</p>
          <div className={s.actions}>
            <button onClick={() => void commit(current => {
              const ids = new Set(current.items.map(item => item.id))
              return { ...current, basicsOffered: true, items: [...current.items, ...basicItems.filter(item => !ids.has(item.id))] }
            })}>기본 옷장 불러오기</button>
            <button onClick={() => void commit(current => ({ ...current, basicsOffered: true }))}>괜찮아요</button>
          </div>
        </div>}
        {shelf === 'wish' ? <div className={s.wishBar}>
          <label className={s.sort}>정렬<select value={wishSort} onChange={event => setWishSort(event.target.value as WishSort)}>
            <option value="priority">우선순위순</option>
            <option value="added">담은 순</option>
            <option value="price">가격 낮은 순</option>
          </select></label>
          {priced.length > 0 && <p className={s.muted}>합계 {won(priced.reduce((sum, item) => sum + item.price!, 0))}{priced.length < wishes.length && ` (가격 입력한 ${priced.length}벌)`}</p>}
        </div> : <label className={s.sort}>정렬<select value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
          <option value="default">등록순</option>
          <option value="rest">오래 안 입은 순</option>
        </select></label>}
        {shown.length ? <div className={s.grid}>
          {shown.map(item => {
            if (shelf === 'wish') {
              const outfits = newOutfits(item, data.items)
              const similar = similarOwned(item, data.items)
              const reference = referenceOf(item.category)
              const size = reference && reference.id !== item.id ? fitDiff(item, reference) : undefined
              const link = item.shopUrl && shopLink(item.shopUrl)
              return <article key={item.id} className={s.gridCard} data-wish>
                <button className={s.itemButton} aria-pressed={selected[item.category] === item.id || selected.inner === item.id} onClick={() => choose(item)}>
                  <ItemPreview item={item} />
                  <strong>{item.name}</strong>
                </button>
                <p>{[priorities[item.priority ?? 'normal'], item.price != null && won(item.price), filter === 'all' && categories[item.category].label, !item.photoEdited && '사진 필요'].filter(Boolean).join(' · ')}</p>
                <p className={s.insight}>{outfits ? `보유 옷과 조합 ${outfits}개` : '함께 입을 보유 옷이 아직 없어요'}</p>
                {similar && <p className={s.insight} data-similar>비슷한 색 보유: {similar.name}</p>}
                {size && <p className={s.insight}>기준 옷 대비 {size}</p>}
                {item.memo && <p>{item.memo}</p>}
                {link && <a className={s.shopLink} href={link} target="_blank" rel="noreferrer noopener">상품 페이지</a>}
                <div className={s.actions}>
                  <button aria-label={`${item.name} 샀어요`} onClick={() => void purchase(item)}>샀어요</button>
                  <button aria-label={`${item.name} 편집`} onClick={() => setEditor({ item })}>편집</button>
                </div>
              </article>
            }
            const count = data.wears.filter(wear => wearSlots.some(slot => wear.outfit[slot]?.id === item.id)).length
            const last = itemLastWorn.get(item.id)
            const outsideRange = activeWeather && ((item.min !== null && activeWeather.feels < item.min) || (item.max !== null && activeWeather.feels > item.max))
            return <article key={item.id} className={s.gridCard}>
              <button className={s.itemButton} aria-pressed={selected[item.category] === item.id || selected.inner === item.id} onClick={() => choose(item)}>
                <ItemPreview item={item} />
                <strong>{item.name}</strong>
              </button>
              <p>{[item.id.startsWith('sample-') && '샘플', item.status === 'planned' && '구매 예정', !item.photoEdited && '사진 필요', filter === 'all' && categories[item.category].label, item.fit, last ? `${count}회 · ${ago(daysSince(last, today))}` : '아직 안 입음'].filter(Boolean).join(' · ')}</p>
              {outsideRange && <p>오늘 체감온도가 설정 범위를 벗어나요.</p>}
              <div className={s.actions}>
                {item.category === 'top' && item.photoEdited && <button aria-pressed={selected.inner === item.id} aria-label={`${item.name} 이너로 입기`} onClick={() => wearInner(item)}>이너로</button>}
                <button aria-pressed={relatedId === item.id} onClick={() => showRelated(item.id)}>지난 조합</button>
                <button aria-label={`${item.name} 편집`} onClick={() => setEditor({ item })}>편집</button>
              </div>
            </article>
          })}
        </div> : <p className={s.empty}>{shelf === 'wish'
          ? filter === 'all' ? '사고 싶은 옷을 담아 보세요. 보유한 옷과 함께 입혀 보고, 몇 가지 조합이 생기는지 알려 드려요.' : `위시리스트에 ${categories[filter].label}이 없어요.`
          : filter === 'all' ? '아직 등록한 옷이 없어요. 사진 한 장으로 첫 옷을 추가해 보세요.' : `등록한 ${categories[filter].label}이 아직 없어요.`}</p>}
      </section>

      <section ref={catalogRef} className={s.panel} aria-labelledby="wear-catalog-title">
        <div className={s.heading}><h2 id="wear-catalog-title">카탈로그</h2></div>
        <div className={s.filters} aria-label="카탈로그 보기">
          <button aria-pressed={view === 'presets'} onClick={() => setView('presets')}>저장한 조합 {presets.length}</button>
          <button aria-pressed={view === 'wears'} onClick={() => setView('wears')}>착용 기록 {catalog.length}</button>
        </div>
        {relatedId && <div className={`${s.heading} ${s.related}`}>
          <p><strong>{data.items.find(item => item.id === relatedId)?.name}</strong>이 들어간 조합만 보는 중</p>
          <button onClick={() => setRelatedId(undefined)}>전체 보기</button>
        </div>}
        {view === 'presets' ? presets.length ? <Carousel key={`presets-${relatedId ?? 'all'}`} label="저장한 조합">
          {presets.map(preset => {
            const last = comboLastWorn.get(comboKey(preset.outfit))
            return <PresetCard key={preset.id} preset={preset} items={data.items}
              lastWorn={last && `${last} (${ago(daysSince(last, today))})`}
              onApply={() => apply(preset.outfit)}
              onDelete={() => void commit(current => ({ ...current, presets: current.presets.filter(other => other.id !== preset.id) }))
                .then(done => { if (done) setMessage('저장한 조합을 삭제했어요.') })} />
          })}
        </Carousel> : <p className={s.empty}>{relatedId ? '이 옷이 들어간 저장 조합이 없어요.' : '마음에 드는 조합을 만들고 "조합 저장"을 누르면 여기에 모여요.'}</p>
        : catalog.length ? <Carousel key={`wears-${relatedId ?? 'all'}`} label="착용 기록">
          {catalog.map(wear => <article key={wear.id} className={s.catalogCard}>
            <div className={s.catalogBoard}><OutfitBoard outfit={Object.fromEntries(Object.entries(wear.outfit).map(([slot, item]) => {
              const photo = item.photo || data.items.find(current => current.id === item.id)?.photo || ''
              const sample = sampleItems.find(candidate => candidate.id === item.id && candidate.photo === photo)
              return [slot, { ...item, photo, boardPhoto: item.boardPhoto ?? sample?.boardPhoto }]
            }))} /></div>
            <strong>{outfitName(wear.outfit)}</strong>
            <p>{wear.date} ({ago(daysSince(wear.date, today))}){wear.weather && ` · 체감 ${Math.round(wear.weather.feels)}°`}</p>
            {wear.id === recommended?.id && <p className={s.recommend}>비슷한 날씨에 편했던 조합</p>}
            {wear.feel && <p>{wear.feel}</p>}
            {wear.note && <p>{wear.note}</p>}
            <div className={s.actions}>
              <button onClick={() => apply(wearIds(wear))}>입혀보기</button>
              <button onClick={() => setReview({ wear, existing: true })}>기록 편집</button>
            </div>
          </article>)}
        </Carousel> : <p className={s.empty}>{relatedId ? '이 옷을 입은 기록이 아직 없어요.' : '착용을 기록하면 여기에 지난 조합이 쌓여요.'}</p>}
        {returnLink && <a className={s.returnLink} href="#wear-fitting" onClick={() => setReturnLink(false)}>착장 보기 ↑</a>}
      </section>
    </div>
    {message && <p className={s.status} role="status">{message}</p>}

    {editor && <Modal label={editor.item ? '옷 편집' : '옷 추가'} onClose={() => setEditor(undefined)}>
      <ItemEditor item={editor.item} category={category} status={shelf === 'wish' ? 'planned' : 'owned'} outfit={outfit} profile={data.profile} referenceOf={referenceOf} onClose={() => setEditor(undefined)} onSave={async (edited, asReference) => {
        let stored: Awaited<ReturnType<WardrobeStore['storePhotos']>>
        try {
          stored = await store.storePhotos(edited)
        } catch {
          return false
        }
        const item = stored.item
        const saved = await commit(current => {
          const references = { ...current.references }
          if (asReference) references[item.category] = item.id
          // Unticked, or moved to another category: it stops being a reference anywhere else.
          for (const key of slots) if (references[key] === item.id && (!asReference || key !== item.category)) delete references[key]
          return {
            ...current, references,
            items: editor.item ? current.items.map(other => other.id === item.id ? item : other) : [...current.items, item],
          }
        })
        if (!saved) {
          void store.removePhotos(stored.added).catch(() => undefined)
          return false
        }
        if (editor.item && editor.item.category !== item.category && selected[editor.item.category] === item.id) {
          setSelected({ ...selected, [editor.item.category]: undefined, [item.category]: item.id })
        }
        if (item.category !== 'top' && selected.inner === item.id) setSelected(current => ({ ...current, inner: undefined }))
        if (filter !== 'all') setFilter(item.category)
        setShelf(isWish(item) ? 'wish' : 'owned')
        setEditor(undefined)
        return true
      }} onDelete={async id => {
        if (!await commit(current => ({ ...current, items: current.items.filter(item => item.id !== id) }))) return false
        setSelected(Object.fromEntries(Object.entries(selected).filter(([, selectedId]) => selectedId !== id)))
        if (relatedId === id) setRelatedId(undefined)
        setEditor(undefined)
        return true
      }} />
    </Modal>}

    {review && <Modal label="착용 기록" onClose={() => setReview(undefined)}>
      <Review wear={review.wear} onClose={() => setReview(undefined)}
        onDelete={review.existing ? async () => {
          if (!await commit(current => ({ ...current, wears: current.wears.filter(wear => wear.id !== review.wear.id) }))) return false
          setReview(undefined)
          setMessage('착용 기록을 삭제했어요.')
          return true
        } : undefined}
        onSave={async wear => {
          const saved = await commit(current => ({
            ...current,
            wears: review.existing ? current.wears.map(other => other.id === wear.id ? wear : other) : [wear, ...current.wears],
          }))
          if (!saved) return false
          setReview(undefined)
          setRelatedId(undefined)
          setView('wears')
          setMessage('착용 기록을 저장했어요.')
          return true
        }} />
    </Modal>}

    {profileDraft && <Modal label="아바타 설정" onClose={closeProfile}>
      <div className={s.form}>
        <h2>아바타 설정</h2>
        <div className={s.catalogStage}><Fitting outfit={outfit} profile={profileDraft} /></div>
        <label>키 <span className={s.alignmentValue}>{profileDraft.height}cm</span>
          <input type="range" min="150" max="200" step="1" value={profileDraft.height}
            onChange={event => setProfileDraft({ ...profileDraft, height: event.target.valueAsNumber })} /></label>
        <label>어깨너비 <span className={s.alignmentValue}>{profileDraft.shoulder}cm</span>
          <input type="range" min="36" max="56" step=".5" value={profileDraft.shoulder}
            onChange={event => setProfileDraft({ ...profileDraft, shoulder: event.target.valueAsNumber })} /></label>
        <p className={s.muted}>어깨너비는 잘 맞는 상의의 어깨 실측과 같게 두면 옷 실측과 비교하기 쉬워요.</p>
        <label>체형<select value={profileDraft.build} onChange={event => setProfileDraft({ ...profileDraft, build: event.target.value as Profile['build'] })}>
          <option value="slim">마른 체형</option><option value="regular">보통</option><option value="solid">듬직한 체형</option>
        </select></label>
        <button className={s.primary} onClick={closeProfile}>완료</button>
      </div>
    </Modal>}
  </div></PhotoSource.Provider>
}

function Loader({ store }: { store: WardrobeStore }) {
  const [wardrobe, setWardrobe] = useState<Wardrobe>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let canceled = false
    void store.load().then(result => { if (!canceled) setWardrobe(result) })
      .catch(() => { if (!canceled) setFailed(true) })
    return () => { canceled = true }
  }, [store, attempt])
  if (failed) return <div className={s.workspace}>
    <p role="alert">옷장을 불러오지 못했어요.</p>
    <button onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>다시 불러오기</button>
  </div>
  if (!wardrobe) return <div className={s.workspace}><p role="status">옷장을 불러오는 중…</p></div>
  return <Workspace store={store} initial={wardrobe} />
}

export default function WearPage() {
  const { user } = useAuth()
  const owner = user?.id
  const storageKey = `migdot:wear-and-out:v1:${owner ?? 'preview'}`
  // Signed-in accounts keep their wardrobe in Supabase; local preview keeps it in this browser.
  const store = useMemo(() => owner && supabase ? cloudStore(owner, storageKey) : localStore(storageKey), [owner, storageKey])
  return <Loader key={storageKey} store={store} />
}
