import { useState, type FormEvent, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { formatCourseDate, localToday } from './courses'
import VisitReview from './VisitReview'
import { ShareForm } from './SharesView'
import { CompanionPicker } from './Companions'
import { Stars } from './Stars'
import { formatRating, placeSummary } from './visits'
import type { CompanionPick } from './model'
import { categoryDetail } from './kakao-place'
import { PLACE_FACET_LABEL, KIND_HINT, KIND_LABEL, KINDS, LIMITS, kakaoPlaceUrl, type Facet, type Kind, type Place } from './model'
import { Icon } from '../../shared/Icon'
import PhotoPicker from './PhotoPicker'
import { findPhotos, photoQuery, savedPhoto, type Photo } from './photos'
import Thumb from './Thumb'
import { useCardPhoto } from './useCardPhoto'
import { useGalpi } from './store'
import styles from './galpi.module.css'

const FACETS: Facet[] = ['category', 'person', 'custom']

export default function PlaceDetail({ place, onClose }: { place: Place; onClose: () => void }) {
  const { backend, current, data, reload } = useGalpi()
  const [note, setNote] = useState(place.note)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [picking, setPicking] = useState(false)
  const [choices, setChoices] = useState<Photo[] | null>(null)
  const [photoError, setPhotoError] = useState('')
  const saved = savedPhoto(place)
  const query = photoQuery(place)
  const { ref: photoRef, photo } = useCardPhoto(saved, query)
  const [newTag, setNewTag] = useState<Record<Facet, string>>({ category: '', person: '', custom: '' })

  const inCourses = new Set(data.stops.filter(stop => stop.placeId === place.id).map(stop => stop.courseId)).size
  const linked = new Set(data.placeTags.filter(link => link.placeId === place.id).map(link => link.tagId))
  const author = data.members.find(member => member.userId === place.createdBy)?.displayName ?? '떠난 멤버'

  async function act(work: () => Promise<unknown>, done = '') {
    setBusy(true)
    setMessage('')
    try {
      await work()
      await reload()
      if (done) setMessage(done)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }

  const setKind = (kind: Kind) => kind !== place.kind && void act(() => backend.updatePlace(place.id, { kind }), `${KIND_LABEL[kind]}로 옮겼어요`)
  const toggleTag = (tagId: string) => void act(() => linked.has(tagId) ? backend.unlinkTag(place.id, tagId) : backend.linkTag(current.id, place.id, tagId))
  const addTag = (facet: Facet) => (event: FormEvent) => {
    event.preventDefault()
    const label = newTag[facet].trim()
    if (!label) return
    const existing = data.tags.find(tag => tag.facet === facet && tag.label === label)
    void act(async () => {
      const tag = existing ?? await backend.addTag(current.id, facet, label, facet === 'category' ? place.kind : null)
      if (!linked.has(tag.id)) await backend.linkTag(current.id, place.id, tag.id)
      setNewTag(prev => ({ ...prev, [facet]: '' }))
    })
  }
  const openPicker = () => {
    setPicking(open => !open)
    if (!choices) void findPhotos([query], 8).then(found => { setChoices(found[query] ?? []); setPhotoError('') }, error => setPhotoError(error instanceof Error ? error.message : '사진을 찾지 못했어요'))
  }
  const choosePhoto = (next: Photo | null) => void act(async () => {
    await backend.updatePlace(place.id, { photoUrl: next?.image ?? '', photoThumb: next?.thumb ?? '' })
    setPicking(false)
  }, next ? '사진을 바꿨어요' : '사진을 뺐어요')
  const saveNote = (event: FormEvent) => { event.preventDefault(); void act(() => backend.updatePlace(place.id, { note: note.trim() }), '메모를 저장했어요') }
  const remove = () => {
    if (!confirmDelete) { setConfirmDelete(true); return }
    void act(async () => { await backend.deletePlace(place.id); onClose() })
  }

  return <section className={styles.panelSection} aria-labelledby="galpi-place-title">
    <div className={styles.panelHead}>
      <button type="button" className={styles.linkButton} onClick={onClose}><Icon name="back" />목록</button>
    </div>
    <div ref={photoRef as Ref<HTMLDivElement>} className={styles.detailPhoto}>
      <Thumb photo={photo} kind={place.kind} />
      {!saved && photo && <span className={styles.photoNote}>검색에서 찾은 사진 · 고르면 저장돼요</span>}
    </div>
    <div className={styles.photoActions}>
      <button type="button" className={styles.linkButton} aria-expanded={picking} onClick={openPicker}>{saved ? '사진 바꾸기' : '사진 고르기'}</button>
    </div>
    {picking && <PhotoPicker photos={choices ?? []} loading={!choices} error={photoError} chosen={saved?.thumb ?? ''} onChoose={choosePhoto} />}
    <header className={styles.detailHead}>
      <span className={styles.ribbon} aria-hidden="true" />
      <h2 id="galpi-place-title">{place.name}</h2>
      <p className={styles.muted}>{[KIND_LABEL[place.kind], [place.regionSido, place.regionSigungu].filter(Boolean).join(' '), categoryDetail(place.kakaoCategory)].filter(Boolean).join(' · ')}</p>
    </header>
    <VisitSummary place={place} />

    <div className={styles.segment} role="radiogroup" aria-label="갈래 바꾸기">
      {KINDS.map(kind => <button key={kind} type="button" role="radio" aria-checked={place.kind === kind} title={KIND_HINT[kind]} disabled={busy}
        className={place.kind === kind ? styles.segmentOn : ''} onClick={() => setKind(kind)}>{KIND_LABEL[kind]}</button>)}
    </div>

    <dl className={styles.facts}>
      {place.kakaoCategory && <div><dt>분류</dt><dd>{place.kakaoCategory}</dd></div>}
      <div><dt>주소</dt><dd>{place.roadAddress || place.address || '—'}{place.roadAddress && place.address && <small> · 지번 {place.address}</small>}</dd></div>
      {place.phone && <div><dt>전화</dt><dd><a href={`tel:${place.phone}`}>{place.phone}</a></dd></div>}
      <div><dt>꽂은 사람</dt><dd>{author} · {place.createdAt.slice(0, 10).replaceAll('-', '.')}{place.source === 'legacy' && ' · 맛집 도장깨기에서 가져옴'}{place.source === 'shared' && place.sharedFrom && ` · ${place.sharedFrom}에게서 받음`}</dd></div>
    </dl>
    <a className={styles.external} href={kakaoPlaceUrl(place)} target="_blank" rel="noreferrer">{place.kakaoPlaceId ? '카카오맵에서 자세히 보기' : '카카오맵에서 위치 보기'}<Icon name="arrow" /></a>

    <AddToCourse place={place} />
    <ShareForm itemKind="place" itemId={place.id} name={place.name} />

    <div className={styles.tagGroups}>
      {FACETS.map(facet => {
        const tags = data.tags.filter(tag => tag.facet === facet && (facet !== 'category' || !tag.kind || tag.kind === place.kind || linked.has(tag.id)))
        return <div key={facet} className={styles.tagGroup} role="group" aria-label={PLACE_FACET_LABEL[facet]}>
          <h3>{PLACE_FACET_LABEL[facet]}</h3>
          <div className={styles.chips}>
            {tags.map(tag => <button key={tag.id} type="button" aria-pressed={linked.has(tag.id)} disabled={busy}
              className={linked.has(tag.id) ? styles.chipOn : styles.chip} onClick={() => toggleTag(tag.id)}>{tag.label}</button>)}
            <form className={styles.tagForm} onSubmit={addTag(facet)}>
              <input value={newTag[facet]} onChange={event => setNewTag(prev => ({ ...prev, [facet]: event.target.value }))} maxLength={LIMITS.tagLabel}
                placeholder={facet === 'category' ? '새 카테고리' : facet === 'person' ? '새 사람' : '새 태그'} aria-label={`${PLACE_FACET_LABEL[facet]} 태그 추가`} />
            </form>
          </div>
        </div>
      })}
    </div>

    <Visits place={place} />

    <form className={styles.noteForm} onSubmit={saveNote}>
      <label htmlFor="galpi-note">메모</label>
      <textarea id="galpi-note" value={note} onChange={event => setNote(event.target.value)} maxLength={LIMITS.note} rows={4} placeholder="왜 가고 싶은지, 무엇을 먹을지…" />
      <button type="submit" className={styles.secondary} disabled={busy || note.trim() === place.note}>메모 저장</button>
    </form>

    {message && <p className={styles.status} role="status">{message}</p>}
    <div className={styles.dangerRow}>
      <button type="button" className={confirmDelete ? styles.danger : styles.linkButton} disabled={busy} onClick={remove}>{confirmDelete ? `한 번 더 누르면 빠져요${inCourses ? ` · 코스 ${inCourses}개에서도 빠져요` : ''}` : '이 갈피 빼기'}</button>
      {confirmDelete && <button type="button" className={styles.linkButton} onClick={() => setConfirmDelete(false)}>그대로 두기</button>}
    </div>
  </section>
}

const NEW_COURSE = '__new'

/** Put this place at the end of a planned course, or start a new course with it. */
function AddToCourse({ place }: { place: Place }) {
  const { backend, current, data, reload } = useGalpi()
  const today = localToday()
  const planned = data.courses.filter(course => course.status === 'planned')
    .sort((a, b) => (a.courseDate ?? '9999').localeCompare(b.courseDate ?? '9999'))
  const [target, setTarget] = useState(planned[0]?.id ?? NEW_COURSE)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ id: string; title: string } | null>(null)
  const [message, setMessage] = useState('')
  const choice = planned.some(course => course.id === target) ? target : NEW_COURSE

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setDone(null)
    try {
      let id = choice, name = planned.find(course => course.id === choice)?.title ?? ''
      if (choice === NEW_COURSE) {
        name = title.trim() || `${place.name} 코스`
        id = await backend.createCourse(current.id, { title: name, courseDate: null, memo: '' })
      }
      const stops = data.stops.filter(stop => stop.courseId === id).sort((a, b) => a.position - b.position)
        .map(stop => ({ placeId: stop.placeId, startTime: stop.startTime, memo: stop.memo }))
      if (stops.length >= LIMITS.stops) throw new Error('그 코스는 12곳이 다 찼어요')
      await backend.saveStops(id, [...stops, { placeId: place.id, startTime: null, memo: '' }])
      await reload()
      setDone({ id, title: name })
      setTitle('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '코스에 넣지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  return <form className={styles.placeCourses} onSubmit={event => void submit(event)} aria-label="코스에 넣기">
    <h3>코스에 넣기</h3>
    <div className={styles.inline}>
      <label><span className={styles.srOnly}>넣을 코스</span>
        <select className={styles.select} value={choice} onChange={event => setTarget(event.target.value)} aria-label="넣을 코스">
          {planned.map(course => <option key={course.id} value={course.id}>{course.title} · {formatCourseDate(course.courseDate, today)}</option>)}
          <option value={NEW_COURSE}>새 코스 만들기</option>
        </select>
      </label>
      {choice === NEW_COURSE && <label><span className={styles.srOnly}>새 코스 이름</span>
        <input value={title} onChange={event => setTitle(event.target.value)} maxLength={LIMITS.courseTitle} placeholder={`${place.name} 코스`} aria-label="새 코스 이름" /></label>}
      <button type="submit" className={styles.secondary} disabled={busy}>넣기</button>
    </div>
    {done && <p className={styles.status} role="status"><Link to={`/galpi/courses/${done.id}`}>{done.title}</Link>에 넣었어요</p>}
    {message && <p className={styles.alert} role="alert">{message}</p>}
  </form>
}

/** How often we went, last time, with whom, and what I thought: the place at a glance. */
function VisitSummary({ place }: { place: Place }) {
  const { backend, data } = useGalpi()
  const summary = placeSummary(place.id, data, backend.userId)
  if (!summary.count) return null
  const today = localToday()
  return <section className={styles.summary} aria-label="다녀온 요약">
    <p className={styles.summaryCount}><strong>{summary.count}번 다녀옴</strong>{summary.last && <span className={styles.muted}> · 마지막 {formatCourseDate(summary.last, today)}</span>}</p>
    {summary.people.length > 0 && <p><span className={styles.muted}>함께 간 사람 </span>{summary.people.map(person => person.times > 1 ? `${person.label} ${person.times}번` : person.label).join(', ')}</p>}
    {summary.rating && <p><span className={styles.muted}>모두의 별점 </span><Stars value={Math.round(summary.rating.average)} /> {formatRating(summary.rating.average)}<span className={styles.muted}> · 후기 {summary.rating.count}개</span></p>}
    {summary.myAverage !== null && <div className={styles.summaryMine}>
      <p><span className={styles.muted}>나의 별점 </span><Stars value={Math.round(summary.myAverage)} /> {formatRating(summary.myAverage)}</p>
      <ul aria-label="나의 후기">
        {summary.mine.slice(0, 3).map(({ visit, review }) => <li key={visit.id}>
          <span className={styles.muted}>{formatCourseDate(visit.visitedOn, today)}</span> {review.body || `별점 ${review.rating}점`}
        </li>)}
      </ul>
    </div>}
  </section>
}

/** When this place was visited, from which course, and what everyone thought. Visits can be recorded here too. */
function Visits({ place }: { place: Place }) {
  const { backend, current, data, reload } = useGalpi()
  const today = localToday()
  const visits = data.visits.filter(visit => visit.placeId === place.id)
  const [day, setDay] = useState(today)
  const [people, setPeople] = useState<CompanionPick[]>([{ userId: backend.userId }])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    setMessage('')
    try {
      await work()
      await reload()
      setMessage(done)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  return <section className={styles.tagGroup} aria-labelledby="galpi-visits">
    <h3 id="galpi-visits">다녀온 기록</h3>
    <form className={styles.visitForm} onSubmit={event => { event.preventDefault(); void act(() => backend.addVisit(current.id, place.id, day, people), '방문을 기록했어요 · 아래에 후기와 사진을 남겨 보세요') }}>
      <div className={styles.inline}>
        <label>다녀온 날<input type="date" value={day} max={today} onChange={event => setDay(event.target.value)} required /></label>
        <button type="submit" className={styles.secondary} disabled={busy || !day}>방문 기록하기</button>
      </div>
      <CompanionPicker value={people} onChange={setPeople} busy={busy} />
    </form>
    {message && <p className={styles.status} role="status">{message}</p>}
    {visits.length > 0 && <ul className={styles.visitList}>
      {visits.map(visit => {
        const course = data.courses.find(item => item.id === visit.courseId)
        const reviewed = data.reviews.some(review => review.visitId === visit.id)
        return <li key={visit.id} aria-label={`${formatCourseDate(visit.visitedOn, today)} 방문`}>
          <div className={styles.visitHead}>
            <span>{formatCourseDate(visit.visitedOn, today)}{course && <> · <Link to={`/galpi/courses/${course.id}`}>{course.title}</Link></>}</span>
            {!reviewed && <button type="button" className={styles.linkButton} disabled={busy}
              onClick={() => void act(() => backend.deleteVisit(visit.id), '방문 기록을 지웠어요')}>기록 지우기</button>}
          </div>
          <VisitReview visit={visit} label={place.name} />
        </li>
      })}
    </ul>}
  </section>
}
