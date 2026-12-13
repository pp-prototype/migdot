import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { searchKakao, type MapApi, type SearchScope } from './kakao'
import { categoryDetail, draftFromKakao, type KakaoPlaceDoc } from './kakao-place'
import { KIND_HINT, KIND_LABEL, KINDS, kakaoPlaceUrl, type Kind } from './model'
import PhotoPicker from './PhotoPicker'
import { findPhotos, photoQuery, type Photo } from './photos'
import { searchSamples } from './samples'
import Thumb from './Thumb'
import { Icon } from '../../shared/Icon'
import { useGalpi } from './store'
import styles from './galpi.module.css'

type Props = {
  mapApi: { current: MapApi | null }
  results: KakaoPlaceDoc[]
  onResults: (docs: KakaoPlaceDoc[]) => void
  focusedId: string | null
  onFocus: (kakaoId: string | null) => void
  onOpenPlace: (placeId: string) => void
  onClose: () => void
}

export default function SearchPanel({ mapApi, results, onResults, focusedId, onFocus, onOpenPlace, onClose }: Props) {
  const { backend, maps, current, data, reload } = useGalpi()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope>('near')
  const [page, setPage] = useState(1)
  const [hasNext, setHasNext] = useState(false)
  const [searched, setSearched] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [kindFor, setKindFor] = useState<Record<string, Kind>>({})
  const sample = !maps
  // One photo per result for the list; up to eight for the result being looked at, to pick from.
  const queries = useMemo(() => Object.fromEntries(results.map(doc => [doc.id, photoQuery(draftFromKakao(doc))])), [results])
  const [firstPhotos, setFirstPhotos] = useState<Record<string, Photo[]>>({})
  const [choices, setChoices] = useState<Record<string, Photo[]>>({})
  const [photoError, setPhotoError] = useState('')
  const [picked, setPicked] = useState<Record<string, string>>({})
  useEffect(() => {
    const list = Object.values(queries)
    if (!list.length) return
    let live = true
    void findPhotos(list, 1).then(found => { if (live) { setFirstPhotos(prev => ({ ...prev, ...found })); setPhotoError('') } }, error => { if (live) setPhotoError(error instanceof Error ? error.message : '사진을 찾지 못했어요') })
    return () => { live = false }
  }, [queries])
  const focusedQuery = focusedId ? queries[focusedId] : undefined
  useEffect(() => {
    if (!focusedQuery) return
    let live = true
    void findPhotos([focusedQuery], 8).then(found => { if (live) setChoices(prev => ({ ...prev, [focusedQuery]: found[focusedQuery] ?? [] })) }, error => { if (live) setPhotoError(error instanceof Error ? error.message : '사진을 찾지 못했어요') })
    return () => { live = false }
  }, [focusedQuery])
  const photosFor = (docId: string) => choices[queries[docId]] ?? firstPhotos[queries[docId]] ?? []
  const chosenPhoto = (docId: string): Photo | null => {
    const list = photosFor(docId)
    const thumb = picked[docId]
    if (thumb === '') return null
    return list.find(photo => photo.thumb === thumb) ?? list[0] ?? null
  }

  async function run(nextPage: number) {
    const q = query.trim()
    if (!q) return
    setBusy(true)
    setMessage('')
    try {
      if (sample) {
        onResults(searchSamples(q))
        setHasNext(false)
      } else {
        const result = await searchKakao(maps, q, { scope, center: mapApi.current?.center() ?? undefined, page: nextPage })
        onResults(nextPage === 1 ? result.docs : [...results, ...result.docs])
        setHasNext(result.hasNext)
      }
      setPage(nextPage)
      setSearched(q)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '검색하지 못했어요')
    } finally {
      setBusy(false)
    }
  }

  async function save(doc: KakaoPlaceDoc) {
    const draft = draftFromKakao(doc)
    if (!Number.isFinite(draft.lat) || !Number.isFinite(draft.lng)) { setMessage('위치가 없는 장소라 꽂을 수 없어요'); return }
    setBusy(true)
    setMessage('')
    try {
      const photo = chosenPhoto(doc.id)
      const place = await backend.addPlace(current.id, { ...draft, kind: kindFor[doc.id] ?? draft.kind, photoUrl: photo?.image ?? '', photoThumb: photo?.thumb ?? '' })
      await reload()
      setMessage(`${place.name}을(를) ${KIND_LABEL[place.kind]}에 꽂았어요`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '갈피를 꽂지 못했어요')
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent) => { event.preventDefault(); void run(1) }

  return <section className={styles.panelSection} aria-labelledby="galpi-search-title">
    <div className={styles.panelHead}>
      <h2 id="galpi-search-title">갈피 꽂을 곳 찾기</h2>
      <button type="button" className={styles.linkButton} onClick={onClose}><Icon name="close" />닫기</button>
    </div>
    <form className={styles.searchForm} onSubmit={submit} role="search">
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder="가게 이름이나 지역과 메뉴" aria-label="장소 검색어" maxLength={60} autoFocus />
      <button type="submit" className={styles.primary} disabled={busy || !query.trim()}>검색</button>
    </form>
    {!sample && <div className={styles.segment} role="radiogroup" aria-label="검색 범위">
      {(['near', 'all'] as const).map(value => <button key={value} type="button" role="radio" aria-checked={scope === value} className={scope === value ? styles.segmentOn : ''} onClick={() => setScope(value)}>{value === 'near' ? '지금 지도 주변' : '전국'}</button>)}
    </div>}
    {sample && <p className={styles.muted}>카카오 지도를 쓸 수 없어 예시 장소에서 찾아요</p>}
    {message && <p className={styles.status} role="status">{message}</p>}
    {searched && !results.length && !busy && <p className={styles.muted}>“{searched}” 검색 결과가 없어요</p>}
    <ol className={styles.results} aria-label="검색 결과">
      {results.map(doc => {
        const saved = data.places.find(place => place.kakaoPlaceId === doc.id)
        const auto = draftFromKakao(doc).kind
        const chosen = kindFor[doc.id] ?? auto
        const open = focusedId === doc.id
        const photo = chosenPhoto(doc.id)
        const meta = [doc.distance && `${(Number(doc.distance) / 1000).toFixed(1)}km`, doc.phone].filter(Boolean).join(' · ')
        return <li key={doc.id} className={open ? styles.resultOpen : ''}>
          <button type="button" className={styles.resultHead} aria-expanded={open} onClick={() => onFocus(open ? null : doc.id)}>
            <Thumb photo={photo} kind={chosen} className={styles.resultThumb} />
            <span className={styles.resultText}>
              <strong>{doc.place_name}</strong>
              <span className={styles.resultCategory}>{categoryDetail(doc.category_name) || '분류 없음'}{saved && <span className={styles.saved}> · 꽂아 둠</span>}</span>
              <span className={styles.muted}>{doc.road_address_name || doc.address_name}</span>
              {meta && <span className={styles.muted}>{meta}</span>}
            </span>
          </button>
          {open && <div className={styles.resultBody}>
            {saved
              ? <button type="button" className={styles.secondary} onClick={() => onOpenPlace(saved.id)}>꽂아 둔 갈피 열기</button>
              : <>
                <PhotoPicker photos={photosFor(doc.id)} chosen={photo?.thumb ?? ''} loading={!(queries[doc.id] in choices)} error={photoError}
                  onChoose={next => setPicked(prev => ({ ...prev, [doc.id]: next?.thumb ?? '' }))} />
                <div className={styles.saveRow}>
                  <div className={styles.segment} role="radiogroup" aria-label="갈래">
                    {KINDS.map(kind => <button key={kind} type="button" role="radio" aria-checked={chosen === kind} title={KIND_HINT[kind]}
                      className={chosen === kind ? styles.segmentOn : ''} onClick={() => setKindFor(prev => ({ ...prev, [doc.id]: kind }))}>{KIND_LABEL[kind]}</button>)}
                  </div>
                  <button type="button" className={styles.primary} disabled={busy} onClick={() => void save(doc)}>갈피 꽂기</button>
                </div>
              </>}
            <a className={styles.external} href={doc.place_url || kakaoPlaceUrl({ kakaoPlaceId: doc.id, name: doc.place_name, lat: Number(doc.y), lng: Number(doc.x) })} target="_blank" rel="noreferrer">카카오맵에서 자세히 보기<Icon name="arrow" /></a>
          </div>}
        </li>
      })}
    </ol>
    {hasNext && <button type="button" className={styles.secondary} disabled={busy} onClick={() => void run(page + 1)}>결과 더 보기</button>}
  </section>
}
