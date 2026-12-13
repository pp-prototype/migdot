import { useState, type FormEvent, type Ref } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { COURSE_GROUP_LABEL, COURSE_GROUPS, courseRoute, formatCourseDate, formatDistance, groupCourses, localToday } from './courses'
import { LIMITS, type Course } from './model'
import { photoQuery, savedPhoto } from './photos'
import { Stars } from './Stars'
import Thumb from './Thumb'
import { useCardPhoto } from './useCardPhoto'
import { Icon } from '../../shared/Icon'
import { useGalpi } from './store'
import styles from './galpi.module.css'

export default function CoursesView() {
  const { data } = useGalpi()
  const today = localToday()
  const groups = groupCourses(data.courses, today)
  return <div className={styles.courses}>
    <NewCourseForm />
    {!data.courses.length && <p className={styles.empty}>아직 코스가 없어요 · 꽂아 둔 갈피를 엮어 첫 코스를 만들어 보세요</p>}
    {COURSE_GROUPS.filter(group => groups[group].length).map(group => <section key={group} className={styles.courseGroup} aria-labelledby={`galpi-courses-${group}`}>
      <h2 id={`galpi-courses-${group}`}>{COURSE_GROUP_LABEL[group]} <span className={styles.count}>{groups[group].length}</span></h2>
      <ul className={styles.courseGrid}>
        {groups[group].map(course => <CourseCard key={course.id} course={course} today={today} />)}
      </ul>
    </section>)}
  </div>
}

function NewCourseForm() {
  const { backend, current, reload } = useGalpi()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    setMessage('')
    try {
      const id = await backend.createCourse(current.id, { title: title.trim(), courseDate: date || null, memo: '' })
      await reload()
      navigate(`/galpi/courses/${id}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '코스를 만들지 못했어요')
      setBusy(false)
    }
  }
  return <form className={styles.newCourse} onSubmit={submit} aria-label="새 코스">
    <label>코스 이름<input value={title} onChange={event => setTitle(event.target.value)} maxLength={LIMITS.courseTitle} placeholder="예: 첨단 데이트" /></label>
    <label>날짜<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    <button type="submit" className={styles.primary} disabled={busy || !title.trim()}><Icon name="plus" />코스 만들기</button>
    {message && <p className={styles.alert} role="alert">{message}</p>}
  </form>
}

function CourseCard({ course, today }: { course: Course; today: string }) {
  const { data } = useGalpi()
  const places = data.stops.filter(stop => stop.courseId === course.id).sort((a, b) => a.position - b.position)
    .map(stop => data.places.find(place => place.id === stop.placeId)).filter(place => place !== undefined)
  const first = places[0]
  const { ref, photo } = useCardPhoto(first ? savedPhoto(first) : null, first ? photoQuery(first) : '')
  const reviews = data.courseReviews.filter(review => review.courseId === course.id)
  const average = reviews.length ? Math.round(reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) : 0
  const route = courseRoute(places)
  return <li ref={ref as Ref<HTMLLIElement>}>
    <Link to={`/galpi/courses/${course.id}`} className={styles.courseCard}>
      <span className={styles.courseThumb}><Thumb photo={photo} kind={first?.kind ?? 'mat'} /></span>
      <span className={styles.cardText}>
        <span className={styles.cardTitle}>{course.title}</span>
        <span className={styles.cardMeta}>{formatCourseDate(course.courseDate, today)}</span>
        <span className={styles.cardMeta}>{places.length ? `${places.length}곳${places.length > 1 ? ` · 약 ${formatDistance(route.meters)}` : ''}` : '아직 들를 곳이 없어요'}</span>
        {average > 0 && <Stars value={average} />}
      </span>
    </Link>
  </li>
}
