import { useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { addStop, courseRoute, moveStopTo, formatCourseDate, formatDistance, formatLeg, kakaoRouteUrl, localToday, moveStop, removeStop } from './courses'
import MapView, { type Pin } from './MapView'
import { COURSE_STATUS_LABEL, KIND_LABEL, LIMITS, type Course, type Place, type Stop, type StopDraft } from './model'
import { photoQuery, savedPhoto } from './photos'
import ReviewForm, { ReviewList } from './ReviewForm'
import { useRoadLegs } from './roads'
import { ShareForm } from './SharesView'
import VisitReview from './VisitReview'
import Thumb from './Thumb'
import { useCardPhoto } from './useCardPhoto'
import { useFillHeight } from './useFillHeight'
import { Icon } from '../../shared/Icon'
import { useGalpi } from './store'
import styles from './galpi.module.css'

export default function CourseView() {
  const { courseId } = useParams()
  const { data } = useGalpi()
  const course = data.courses.find(item => item.id === courseId)
  if (!course) return <div className={styles.empty}>
    <p>코스를 찾을 수 없어요</p>
    <Link to="/galpi/courses" className={styles.secondary}>코스 목록</Link>
  </div>
  return <CourseScreen key={course.id} course={course} />
}

type Row = { stop: Stop; place: Place }

function CourseScreen({ course }: { course: Course }) {
  const { maps, data, backend, reload } = useGalpi()
  const { ref: layoutRef, style: layoutStyle } = useFillHeight<HTMLDivElement>()
  const [selected, setSelected] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const listRef = useRef<HTMLOListElement>(null)
  const planned = course.status === 'planned'

  const rows: Row[] = useMemo(() => data.stops.filter(stop => stop.courseId === course.id).sort((a, b) => a.position - b.position)
    .flatMap(stop => { const place = data.places.find(item => item.id === stop.placeId); return place ? [{ stop, place }] : [] }),
  [data.stops, data.places, course.id])
  const drafts: StopDraft[] = rows.map(({ stop }) => ({ placeId: stop.placeId, startTime: stop.startTime, memo: stop.memo }))
  // While a stop is dragged, the list (and the legs between stops) preview the new order.
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const shownRows = drag ? moveStopTo(rows, drag.from, drag.to) : rows
  // Drives come from Kakao Mobility when it answers; a drag previews with straight-line estimates.
  const roads = useRoadLegs(rows.map(row => row.place))
  const savedRoute = courseRoute(rows.map(row => row.place), roads.roads)
  const route = drag ? courseRoute(shownRows.map(row => row.place)) : savedRoute

  function startDrag(from: number, event: ReactPointerEvent) {
    if (busy || event.button !== 0) return
    event.preventDefault()
    let to = from
    setDrag({ from, to })
    const move = (moveEvent: PointerEvent) => {
      const items = [...(listRef.current?.children ?? [])]
      const index = items.findIndex(item => { const rect = item.getBoundingClientRect(); return moveEvent.clientY < rect.top + rect.height / 2 })
      const next = index === -1 ? items.length - 1 : index
      if (next !== to) { to = next; setDrag({ from, to }) }
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      setDrag(null)
      if (to !== from) void saveStops(moveStopTo(drafts, from, to), `${rows[from].place.name}을(를) ${to + 1}번째로 옮겼어요`)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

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
  const saveStops = (next: StopDraft[], done = '') => act(() => backend.saveStops(course.id, next), done)
  const add = (placeId: string) => {
    if (drafts.length >= LIMITS.stops) { setMessage('코스에는 12곳까지 넣을 수 있어요'); return }
    const name = data.places.find(place => place.id === placeId)?.name ?? ''
    void saveStops(addStop(drafts, placeId), `${name}을(를) ${drafts.length + 1}번째로 넣었어요`)
  }

  const pins: Pin[] = useMemo(() => {
    const stopsOnMap = rows.map(({ place }, index) => ({ id: `stop:${index}`, name: place.name, kind: place.kind, lat: place.lat, lng: place.lng, order: index + 1 }))
    if (!adding) return stopsOnMap
    const inCourse = new Set(rows.map(row => row.place.id))
    const others = data.places.filter(place => !inCourse.has(place.id))
      .map(place => ({ id: `add:${place.id}`, name: `${place.name} · 눌러서 넣기`, kind: place.kind, lat: place.lat, lng: place.lng, ghost: true }))
    return [...stopsOnMap, ...others]
  }, [rows, adding, data.places])
  const selectPin = (id: string) => {
    if (id.startsWith('add:')) { add(id.slice(4)); return }
    const index = Number(id.slice(5))
    setSelected(index)
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return <div ref={layoutRef} className={styles.layout} style={layoutStyle}>
    <div className={styles.mapColumn}>
      <MapView maps={maps} pins={pins} selectedId={selected === null ? null : `stop:${selected}`} onSelect={selectPin}
        fitKey={`course:${course.id}:${rows.length}:${adding}`} route={savedRoute.path} cluster={false} />
    </div>
    <div className={styles.panel}>
      <div className={styles.panelBody}>
        <section className={styles.panelSection} aria-labelledby="galpi-course-title">
          <div className={styles.panelHead}>
            <Link to="/galpi/courses" className={styles.linkButton}><Icon name="back" />코스 목록</Link>
            <span className={styles.muted}>{COURSE_STATUS_LABEL[course.status]}</span>
          </div>
          <CourseHeader course={course} summary={rows.length ? `${rows.length}곳${rows.length > 1 ? ` · ${route.measured ? '' : '약 '}${formatDistance(route.meters)}` : ''}` : ''} />
          {roads.error && <p className={styles.muted}>{roads.error} · 직선거리로 어림했어요</p>}
          {message && <p className={styles.status} role="status">{message}</p>}

          {rows.length === 0 && <p className={styles.muted}>아직 들를 곳이 없어요 · 아래 갈피 더하기로 꽂아 둔 곳을 넣어 보세요</p>}
          <ol ref={listRef} className={styles.stops} aria-label="들를 곳">
            {shownRows.map((row, index) => <li key={row.stop.id}
              className={[selected === index ? styles.stopOn : '', drag && drag.to === index ? styles.stopDragging : ''].join(' ')}>
              {index > 0 && <LegRow from={shownRows[index - 1].place} to={row.place} leg={route.legs[index - 1]} />}
              <StopRow row={row} index={index} count={rows.length} course={course} busy={busy}
                onDragStart={event => startDrag(index, event)}
                onSelect={() => setSelected(index)}
                onMove={delta => void saveStops(moveStop(drafts, index, delta))}
                onRemove={() => void saveStops(removeStop(drafts, index), `${row.place.name}을(를) 뺐어요`)}
                onChange={patch => void saveStops(drafts.map((draft, i) => i === index ? { ...draft, ...patch } : draft))} />
            </li>)}
          </ol>

          {planned && <AddStop open={adding} onToggle={() => setAdding(open => !open)} onAdd={add} full={rows.length >= LIMITS.stops} busy={busy} />}
          {course.status === 'done' && <CourseReview course={course} />}
          <CourseMemo course={course} />
          {rows.length > 0 && <ShareForm itemKind="course" itemId={course.id} name={course.title} />}
          <CourseActions course={course} hasStops={rows.length > 0} />
        </section>
      </div>
    </div>
  </div>
}

function CourseHeader({ course, summary }: { course: Course; summary: string }) {
  const { backend, reload } = useGalpi()
  const [title, setTitle] = useState(course.title)
  const [message, setMessage] = useState('')
  const today = localToday()
  const save = async (patch: Partial<Course>) => {
    setMessage('')
    try {
      await backend.updateCourse(course.id, patch)
      await reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요')
    }
  }
  const saveTitle = (event?: FormEvent) => {
    event?.preventDefault()
    const next = title.trim()
    if (!next) { setTitle(course.title); return }
    if (next !== course.title) void save({ title: next })
  }
  return <header className={styles.courseHead}>
    <span className={styles.ribbon} aria-hidden="true" />
    <form onSubmit={saveTitle}>
      <h2 id="galpi-course-title" className={styles.srOnly}>{course.title}</h2>
      <input className={styles.titleInput} value={title} onChange={event => setTitle(event.target.value)} onBlur={() => saveTitle()}
        maxLength={LIMITS.courseTitle} aria-label="코스 이름" />
    </form>
    <div className={styles.courseMeta}>
      {course.status === 'done'
        ? <span>{formatCourseDate(course.courseDate, today)}에 다녀옴</span>
        : <label className={styles.dateField}><Icon name="calendar" /><span className={styles.srOnly}>날짜</span>
          <input type="date" value={course.courseDate ?? ''} onChange={event => void save({ courseDate: event.target.value || null })} />
          {!course.courseDate && <span className={styles.muted}>날짜 미정</span>}
        </label>}
      {summary && <span className={styles.muted}>{summary}</span>}
    </div>
    {message && <p className={styles.alert} role="alert">{message}</p>}
  </header>
}

function LegRow({ from, to, leg }: { from: Place; to: Place; leg: ReturnType<typeof courseRoute>['legs'][number] }) {
  return <div className={styles.leg}>
    <span>{formatLeg(leg)}</span>
    <a href={kakaoRouteUrl(from, to)} target="_blank" rel="noreferrer" className={styles.external}>길찾기<Icon name="arrow" /></a>
  </div>
}

function StopRow({ row, index, count, course, busy, onDragStart, onSelect, onMove, onRemove, onChange }: {
  row: Row; index: number; count: number; course: Course; busy: boolean
  onDragStart: (event: ReactPointerEvent) => void; onSelect: () => void; onMove: (delta: -1 | 1) => void; onRemove: () => void; onChange: (patch: Partial<StopDraft>) => void
}) {
  const { place, stop } = row
  const { ref, photo } = useCardPhoto(savedPhoto(place), photoQuery(place))
  const [memo, setMemo] = useState(stop.memo)
  const planned = course.status === 'planned'
  return <div className={styles.stop}>
    <div ref={ref as Ref<HTMLDivElement>} className={styles.stopMain}>
      {planned
        ? <button type="button" className={styles.stopHandle} aria-label={`${place.name} 끌어서 옮기기`} title="끌어서 순서 바꾸기"
          onPointerDown={onDragStart} tabIndex={-1}><span className={styles.stopOrder}>{index + 1}</span><Icon name="grip" /></button>
        : <span className={styles.stopOrder} aria-hidden="true">{index + 1}</span>}
      <Thumb photo={photo} kind={place.kind} className={styles.stopThumb} />
      <span className={styles.stopText}>
        <button type="button" className={styles.stopName} onClick={onSelect}>{place.name}</button>
        <span className={styles.muted}>{[KIND_LABEL[place.kind], place.regionSigungu || place.regionSido].filter(Boolean).join(' · ')}</span>
        {!planned && (stop.startTime || stop.memo) && <span className={styles.muted}>{[stop.startTime, stop.memo].filter(Boolean).join(' · ')}</span>}
      </span>
      {planned && <span className={styles.stopTools}>
        <button type="button" className={styles.iconButton} aria-label={`${place.name} 위로`} disabled={busy || index === 0} onClick={() => onMove(-1)}><Icon name="chevron" style={{ transform: 'rotate(180deg)' }} /></button>
        <button type="button" className={styles.iconButton} aria-label={`${place.name} 아래로`} disabled={busy || index === count - 1} onClick={() => onMove(1)}><Icon name="chevron" /></button>
        <button type="button" className={styles.iconButton} aria-label={`${place.name} 빼기`} disabled={busy} onClick={onRemove}><Icon name="trash" /></button>
      </span>}
    </div>
    {planned && <div className={styles.stopFields}>
      <input type="time" value={stop.startTime ?? ''} aria-label={`${place.name} 시각`} onChange={event => onChange({ startTime: event.target.value || null })} />
      <input value={memo} onChange={event => setMemo(event.target.value)} onBlur={() => { if (memo.trim() !== stop.memo) onChange({ memo: memo.trim() }) }}
        maxLength={LIMITS.stopMemo} placeholder="메모" aria-label={`${place.name} 메모`} />
    </div>}
    {course.status === 'done' && <StopReview course={course} place={place} />}
  </div>
}

function StopReview({ course, place }: { course: Course; place: Place }) {
  const { data } = useGalpi()
  const visit = data.visits.find(item => item.courseId === course.id && item.placeId === place.id)
  if (!visit) return null
  return <div className={styles.stopReview}><VisitReview visit={visit} label={place.name} /></div>
}

function AddStop({ open, onToggle, onAdd, full, busy }: { open: boolean; onToggle: () => void; onAdd: (placeId: string) => void; full: boolean; busy: boolean }) {
  const { data } = useGalpi()
  const [query, setQuery] = useState('')
  const needle = query.replace(/\s+/g, '')
  const found = data.places.filter(place => !needle || `${place.name}${place.regionSido}${place.regionSigungu}${place.kakaoCategory}`.replace(/\s+/g, '').includes(needle)).slice(0, 30)
  return <div className={styles.addStop}>
    <button type="button" className={styles.secondary} aria-expanded={open} disabled={full} onClick={onToggle}>
      <Icon name={open ? 'close' : 'plus'} />{full ? '12곳을 모두 채웠어요' : open ? '그만 더하기' : '갈피 더하기'}</button>
    {open && <>
      <p className={styles.muted}>꽂아 둔 갈피에서 고르거나, 지도에 흐리게 보이는 곳을 눌러 넣어요</p>
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="갈피 이름이나 지역" aria-label="더할 갈피 찾기" />
      <ul className={styles.addList} aria-label="더할 갈피">
        {found.map(place => <li key={place.id}>
          <span><strong>{place.name}</strong> <span className={styles.muted}>{[KIND_LABEL[place.kind], place.regionSigungu || place.regionSido].filter(Boolean).join(' · ')}</span></span>
          <button type="button" className={styles.linkButton} disabled={busy} onClick={() => onAdd(place.id)} aria-label={`${place.name} 더하기`}><Icon name="plus" />더하기</button>
        </li>)}
        {!found.length && <li className={styles.muted}>맞는 갈피가 없어요</li>}
      </ul>
    </>}
  </div>
}

function CourseReview({ course }: { course: Course }) {
  const { backend, current, data, reload } = useGalpi()
  const reviews = data.courseReviews.filter(review => review.courseId === course.id)
  const mine = reviews.find(review => review.authorId === backend.userId)
  return <section className={styles.courseReview} aria-labelledby="galpi-course-review">
    <h3 id="galpi-course-review">코스 후기</h3>
    <ReviewList reviews={reviews.filter(review => review.authorId !== backend.userId)} members={data.members} />
    <ReviewForm label="코스" mine={mine} maxLength={LIMITS.courseReview} multiline
      onSave={async (rating, body) => { await backend.saveCourseReview(current.id, course.id, rating, body); await reload() }}
      onDelete={async () => { await backend.deleteCourseReview(course.id); await reload() }} />
  </section>
}

function CourseMemo({ course }: { course: Course }) {
  const { backend, reload } = useGalpi()
  const [memo, setMemo] = useState(course.memo)
  const [message, setMessage] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    try {
      await backend.updateCourse(course.id, { memo: memo.trim() })
      await reload()
      setMessage('메모를 저장했어요')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요')
    }
  }
  return <form className={styles.noteForm} onSubmit={event => void submit(event)}>
    <label htmlFor="galpi-course-memo">코스 메모</label>
    <textarea id="galpi-course-memo" value={memo} onChange={event => setMemo(event.target.value)} maxLength={LIMITS.courseMemo} rows={3} placeholder="예약, 준비물, 하고 싶은 것" />
    <div className={styles.reviewActions}>
      <button type="submit" className={styles.secondary} disabled={memo.trim() === course.memo}>메모 저장</button>
      {message && <span className={styles.status} role="status">{message}</span>}
    </div>
  </form>
}

function CourseActions({ course, hasStops }: { course: Course; hasStops: boolean }) {
  const { backend, reload } = useGalpi()
  const navigate = useNavigate()
  const today = localToday()
  const [finishing, setFinishing] = useState(false)
  const [day, setDay] = useState(course.courseDate && course.courseDate <= today ? course.courseDate : today)
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function act(work: () => Promise<unknown>) {
    setBusy(true)
    setMessage('')
    try {
      await work()
      await reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  return <div className={styles.courseActions}>
    {course.status === 'planned' && (finishing
      ? <form className={styles.inline} onSubmit={event => { event.preventDefault(); void act(() => backend.finishCourse(course.id, day)) }}>
        <label>다녀온 날<input type="date" value={day} max={today} onChange={event => setDay(event.target.value)} required /></label>
        <button type="submit" className={styles.primary} disabled={busy || !day}>다녀옴으로 저장</button>
        <button type="button" className={styles.linkButton} onClick={() => setFinishing(false)}>닫기</button>
      </form>
      : <button type="button" className={styles.primary} disabled={!hasStops} onClick={() => setFinishing(true)}><Icon name="check" />다녀왔어요</button>)}
    {course.status === 'done' && <button type="button" className={styles.linkButton} disabled={busy}
      onClick={() => void act(() => backend.reopenCourse(course.id))}>계획으로 되돌리기</button>}
    <div className={styles.dangerRow}>
      {course.status === 'planned' && <button type="button" className={styles.linkButton} disabled={busy} onClick={() => void act(() => backend.updateCourse(course.id, { status: 'cancelled' }))}>취소한 코스로</button>}
      {course.status === 'cancelled' && <button type="button" className={styles.linkButton} disabled={busy} onClick={() => void act(() => backend.updateCourse(course.id, { status: 'planned' }))}>다시 계획으로</button>}
      <button type="button" className={armed ? styles.danger : styles.linkButton} disabled={busy}
        onClick={() => { if (!armed) { setArmed(true); return } void act(async () => { await backend.deleteCourse(course.id); navigate('/galpi/courses') }) }}>
        {armed ? '한 번 더 누르면 지워져요' : '코스 지우기'}</button>
      {armed && <button type="button" className={styles.linkButton} onClick={() => setArmed(false)}>그대로 두기</button>}
    </div>
    {message && <p className={styles.alert} role="alert">{message}</p>}
  </div>
}
