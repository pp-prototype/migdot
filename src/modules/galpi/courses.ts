import { distanceM, LIMITS, type Course, type Place, type StopDraft, type Visit } from './model'

/* ---------- stop order ---------- */

export function moveStop<T>(stops: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta
  if (index < 0 || index >= stops.length || target < 0 || target >= stops.length) return stops
  const next = [...stops]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export function addStop(stops: StopDraft[], placeId: string): StopDraft[] {
  if (stops.length >= LIMITS.stops) return stops
  return [...stops, { placeId, startTime: null, memo: '' }]
}

/** Takes the stop at `from` out and puts it back at `to` (both 0-based positions in the result). */
export function moveStopTo<T>(stops: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= stops.length || to < 0 || to >= stops.length) return stops
  const next = [...stops]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export const removeStop = <T>(stops: T[], index: number): T[] => stops.filter((_, i) => i !== index)

/* ---------- distance and time between stops ---------- */

/** Roads are longer than a straight line; 1.3 is a common detour factor for city trips. */
export const DETOUR = 1.3
const WALK_KMH = 4.5
const CAR_KMH = 30
/** Up to this road distance the leg is shown as a walk, beyond it as a drive. */
export const WALK_LIMIT_M = 1000

/** `road` marks a drive measured on real roads (Kakao Mobility) instead of estimated. */
export type Leg = { meters: number; mode: 'walk' | 'car'; minutes: number; road?: boolean }
export type RoadLegLike = { meters: number; seconds: number; path: [number, number][] }

export function legBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): Leg {
  const meters = Math.round(distanceM(a, b) * DETOUR)
  const mode = meters <= WALK_LIMIT_M ? 'walk' : 'car'
  const minutes = Math.max(1, Math.round((meters / 1000) / (mode === 'walk' ? WALK_KMH : CAR_KMH) * 60))
  return { meters, mode, minutes }
}

/** A leg too long to walk; only these are worth asking Kakao Mobility about. */
export const isDrive = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => legBetween(a, b).mode === 'car'

/**
 * Legs between consecutive places, the total distance, and the line to draw. A drive with a road route
 * (`roads[i]`) uses its real distance, time and path; anything else is the straight-line estimate.
 */
export function courseRoute(points: { lat: number; lng: number }[], roads: (RoadLegLike | null | undefined)[] = []) {
  const path = points.slice(0, 1).map(point => ({ lat: point.lat, lng: point.lng }))
  const legs = points.slice(1).map((point, index): Leg => {
    const estimate = legBetween(points[index], point)
    const road = roads[index]
    if (estimate.mode === 'car' && road) {
      path.push(...road.path.map(([lat, lng]) => ({ lat, lng })))
      path.push({ lat: point.lat, lng: point.lng })
      return { meters: road.meters, mode: 'car', minutes: Math.max(1, Math.round(road.seconds / 60)), road: true }
    }
    path.push({ lat: point.lat, lng: point.lng })
    return estimate
  })
  return { legs, meters: legs.reduce((sum, leg) => sum + leg.meters, 0), path, measured: legs.length > 0 && legs.every(leg => leg.road || leg.mode === 'walk') }
}

export const formatDistance = (meters: number) => (meters < 1000 ? `${Math.round(meters / 10) * 10}m` : `${(meters / 1000).toFixed(1)}km`)
export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes}분`
  const rest = minutes % 60
  return rest ? `${Math.floor(minutes / 60)}시간 ${rest}분` : `${minutes / 60}시간`
}
export const formatLeg = (leg: Leg) => leg.road
  ? `${formatDistance(leg.meters)} · 차로 약 ${formatMinutes(leg.minutes)}`
  : `약 ${formatDistance(leg.meters)} · ${leg.mode === 'walk' ? '도보' : '차로'} ${formatMinutes(leg.minutes)}`

/** Kakao Map directions between two places; no key needed. */
export function kakaoRouteUrl(from: Pick<Place, 'name' | 'lat' | 'lng'>, to: Pick<Place, 'name' | 'lat' | 'lng'>) {
  const end = (place: Pick<Place, 'name' | 'lat' | 'lng'>) => `${encodeURIComponent(place.name.replace(/,/g, ' '))},${place.lat},${place.lng}`
  return `https://map.kakao.com/link/from/${end(from)}/to/${end(to)}`
}

/* ---------- course list ---------- */

export type CourseGroup = 'upcoming' | 'someday' | 'past' | 'done' | 'cancelled'
export const COURSE_GROUPS: CourseGroup[] = ['upcoming', 'someday', 'past', 'done', 'cancelled']
export const COURSE_GROUP_LABEL: Record<CourseGroup, string> = {
  upcoming: '다가오는 코스', someday: '언젠가', past: '지난 계획', done: '다녀온 코스', cancelled: '취소한 코스',
}

/** today is "YYYY-MM-DD" in local time. */
export function courseGroup(course: Pick<Course, 'status' | 'courseDate'>, today: string): CourseGroup {
  if (course.status === 'done') return 'done'
  if (course.status === 'cancelled') return 'cancelled'
  if (!course.courseDate) return 'someday'
  return course.courseDate >= today ? 'upcoming' : 'past'
}

export function groupCourses(courses: Course[], today: string): Record<CourseGroup, Course[]> {
  const groups = Object.fromEntries(COURSE_GROUPS.map(group => [group, [] as Course[]])) as Record<CourseGroup, Course[]>
  for (const course of courses) groups[courseGroup(course, today)].push(course)
  const byDate = (a: Course, b: Course) => (a.courseDate ?? '').localeCompare(b.courseDate ?? '')
  groups.upcoming.sort(byDate)
  groups.past.sort((a, b) => byDate(b, a))
  groups.done.sort((a, b) => byDate(b, a))
  groups.someday.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  groups.cancelled.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return groups
}

export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토']
/** "12월 14일 (일)"; the year only when it is not this year. */
export function formatCourseDate(date: string | null, today: string) {
  if (!date) return '날짜 미정'
  const [year, month, day] = date.split('-').map(Number)
  const weekday = WEEKDAY[new Date(year, month - 1, day).getDay()]
  return `${year !== Number(today.slice(0, 4)) ? `${year}년 ` : ''}${month}월 ${day}일 (${weekday})`
}

/* ---------- visits ---------- */

export const visitedPlaceIds = (visits: Visit[]) => new Set(visits.map(visit => visit.placeId))
