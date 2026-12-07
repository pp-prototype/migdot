import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from 'react'
import { useSearchParams } from 'react-router-dom'
import { applyFilter, chipsFor, kindCounts, parseFilter, TAB_LABEL, TABS, writeFilter, type Filter } from './filters'
import type { MapApi } from './kakao'
import { draftFromKakao, type KakaoPlaceDoc } from './kakao-place'
import KindIcon from './KindIcon'
import MapView, { type Pin } from './MapView'
import { KIND_LABEL, KINDS, type Place } from './model'
import PlaceDetail from './PlaceDetail'
import { photoQuery, savedPhoto } from './photos'
import Thumb from './Thumb'
import { useCardPhoto } from './useCardPhoto'
import SearchPanel from './SearchPanel'
import { Icon } from '../../shared/Icon'
import { useGalpi } from './store'
import styles from './galpi.module.css'

export default function HomeView() {
  const { maps, data } = useGalpi()
  const [params, setParams] = useSearchParams()
  const filter = parseFilter(params)
  const openId = params.get('place')
  const searching = params.get('mode') === 'search'
  const [results, setResults] = useState<KakaoPlaceDoc[]>([])
  const [focusedResult, setFocusedResult] = useState<string | null>(null)
  const mapApi = useRef<MapApi | null>(null)
  const layout = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  // The map and panel fill the rest of the viewport; only the panel's list scrolls.
  useLayoutEffect(() => {
    const measure = () => { if (layout.current) setTop(Math.round(layout.current.getBoundingClientRect().top + window.scrollY)) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const ctx = useMemo(() => ({ members: data.members, tags: data.tags, placeTags: data.placeTags }), [data])
  const shown = useMemo(() => applyFilter(data.places, filter, ctx), [data.places, filter, ctx])
  const chips = useMemo(() => chipsFor(data.places, filter, ctx), [data.places, filter, ctx])
  const counts = useMemo(() => kindCounts(data.places), [data.places])
  const open = openId ? data.places.find(place => place.id === openId) ?? null : null

  const update = (patch: Partial<Filter>) => setParams(writeFilter(params, { ...filter, ...patch }), { replace: true })
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }
  const openPlace = (id: string | null) => {
    const next = new URLSearchParams(params)
    next.delete('mode')
    if (id) next.set('place', id)
    else next.delete('place')
    setParams(next)
  }

  const pins = useMemo<Pin[]>(() => {
    const saved = shown.map(place => ({ id: place.id, name: place.name, kind: place.kind, lat: place.lat, lng: place.lng }))
    if (!searching) return saved
    const savedKakao = new Set(data.places.map(place => place.kakaoPlaceId).filter(Boolean))
    const ghosts = results.filter(doc => !savedKakao.has(doc.id)).map(doc => {
      const draft = draftFromKakao(doc)
      return { id: `kakao:${doc.id}`, name: doc.place_name, kind: draft.kind, lat: draft.lat, lng: draft.lng, ghost: true }
    }).filter(pin => Number.isFinite(pin.lat) && Number.isFinite(pin.lng))
    return [...saved, ...ghosts]
  }, [shown, searching, results, data.places])

  const fitKey = searching ? `search:${results.map(doc => doc.id).join(',')}` : `${filter.kind}|${filter.tab}|${filter.chip}|${filter.q}|${data.space.id}`
  const selectPin = (id: string) => {
    if (id.startsWith('kakao:')) setFocusedResult(id.slice(6))
    else openPlace(id)
  }
  const selectedPin = searching && focusedResult ? `kakao:${focusedResult}` : openId

  return <div ref={layout} className={styles.layout} style={{ '--layout-top': `${top}px` } as CSSProperties}>
    <div className={styles.mapColumn}>
      <MapView maps={maps} pins={pins} selectedId={selectedPin} onSelect={selectPin} fitKey={fitKey} apiRef={mapApi} />
    </div>
    <div className={styles.panel}>
      {searching
        ? <div key="search" className={styles.panelBody}><SearchPanel mapApi={mapApi} results={results} onResults={setResults} focusedId={focusedResult} onFocus={setFocusedResult}
          onOpenPlace={openPlace} onClose={() => { setResults([]); setFocusedResult(null); setParam('mode', null) }} /></div>
        : open
          ? <div key={open.id} className={styles.panelBody}><PlaceDetail place={open} onClose={() => openPlace(null)} /></div>
          : <>
            <div className={styles.panelTop}>
            <div className={styles.kindBar} role="radiogroup" aria-label="갈래">
              {(['all', ...KINDS] as const).map(kind => <button key={kind} type="button" role="radio" aria-checked={filter.kind === kind}
                className={`${styles.kindButton} ${filter.kind === kind ? styles.kindButtonOn : ''}`}
                onClick={() => update({ kind, chip: null })}>
                {kind !== 'all' && <KindIcon kind={kind} size={40} className={styles.kindArt} />}
                <span>{kind === 'all' ? '전체' : KIND_LABEL[kind]}</span><b>{counts[kind]}</b>
              </button>)}
            </div>
            <div className={styles.toolbar}>
              <input type="search" value={filter.q} onChange={event => update({ q: event.target.value })} placeholder="꽂아 둔 갈피에서 찾기" aria-label="갈피 검색" />
              <button type="button" className={styles.primary} onClick={() => setParam('mode', 'search')}><Icon name="plus" />갈피 꽂기</button>
            </div>
            <div className={styles.tabBar} role="tablist" aria-label="나눠 보기">
              {TABS.map(tab => <button key={tab} type="button" role="tab" aria-selected={filter.tab === tab}
                className={filter.tab === tab ? styles.tabOn : ''} onClick={() => update({ tab, chip: null })}>{TAB_LABEL[tab]}</button>)}
            </div>
            <div className={styles.chips} aria-label={`${TAB_LABEL[filter.tab]} 칩`}>
              <button type="button" aria-pressed={!filter.chip} className={!filter.chip ? styles.chipOn : styles.chip} onClick={() => update({ chip: null })}>모두</button>
              {chips.map(chip => <button key={chip.id} type="button" aria-pressed={filter.chip === chip.id}
                className={`${filter.chip === chip.id ? styles.chipOn : styles.chip} ${chip.level === 2 ? styles.chipSub : ''}`}
                onClick={() => update({ chip: filter.chip === chip.id ? null : chip.id })}>{chip.label} <small>{chip.count}</small></button>)}
              {!chips.length && <span className={styles.muted}>{filter.tab === 'person' ? '아직 멤버나 함께 간 사람 태그가 없어요' : '갈피를 꽂으면 여기에 나눠 볼 칩이 생겨요'}</span>}
            </div>
            </div>
            <div key="list" className={styles.panelBody}>
              <PlaceList places={shown} total={data.places.length} onOpen={openPlace} onSearch={() => setParam('mode', 'search')} />
            </div>
          </>}
    </div>
  </div>
}

function PlaceList({ places, total, onOpen, onSearch }: { places: Place[]; total: number; onOpen: (id: string) => void; onSearch: () => void }) {
  if (!total) return <div className={styles.empty}>
    <p>아직 꽂아 둔 갈피가 없어요</p>
    <button type="button" className={styles.primary} onClick={onSearch}>첫 갈피 꽂으러 가기</button>
  </div>
  if (!places.length) return <p className={styles.empty}>조건에 맞는 갈피가 없어요</p>
  return <>
    <p className={styles.count} role="status">갈피 {places.length}곳</p>
    <ul className={styles.list} aria-label="갈피 목록">
      {places.map(place => <PlaceCard key={place.id} place={place} onOpen={onOpen} />)}
    </ul>
  </>
}

function PlaceCard({ place, onOpen }: { place: Place; onOpen: (id: string) => void }) {
  const { ref, photo } = useCardPhoto(savedPhoto(place), photoQuery(place))
  return <li ref={ref as Ref<HTMLLIElement>}>
    <button type="button" className={styles.card} onClick={() => onOpen(place.id)}>
      <Thumb photo={photo} kind={place.kind} className={styles.cardThumb} />
      <span className={styles.cardText}>
        <span className={styles.cardTitle}>{place.name}</span>
        <span className={styles.cardMeta}>{[KIND_LABEL[place.kind], place.regionSigungu || place.regionSido].filter(Boolean).join(' · ')}</span>
      </span>
    </button>
  </li>
}
