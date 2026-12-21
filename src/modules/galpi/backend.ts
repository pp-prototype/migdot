import type { PreparedPhoto } from '../../shared/lib/prepare-photo'
import { randomId } from '../../shared/lib/uuid'
import { supabase } from '../../shared/lib/supabase'
import type { LegacyPlan } from './legacy'
import { findSamePlace, placeSnapshot, type CourseSnapshot, type PlaceSnapshot, type Share } from './shares'
import type { Course, CourseDraft, CoursePatch, CourseReview, Facet, Kind, Member, Place, PlaceDraft, PlacePatch, PlaceTag, Review, ReviewPhoto, Companion, CompanionPick, Space, SpaceData, Stop, StopDraft, Tag, Visit } from './model'

export type SpaceSummary = Space & { role: Member['role'] }

/** Everything the screens may do to stored data. Two implementations: Supabase and in-memory preview. */
export interface GalpiBackend {
  readonly mode: 'cloud' | 'preview'
  readonly userId: string
  listSpaces(): Promise<SpaceSummary[]>
  createSpace(name: string, myName: string): Promise<string>
  renameSpace(spaceId: string, name: string): Promise<void>
  loadSpace(spaceId: string): Promise<SpaceData>
  invite(spaceId: string, email: string, theirName: string): Promise<void>
  removeMember(spaceId: string, userId: string): Promise<void>
  renameMe(spaceId: string, name: string): Promise<void>
  addPlace(spaceId: string, draft: PlaceDraft): Promise<Place>
  updatePlace(placeId: string, patch: PlacePatch): Promise<void>
  deletePlace(placeId: string): Promise<void>
  addTag(spaceId: string, facet: Facet, label: string, kind: Kind | null): Promise<Tag>
  deleteTag(tagId: string): Promise<void>
  linkTag(spaceId: string, placeId: string, tagId: string): Promise<void>
  unlinkTag(placeId: string, tagId: string): Promise<void>
  importLegacy(spaceId: string, plan: LegacyPlan, tags: Tag[]): Promise<number>
  createCourse(spaceId: string, draft: CourseDraft): Promise<string>
  updateCourse(courseId: string, patch: CoursePatch): Promise<void>
  deleteCourse(courseId: string): Promise<void>
  /** Replaces all stops of a course, in order. */
  saveStops(courseId: string, stops: StopDraft[]): Promise<void>
  /** Marks the course done on that day and records a visit for every place in it. */
  finishCourse(courseId: string, visitedOn: string): Promise<void>
  /** Back to planned; visits the course made go unless someone reviewed them. */
  reopenCourse(courseId: string): Promise<void>
  /** Records a visit with who went. Returns the visit id. */
  addVisit(spaceId: string, placeId: string, visitedOn: string, companions?: CompanionPick[]): Promise<string>
  addCompanion(spaceId: string, visitId: string, pick: CompanionPick): Promise<void>
  removeCompanion(companionId: string): Promise<void>
  /** Only a visit nobody reviewed yet. */
  deleteVisit(visitId: string): Promise<void>
  saveReview(spaceId: string, visitId: string, rating: number, body: string): Promise<void>
  /** Uploads one prepared WebP onto my review. */
  addReviewPhoto(spaceId: string, reviewId: string, photo: PreparedPhoto, position: number): Promise<void>
  deleteReviewPhoto(photo: ReviewPhoto): Promise<void>
  /** Short-lived URLs to show private photos. */
  photoUrls(paths: string[]): Promise<Record<string, string>>
  deleteReview(visitId: string): Promise<void>
  saveCourseReview(spaceId: string, courseId: string, rating: number, body: string): Promise<void>
  deleteCourseReview(courseId: string): Promise<void>
  /** Share requests I sent or received, newest first. */
  listShares(): Promise<Share[]>
  /** Sends a copy of one place or course to a member by email. */
  sendShare(itemKind: 'place' | 'course', itemId: string, email: string, message: string): Promise<void>
  /** Copies a received request into one of my spaces. Returns the place or course id. */
  acceptShare(shareId: string, spaceId: string): Promise<string>
  /** The receiver declines, or the sender cancels, a waiting request. */
  answerShare(shareId: string, status: 'declined' | 'cancelled'): Promise<void>
  subscribeShares(onChange: () => void): () => void
  /** Calls back when another member changes the space. Returns the unsubscribe function. */
  subscribe(spaceId: string, onChange: () => void): () => void
}

export class GalpiError extends Error {}

const companionRow = (spaceId: string, visitId: string, pick: CompanionPick) =>
  ({ space_id: spaceId, visit_id: visitId, user_id: 'userId' in pick ? pick.userId : null, tag_id: 'tagId' in pick ? pick.tagId : null })

export type { PreparedPhoto } from '../../shared/lib/prepare-photo'
export const PHOTO_BUCKET = 'galpi-photos'

type PgError = { code?: string; message?: string }
function explain(error: PgError | null | undefined, fallback: string): GalpiError {
  const message = error?.message ?? ''
  if (message.includes('galpi:no-member')) return new GalpiError('이 이메일로 가입한 MIG DOT 회원이 없어요')
  if (message.includes('galpi:no-grant')) return new GalpiError('이 회원에게 갈피 권한이 없어요. 권한 관리에서 먼저 갈피 권한을 주세요')
  if (message.includes('galpi:already-member')) return new GalpiError('이미 이 갈피에 있는 멤버예요')
  if (error?.code === '23505') return new GalpiError(message.includes('galpi_tags') ? '같은 이름의 태그가 이미 있어요' : '이미 꽂아 둔 장소예요')
  // Say what failed: a bare "no access" hid that it was one write, not the whole space.
  if (error?.code === '42501') return new GalpiError(`${fallback} · 권한이 없어요`)
  if (message.includes('galpi:share-self')) return new GalpiError('나에게는 보낼 수 없어요')
  if (message.includes('galpi:too-many-shares')) return new GalpiError('기다리는 공유가 50개예요 · 답을 받거나 취소한 뒤 보내 주세요')
  if (message.includes('galpi:no-share')) return new GalpiError('이미 답했거나 취소된 공유예요')
  if (message.includes('galpi:no-space')) return new GalpiError('내가 들어 있는 우리 갈피에만 넣을 수 있어요')
  if (message.includes('galpi:no-item')) return new GalpiError('보낼 갈피나 코스를 찾지 못했어요')
  if (message.includes('galpi:not-a-member')) return new GalpiError('이 갈피의 멤버만 고를 수 있어요')
  if (message.includes('galpi:too-many-photos')) return new GalpiError('후기 하나에 사진은 10장까지 올릴 수 있어요')
  if (message.includes('galpi:too-many-stops')) return new GalpiError('코스에는 12곳까지 넣을 수 있어요')
  if (message.includes('galpi:no-visit')) return new GalpiError('이 방문 기록을 찾을 수 없어요')
  if (message.includes('galpi:no-course')) return new GalpiError('이 코스를 찾을 수 없어요')
  if (error?.code === '23514') return new GalpiError('입력한 내용의 길이나 형식을 확인해 주세요')
  return new GalpiError(fallback)
}

/* ---------- Supabase ---------- */

type PlaceRow = { id: string; space_id: string; kind: Kind; name: string; kakao_place_id: string | null; kakao_category: string; category_group: string
  address: string; road_address: string; phone: string; lat: number; lng: number; region_sido: string; region_sigungu: string; note: string; photo_url: string; photo_thumb: string
  source: Place['source']; shared_from?: string; created_by: string; created_at: string }
const placeColumns = 'id,space_id,kind,name,kakao_place_id,kakao_category,category_group,address,road_address,phone,lat,lng,region_sido,region_sigungu,note,photo_url,photo_thumb,source,shared_from,created_by,created_at'

const fromPlaceRow = (row: PlaceRow): Place => ({
  id: row.id, spaceId: row.space_id, kind: row.kind, name: row.name, kakaoPlaceId: row.kakao_place_id, kakaoCategory: row.kakao_category,
  categoryGroup: row.category_group, address: row.address, roadAddress: row.road_address, phone: row.phone, lat: row.lat, lng: row.lng,
  regionSido: row.region_sido, regionSigungu: row.region_sigungu, note: row.note, photoUrl: row.photo_url ?? '', photoThumb: row.photo_thumb ?? '', source: row.source, sharedFrom: row.shared_from ?? '', createdBy: row.created_by, createdAt: row.created_at,
})
const toPlaceRow = (spaceId: string, draft: PlaceDraft) => ({
  space_id: spaceId, kind: draft.kind, name: draft.name, kakao_place_id: draft.kakaoPlaceId, kakao_category: draft.kakaoCategory,
  category_group: draft.categoryGroup, address: draft.address, road_address: draft.roadAddress, phone: draft.phone, lat: draft.lat, lng: draft.lng,
  region_sido: draft.regionSido, region_sigungu: draft.regionSigungu, note: draft.note, photo_url: draft.photoUrl, photo_thumb: draft.photoThumb, source: draft.source,
})
const toPatchRow = ({ photoUrl, photoThumb, ...rest }: PlacePatch) => ({
  ...rest,
  ...(photoUrl !== undefined && { photo_url: photoUrl }),
  ...(photoThumb !== undefined && { photo_thumb: photoThumb }),
})
type CourseRow = { id: string; space_id: string; title: string; course_date: string | null; status: Course['status']; memo: string; created_by: string; created_at: string; updated_at: string }
const courseColumns = 'id,space_id,title,course_date,status,memo,created_by,created_at,updated_at'
const fromCourseRow = (row: CourseRow): Course => ({ id: row.id, spaceId: row.space_id, title: row.title, courseDate: row.course_date, status: row.status, memo: row.memo, createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at })
type StopRow = { id: string; course_id: string; place_id: string; position: number; start_time: string | null; memo: string }
/** Postgres time comes back as "HH:MM:SS". */
const fromStopRow = (row: StopRow): Stop => ({ id: row.id, courseId: row.course_id, placeId: row.place_id, position: row.position, startTime: row.start_time ? row.start_time.slice(0, 5) : null, memo: row.memo })
type VisitRow = { id: string; place_id: string; visited_on: string; course_id: string | null; created_by: string }
type ReviewRow = { id: string; visit_id: string; author_id: string; rating: number; body: string; updated_at: string }
type PhotoRow = { id: string; review_id: string; storage_path: string; width: number; height: number; position: number; created_by: string }
type ShareRow = { id: string; from_user: string; from_name: string; to_user: string; to_email: string; item_kind: 'place' | 'course'; title: string
  payload: PlaceSnapshot | CourseSnapshot; message: string; status: Share['status']; accepted_space: string | null; created_at: string; responded_at: string | null }
const fromShareRow = (row: ShareRow) => ({
  id: row.id, fromUser: row.from_user, fromName: row.from_name, toUser: row.to_user, toEmail: row.to_email, itemKind: row.item_kind, title: row.title,
  payload: row.payload, message: row.message, status: row.status, acceptedSpace: row.accepted_space, createdAt: row.created_at, respondedAt: row.responded_at,
}) as Share
type CompanionRow = { id: string; visit_id: string; user_id: string | null; tag_id: string | null }
type CourseReviewRow = { course_id: string; author_id: string; rating: number; body: string; updated_at: string }
type TagRow = { id: string; space_id: string; facet: Facet; label: string; kind: Kind | null }
const fromTagRow = (row: TagRow): Tag => ({ id: row.id, spaceId: row.space_id, facet: row.facet, label: row.label, kind: row.kind })

export function cloudBackend(userId: string): GalpiBackend {
  const db = supabase
  if (!db) throw new GalpiError('저장소에 연결할 수 없습니다.')
  const check = async <T>(promise: PromiseLike<{ data: T; error: PgError | null }>, fallback: string): Promise<T> => {
    const { data, error } = await promise
    if (error) throw explain(error, fallback)
    return data
  }

  const ids = async (query: PromiseLike<{ data: unknown; error: PgError | null }>) =>
    ((await query).data as { id: string }[] | null ?? []).map(row => row.id)
  /** Storage paths of the photos on these reviews (read before the rows cascade away). */
  const photoPaths = async (reviewIds: string[]) => {
    if (!reviewIds.length) return []
    const { data } = await db.from('galpi_review_photos').select('storage_path').in('review_id', reviewIds)
    return ((data ?? []) as { storage_path: string }[]).map(row => row.storage_path)
  }

  return {
    mode: 'cloud',
    userId,
    async listSpaces() {
      const rows = await check(db.from('galpi_members').select('role, galpi_spaces(id,name)').eq('user_id', userId), '갈피 목록을 불러오지 못했어요')
      return (rows as unknown as { role: Member['role']; galpi_spaces: { id: string; name: string } | null }[])
        .filter(row => row.galpi_spaces)
        .map(row => ({ id: row.galpi_spaces!.id, name: row.galpi_spaces!.name, role: row.role }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    },
    async createSpace(name, myName) {
      return check(db.rpc('galpi_create_space', { space_name: name, my_name: myName }), '갈피를 만들지 못했어요') as Promise<string>
    },
    async renameSpace(spaceId, name) {
      await check(db.from('galpi_spaces').update({ name }).eq('id', spaceId), '이름을 바꾸지 못했어요')
    },
    async loadSpace(spaceId) {
      const [space, members, places, tags, links] = await Promise.all([
        check(db.from('galpi_spaces').select('id,name').eq('id', spaceId).single(), '갈피를 불러오지 못했어요'),
        check(db.from('galpi_members').select('space_id,user_id,role,display_name').eq('space_id', spaceId).order('joined_at'), '멤버를 불러오지 못했어요'),
        check(db.from('galpi_places').select(placeColumns).eq('space_id', spaceId).order('created_at', { ascending: false }), '장소를 불러오지 못했어요'),
        check(db.from('galpi_tags').select('id,space_id,facet,label,kind').eq('space_id', spaceId).order('created_at'), '태그를 불러오지 못했어요'),
        check(db.from('galpi_place_tags').select('place_id,tag_id').eq('space_id', spaceId), '태그 연결을 불러오지 못했어요'),
      ])
      const [courses, stops, visits, reviews, courseReviews, reviewPhotos, companions] = await Promise.all([
        check(db.from('galpi_courses').select(courseColumns).eq('space_id', spaceId), '코스를 불러오지 못했어요'),
        check(db.from('galpi_course_stops').select('id,course_id,place_id,position,start_time,memo').eq('space_id', spaceId).order('position'), '코스를 불러오지 못했어요'),
        check(db.from('galpi_visits').select('id,place_id,visited_on,course_id,created_by').eq('space_id', spaceId).order('visited_on', { ascending: false }), '방문 기록을 불러오지 못했어요'),
        check(db.from('galpi_reviews').select('id,visit_id,author_id,rating,body,updated_at').eq('space_id', spaceId), '후기를 불러오지 못했어요'),
        check(db.from('galpi_course_reviews').select('course_id,author_id,rating,body,updated_at').eq('space_id', spaceId), '후기를 불러오지 못했어요'),
        check(db.from('galpi_review_photos').select('id,review_id,storage_path,width,height,position,created_by').eq('space_id', spaceId).order('position').order('created_at'), '사진을 불러오지 못했어요'),
        check(db.from('galpi_visit_companions').select('id,visit_id,user_id,tag_id').eq('space_id', spaceId).order('created_at'), '함께 간 사람을 불러오지 못했어요'),
      ])
      return {
        space: space as Space,
        members: (members as { space_id: string; user_id: string; role: Member['role']; display_name: string }[])
          .map(row => ({ spaceId: row.space_id, userId: row.user_id, role: row.role, displayName: row.display_name })),
        places: (places as unknown as PlaceRow[]).map(fromPlaceRow),
        tags: (tags as TagRow[]).map(fromTagRow),
        placeTags: (links as { place_id: string; tag_id: string }[]).map(row => ({ placeId: row.place_id, tagId: row.tag_id })),
        courses: (courses as CourseRow[]).map(fromCourseRow),
        stops: (stops as StopRow[]).map(fromStopRow),
        visits: (visits as VisitRow[]).map(row => ({ id: row.id, placeId: row.place_id, visitedOn: row.visited_on, courseId: row.course_id, createdBy: row.created_by })),
        reviews: (reviews as ReviewRow[]).map(row => ({ id: row.id, visitId: row.visit_id, authorId: row.author_id, rating: row.rating, body: row.body, updatedAt: row.updated_at })),
        courseReviews: (courseReviews as CourseReviewRow[]).map(row => ({ courseId: row.course_id, authorId: row.author_id, rating: row.rating, body: row.body, updatedAt: row.updated_at })),
        reviewPhotos: (reviewPhotos as PhotoRow[]).map(row => ({ id: row.id, reviewId: row.review_id, path: row.storage_path, width: row.width, height: row.height, position: row.position, createdBy: row.created_by })),
        companions: (companions as CompanionRow[]).map(row => ({ id: row.id, visitId: row.visit_id, userId: row.user_id, tagId: row.tag_id })),
      }
    },
    async invite(spaceId, email, theirName) {
      await check(db.rpc('galpi_invite', { target_space: spaceId, invite_email: email, their_name: theirName }), '초대하지 못했어요')
    },
    async removeMember(spaceId, memberId) {
      await check(db.from('galpi_members').delete().eq('space_id', spaceId).eq('user_id', memberId), '멤버를 내보내지 못했어요')
    },
    async renameMe(spaceId, name) {
      await check(db.from('galpi_members').update({ display_name: name }).eq('space_id', spaceId).eq('user_id', userId), '이름을 바꾸지 못했어요')
    },
    async addPlace(spaceId, draft) {
      const row = await check(db.from('galpi_places').insert(toPlaceRow(spaceId, draft)).select(placeColumns).single(), '갈피를 꽂지 못했어요')
      return fromPlaceRow(row as unknown as PlaceRow)
    },
    async updatePlace(placeId, patch) {
      await check(db.from('galpi_places').update({ ...toPatchRow(patch), updated_at: new Date().toISOString() }).eq('id', placeId), '저장하지 못했어요')
    },
    async deletePlace(placeId) {
      // Photo rows go with the place; then clear their files so nothing is left in Storage.
      const visitIds = await ids(db.from('galpi_visits').select('id').eq('place_id', placeId))
      const paths = visitIds.length ? await photoPaths(await ids(db.from('galpi_reviews').select('id').in('visit_id', visitIds))) : []
      await check(db.from('galpi_places').delete().eq('id', placeId), '지우지 못했어요')
      if (paths.length) await db.storage.from(PHOTO_BUCKET).remove(paths)
    },
    async addTag(spaceId, facet, label, kind) {
      const row = await check(db.from('galpi_tags').insert({ space_id: spaceId, facet, label, kind }).select('id,space_id,facet,label,kind').single(), '태그를 만들지 못했어요')
      return fromTagRow(row as TagRow)
    },
    async deleteTag(tagId) {
      await check(db.from('galpi_tags').delete().eq('id', tagId), '태그를 지우지 못했어요')
    },
    async linkTag(spaceId, placeId, tagId) {
      await check(db.from('galpi_place_tags').upsert({ space_id: spaceId, place_id: placeId, tag_id: tagId }, { ignoreDuplicates: true }), '태그를 붙이지 못했어요')
    },
    async unlinkTag(placeId, tagId) {
      await check(db.from('galpi_place_tags').delete().eq('place_id', placeId).eq('tag_id', tagId), '태그를 떼지 못했어요')
    },
    async importLegacy(spaceId, plan, tags) {
      const foodTags = new Map(tags.filter(tag => tag.facet === 'category').map(tag => [tag.label, tag.id]))
      if (plan.newFoods.length) {
        const created = await check(db.from('galpi_tags').insert(plan.newFoods.map(label => ({ space_id: spaceId, facet: 'category', label, kind: 'mat' }))).select('id,label'), '태그를 만들지 못했어요')
        for (const row of created as { id: string; label: string }[]) foodTags.set(row.label, row.id)
      }
      let added = 0
      for (let start = 0; start < plan.add.length; start += 50) {
        const chunk = plan.add.slice(start, start + 50)
        const rows = await check(db.from('galpi_places').insert(chunk.map(draft => toPlaceRow(spaceId, draft))).select('id,name,lat,lng'), '가게를 가져오지 못했어요') as { id: string; name: string; lat: number; lng: number }[]
        const links = rows.flatMap(row => {
          const draft = chunk.find(item => item.name === row.name && item.lat === row.lat && item.lng === row.lng)
          const tagId = draft && foodTags.get(draft.food)
          return tagId ? [{ space_id: spaceId, place_id: row.id, tag_id: tagId }] : []
        })
        if (links.length) await check(db.from('galpi_place_tags').insert(links), '태그를 붙이지 못했어요')
        added += rows.length
      }
      return added
    },
    async createCourse(spaceId, draft) {
      const row = await check(db.from('galpi_courses').insert({ space_id: spaceId, title: draft.title, course_date: draft.courseDate, memo: draft.memo }).select('id').single(), '코스를 만들지 못했어요')
      return (row as { id: string }).id
    },
    async updateCourse(courseId, patch) {
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (patch.title !== undefined) row.title = patch.title
      if (patch.courseDate !== undefined) row.course_date = patch.courseDate
      if (patch.memo !== undefined) row.memo = patch.memo
      if (patch.status !== undefined) row.status = patch.status
      await check(db.from('galpi_courses').update(row).eq('id', courseId), '코스를 저장하지 못했어요')
    },
    async deleteCourse(courseId) {
      await check(db.from('galpi_courses').delete().eq('id', courseId), '코스를 지우지 못했어요')
    },
    async saveStops(courseId, stops) {
      await check(db.rpc('galpi_save_course_stops', { target_course: courseId, stops: stops.map(stop => ({ place_id: stop.placeId, start_time: stop.startTime, memo: stop.memo })) }), '코스를 저장하지 못했어요')
    },
    async finishCourse(courseId, visitedOn) {
      await check(db.rpc('galpi_finish_course', { target_course: courseId, visited: visitedOn }), '다녀옴으로 바꾸지 못했어요')
    },
    async reopenCourse(courseId) {
      await check(db.rpc('galpi_reopen_course', { target_course: courseId }), '계획으로 되돌리지 못했어요')
    },
    async addVisit(spaceId, placeId, visitedOn, companions = []) {
      const { data, error } = await db.from('galpi_visits').insert({ space_id: spaceId, place_id: placeId, visited_on: visitedOn }).select('id').single()
      if (error || !data) throw explain(error, '방문을 기록하지 못했어요')
      const visitId = (data as { id: string }).id
      if (companions.length) await check(db.from('galpi_visit_companions').insert(companions.map(pick => companionRow(spaceId, visitId, pick))), '함께 간 사람을 저장하지 못했어요')
      return visitId
    },
    async addCompanion(spaceId, visitId, pick) {
      await check(db.from('galpi_visit_companions').insert(companionRow(spaceId, visitId, pick)), '함께 간 사람을 저장하지 못했어요')
    },
    async removeCompanion(companionId) {
      await check(db.from('galpi_visit_companions').delete().eq('id', companionId), '함께 간 사람을 빼지 못했어요')
    },
    async deleteVisit(visitId) {
      const { data, error } = await db.from('galpi_visits').delete().eq('id', visitId).select('id')
      if (error) throw explain(error, '방문 기록을 지우지 못했어요')
      if (!data?.length) throw new GalpiError('후기가 달린 방문은 지울 수 없어요')
    },
    async addReviewPhoto(spaceId, reviewId, photo, position) {
      const path = `${spaceId}/${reviewId}/${randomId()}.webp`
      const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, photo.blob, { contentType: 'image/webp', upsert: false })
      if (error) throw new GalpiError('사진을 올리지 못했어요')
      const { error: rowError } = await db.from('galpi_review_photos').insert({ space_id: spaceId, review_id: reviewId, storage_path: path, width: photo.width, height: photo.height, position })
      if (rowError) {
        await db.storage.from(PHOTO_BUCKET).remove([path])
        throw explain(rowError, '사진을 올리지 못했어요')
      }
    },
    async deleteReviewPhoto(photo) {
      await check(db.from('galpi_review_photos').delete().eq('id', photo.id), '사진을 지우지 못했어요')
      await db.storage.from(PHOTO_BUCKET).remove([photo.path])
    },
    async photoUrls(paths) {
      if (!paths.length) return {}
      const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60)
      if (error || !data) return {}
      return Object.fromEntries(data.flatMap(item => item.signedUrl && item.path ? [[item.path, item.signedUrl]] : []))
    },
    async saveReview(_spaceId, visitId, rating, body) {
      // A function, not an upsert: members may update only rating and body, and an upsert would set every column.
      await check(db.rpc('galpi_save_review', { target_visit: visitId, new_rating: rating, new_body: body }), '후기를 저장하지 못했어요')
    },
    async deleteReview(visitId) {
      const paths = await photoPaths(await ids(db.from('galpi_reviews').select('id').eq('visit_id', visitId).eq('author_id', userId)))
      await check(db.from('galpi_reviews').delete().eq('visit_id', visitId).eq('author_id', userId), '후기를 지우지 못했어요')
      if (paths.length) await db.storage.from(PHOTO_BUCKET).remove(paths)
    },
    async saveCourseReview(_spaceId, courseId, rating, body) {
      await check(db.rpc('galpi_save_course_review', { target_course: courseId, new_rating: rating, new_body: body }), '후기를 저장하지 못했어요')
    },
    async deleteCourseReview(courseId) {
      await check(db.from('galpi_course_reviews').delete().eq('course_id', courseId).eq('author_id', userId), '후기를 지우지 못했어요')
    },
    async listShares() {
      const { data, error } = await db.from('galpi_shares').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) throw explain(error, '공유 요청을 불러오지 못했어요')
      return (data as ShareRow[]).map(fromShareRow)
    },
    async sendShare(itemKind, itemId, email, message) {
      await check(db.rpc('galpi_share_send', { item_kind: itemKind, item_id: itemId, to_email: email, note: message }), '공유 요청을 보내지 못했어요')
    },
    async acceptShare(shareId, spaceId) {
      const { data, error } = await db.rpc('galpi_share_accept', { target_share: shareId, target_space: spaceId })
      if (error) throw explain(error, '공유를 받지 못했어요')
      return data as string
    },
    async answerShare(shareId, status) {
      const { data, error } = await db.from('galpi_shares').update({ status, responded_at: new Date().toISOString() }).eq('id', shareId).eq('status', 'pending').select('id')
      if (error) throw explain(error, '저장하지 못했어요')
      if (!data?.length) throw new GalpiError('이미 답했거나 취소된 공유예요')
    },
    subscribeShares(onChange) {
      const channel = db.channel(`galpi-shares:${userId}`)
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'galpi_shares', filter: `to_user=eq.${userId}` }, () => onChange())
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'galpi_shares', filter: `from_user=eq.${userId}` }, () => onChange())
      channel.subscribe()
      return () => { void db.removeChannel(channel) }
    },
    subscribe(spaceId, onChange) {
      const channel = db.channel(`galpi:${spaceId}`)
      for (const table of ['galpi_members', 'galpi_places', 'galpi_tags', 'galpi_place_tags', 'galpi_courses', 'galpi_course_stops', 'galpi_visits', 'galpi_reviews', 'galpi_course_reviews', 'galpi_review_photos', 'galpi_visit_companions']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `space_id=eq.${spaceId}` }, () => onChange())
      }
      channel.subscribe()
      return () => { void db.removeChannel(channel) }
    },
  }
}

/* ---------- in-memory preview ---------- */

export const PREVIEW_ME = 'preview-me'
export const PREVIEW_YOU = 'preview-you'

type Memory = { spaces: Space[]; members: Member[]; places: Place[]; tags: Tag[]; placeTags: PlaceTag[]
  courses: (Course)[]; stops: Stop[]; visits: Visit[]; reviews: Review[]; courseReviews: CourseReview[]; reviewPhotos: ReviewPhoto[]; companions: Companion[]; shares: Share[] }
type Seed = Omit<Memory, 'courses' | 'stops' | 'visits' | 'reviews' | 'courseReviews' | 'reviewPhotos' | 'companions' | 'shares'> & Partial<Memory>

export function previewBackend(seed: Seed): GalpiBackend {
  const state: Memory = structuredClone({ courses: [], stops: [], visits: [], reviews: [], courseReviews: [], reviewPhotos: [], companions: [], shares: [], ...seed })
  const blobs = new Map<string, string>()
  let counter = 0
  const id = (prefix: string) => `${prefix}-${++counter}`
  const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  const mine = (spaceId: string) => state.members.some(member => member.spaceId === spaceId && member.userId === PREVIEW_ME)

  return {
    mode: 'preview',
    userId: PREVIEW_ME,
    async listSpaces() {
      await tick()
      return state.spaces.filter(space => mine(space.id))
        .map(space => ({ ...space, role: state.members.find(member => member.spaceId === space.id && member.userId === PREVIEW_ME)!.role }))
    },
    async createSpace(name, myName) {
      const spaceId = id('space')
      state.spaces.push({ id: spaceId, name })
      state.members.push({ spaceId, userId: PREVIEW_ME, role: 'owner', displayName: myName })
      return spaceId
    },
    async renameSpace(spaceId, name) {
      state.spaces = state.spaces.map(space => space.id === spaceId ? { ...space, name } : space)
    },
    async loadSpace(spaceId) {
      await tick()
      const space = state.spaces.find(item => item.id === spaceId)
      if (!space || !mine(spaceId)) throw new GalpiError('이 갈피에 접근할 권한이 없어요')
      const placeIds = new Set(state.places.filter(place => place.spaceId === spaceId).map(place => place.id))
      return structuredClone({
        space,
        members: state.members.filter(member => member.spaceId === spaceId),
        places: state.places.filter(place => place.spaceId === spaceId),
        tags: state.tags.filter(tag => tag.spaceId === spaceId),
        placeTags: state.placeTags.filter(link => placeIds.has(link.placeId)),
        courses: state.courses.filter(course => course.spaceId === spaceId),
        stops: state.stops.filter(stop => placeIds.has(stop.placeId)).sort((a, b) => a.position - b.position),
        visits: state.visits.filter(visit => placeIds.has(visit.placeId)).sort((a, b) => b.visitedOn.localeCompare(a.visitedOn)),
        reviews: state.reviews.filter(review => state.visits.some(visit => visit.id === review.visitId && placeIds.has(visit.placeId))),
        courseReviews: state.courseReviews.filter(review => state.courses.some(course => course.id === review.courseId && course.spaceId === spaceId)),
        reviewPhotos: state.reviewPhotos.filter(photo => photo.path.startsWith(`${spaceId}/`)),
        companions: state.companions.filter(item => state.visits.some(visit => visit.id === item.visitId && placeIds.has(visit.placeId))),
      })
    },
    async invite(spaceId, email, theirName) {
      if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new GalpiError('이 이메일로 가입한 MIG DOT 회원이 없어요')
      const userId = `preview-${email.toLowerCase()}`
      if (state.members.some(member => member.spaceId === spaceId && member.userId === userId)) throw new GalpiError('이미 이 갈피에 있는 멤버예요')
      state.members.push({ spaceId, userId, role: 'member', displayName: theirName })
    },
    async removeMember(spaceId, userId) {
      state.members = state.members.filter(member => !(member.spaceId === spaceId && member.userId === userId && member.role === 'member'))
    },
    async renameMe(spaceId, name) {
      state.members = state.members.map(member => member.spaceId === spaceId && member.userId === PREVIEW_ME ? { ...member, displayName: name } : member)
    },
    async addPlace(spaceId, draft) {
      if (draft.kakaoPlaceId && state.places.some(place => place.spaceId === spaceId && place.kakaoPlaceId === draft.kakaoPlaceId)) throw new GalpiError('이미 꽂아 둔 장소예요')
      const place: Place = { ...draft, id: id('place'), spaceId, createdBy: PREVIEW_ME, createdAt: new Date().toISOString() }
      state.places.unshift(place)
      return place
    },
    async updatePlace(placeId, patch) {
      state.places = state.places.map(place => place.id === placeId ? { ...place, ...patch } : place)
    },
    async deletePlace(placeId) {
      state.places = state.places.filter(place => place.id !== placeId)
      state.placeTags = state.placeTags.filter(link => link.placeId !== placeId)
      const goneVisits = new Set(state.visits.filter(visit => visit.placeId === placeId).map(visit => visit.id))
      state.visits = state.visits.filter(visit => !goneVisits.has(visit.id))
      const goneReviews = new Set(state.reviews.filter(review => goneVisits.has(review.visitId)).map(review => review.id))
      state.reviews = state.reviews.filter(review => !goneVisits.has(review.visitId))
      state.reviewPhotos = state.reviewPhotos.filter(photo => !goneReviews.has(photo.reviewId))
      const touched = new Set(state.stops.filter(stop => stop.placeId === placeId).map(stop => stop.courseId))
      state.stops = state.stops.filter(stop => stop.placeId !== placeId)
      for (const courseId of touched) {
        state.stops.filter(stop => stop.courseId === courseId).sort((a, b) => a.position - b.position).forEach((stop, index) => { stop.position = index + 1 })
      }
    },
    async addTag(spaceId, facet, label, kind) {
      if (state.tags.some(tag => tag.spaceId === spaceId && tag.facet === facet && tag.label === label)) throw new GalpiError('같은 이름의 태그가 이미 있어요')
      const tag: Tag = { id: id('tag'), spaceId, facet, label, kind }
      state.tags.push(tag)
      return tag
    },
    async deleteTag(tagId) {
      state.tags = state.tags.filter(tag => tag.id !== tagId)
      state.companions = state.companions.filter(item => item.tagId !== tagId)
      state.placeTags = state.placeTags.filter(link => link.tagId !== tagId)
    },
    async linkTag(_spaceId, placeId, tagId) {
      if (!state.placeTags.some(link => link.placeId === placeId && link.tagId === tagId)) state.placeTags.push({ placeId, tagId })
    },
    async unlinkTag(placeId, tagId) {
      state.placeTags = state.placeTags.filter(link => !(link.placeId === placeId && link.tagId === tagId))
    },
    async importLegacy(spaceId, plan, tags) {
      const foodTags = new Map(tags.filter(tag => tag.facet === 'category').map(tag => [tag.label, tag.id]))
      for (const label of plan.newFoods) foodTags.set(label, (await this.addTag(spaceId, 'category', label, 'mat')).id)
      for (const { food, ...draft } of plan.add) {
        const place = await this.addPlace(spaceId, draft)
        const tagId = foodTags.get(food)
        if (tagId) state.placeTags.push({ placeId: place.id, tagId })
      }
      return plan.add.length
    },
    async createCourse(spaceId, draft) {
      const now = new Date().toISOString()
      const course: Course = { ...draft, id: id('course'), spaceId, status: 'planned', createdBy: PREVIEW_ME, createdAt: now, updatedAt: now }
      state.courses.push(course)
      return course.id
    },
    async updateCourse(courseId, patch) {
      state.courses = state.courses.map(course => course.id === courseId ? { ...course, ...patch, updatedAt: new Date().toISOString() } : course)
    },
    async deleteCourse(courseId) {
      state.courses = state.courses.filter(course => course.id !== courseId)
      state.stops = state.stops.filter(stop => stop.courseId !== courseId)
      state.courseReviews = state.courseReviews.filter(review => review.courseId !== courseId)
      state.visits = state.visits.map(visit => visit.courseId === courseId ? { ...visit, courseId: null } : visit)
    },
    async saveStops(courseId, stops) {
      if (stops.length > 12) throw new GalpiError('코스에는 12곳까지 넣을 수 있어요')
      state.stops = state.stops.filter(stop => stop.courseId !== courseId)
        .concat(stops.map((stop, index) => ({ ...stop, id: id('stop'), courseId, position: index + 1 })))
      await this.updateCourse(courseId, {})
    },
    async finishCourse(courseId, visitedOn) {
      await this.updateCourse(courseId, { status: 'done', courseDate: visitedOn })
      for (const placeId of new Set(state.stops.filter(stop => stop.courseId === courseId).map(stop => stop.placeId))) {
        const existing = state.visits.find(visit => visit.courseId === courseId && visit.placeId === placeId)
        if (existing) existing.visitedOn = visitedOn
        else state.visits.push({ id: id('visit'), placeId, visitedOn, courseId, createdBy: PREVIEW_ME })
      }
    },
    async reopenCourse(courseId) {
      await this.updateCourse(courseId, { status: 'planned' })
      state.visits = state.visits.filter(visit => visit.courseId !== courseId || state.reviews.some(review => review.visitId === visit.id))
    },
    async addVisit(_spaceId, placeId, visitedOn, companions = []) {
      const visitId = id('visit')
      state.visits.unshift({ id: visitId, placeId, visitedOn, courseId: null, createdBy: PREVIEW_ME })
      for (const pick of companions) state.companions.push({ id: id('with'), visitId, userId: 'userId' in pick ? pick.userId : null, tagId: 'tagId' in pick ? pick.tagId : null })
      return visitId
    },
    async addCompanion(_spaceId, visitId, pick) {
      const userId = 'userId' in pick ? pick.userId : null, tagId = 'tagId' in pick ? pick.tagId : null
      if (state.companions.some(item => item.visitId === visitId && item.userId === userId && item.tagId === tagId)) return
      state.companions.push({ id: id('with'), visitId, userId, tagId })
    },
    async removeCompanion(companionId) {
      state.companions = state.companions.filter(item => item.id !== companionId)
    },
    async deleteVisit(visitId) {
      if (state.reviews.some(review => review.visitId === visitId)) throw new GalpiError('후기가 달린 방문은 지울 수 없어요')
      state.visits = state.visits.filter(visit => visit.id !== visitId)
    },
    async addReviewPhoto(spaceId, reviewId, photo, position) {
      if (state.reviewPhotos.filter(item => item.reviewId === reviewId).length >= 10) throw new GalpiError('후기 하나에 사진은 10장까지 올릴 수 있어요')
      const path = `${spaceId}/${reviewId}/${id('photo')}.webp`
      blobs.set(path, URL.createObjectURL(photo.blob))
      state.reviewPhotos.push({ id: id('photo'), reviewId, path, width: photo.width, height: photo.height, position, createdBy: PREVIEW_ME })
    },
    async deleteReviewPhoto(photo) {
      state.reviewPhotos = state.reviewPhotos.filter(item => item.id !== photo.id)
      const url = blobs.get(photo.path)
      if (url) URL.revokeObjectURL(url)
      blobs.delete(photo.path)
    },
    async photoUrls(paths) {
      return Object.fromEntries(paths.flatMap(path => blobs.has(path) ? [[path, blobs.get(path)!]] : []))
    },
    async saveReview(_spaceId, visitId, rating, body) {
      const updatedAt = new Date().toISOString()
      const existing = state.reviews.find(review => review.visitId === visitId && review.authorId === PREVIEW_ME)
      if (existing) Object.assign(existing, { rating, body, updatedAt })
      else state.reviews.push({ id: id('review'), visitId, authorId: PREVIEW_ME, rating, body, updatedAt })
    },
    async deleteReview(visitId) {
      const mine = state.reviews.find(review => review.visitId === visitId && review.authorId === PREVIEW_ME)
      state.reviews = state.reviews.filter(review => review !== mine)
      if (mine) state.reviewPhotos = state.reviewPhotos.filter(photo => photo.reviewId !== mine.id)
    },
    async saveCourseReview(_spaceId, courseId, rating, body) {
      const updatedAt = new Date().toISOString()
      const existing = state.courseReviews.find(review => review.courseId === courseId && review.authorId === PREVIEW_ME)
      if (existing) Object.assign(existing, { rating, body, updatedAt })
      else state.courseReviews.push({ courseId, authorId: PREVIEW_ME, rating, body, updatedAt })
    },
    async deleteCourseReview(courseId) {
      state.courseReviews = state.courseReviews.filter(review => !(review.courseId === courseId && review.authorId === PREVIEW_ME))
    },
    async listShares() {
      await tick()
      return structuredClone([...state.shares].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    },
    async sendShare(itemKind, itemId, email, message) {
      if (!/^[^@\s]+@[^@\s]+$/.test(email.trim())) throw new GalpiError('이 이메일로 가입한 MIG DOT 회원이 없어요')
      if (message.length > 200) throw new GalpiError('메시지는 200자까지 쓸 수 있어요')
      const snap = (place: Place) => placeSnapshot(place, state.placeTags.filter(link => link.placeId === place.id)
        .flatMap(link => state.tags.filter(tag => tag.id === link.tagId && tag.facet === 'category')).map(tag => ({ label: tag.label, kind: tag.kind })))
      const base = { id: id('share'), fromUser: PREVIEW_ME, toUser: 'preview-friend', toEmail: email.trim(), message: message.trim(),
        status: 'pending' as const, acceptedSpace: null, createdAt: new Date().toISOString(), respondedAt: null }
      if (itemKind === 'place') {
        const place = state.places.find(item => item.id === itemId)
        if (!place) throw new GalpiError('보낼 갈피나 코스를 찾지 못했어요')
        const fromName = state.members.find(member => member.spaceId === place.spaceId && member.userId === PREVIEW_ME)?.displayName ?? '나'
        state.shares.push({ ...base, fromName, itemKind: 'place', title: place.name, payload: snap(place) })
        return
      }
      const course = state.courses.find(item => item.id === itemId)
      if (!course) throw new GalpiError('보낼 갈피나 코스를 찾지 못했어요')
      const fromName = state.members.find(member => member.spaceId === course.spaceId && member.userId === PREVIEW_ME)?.displayName ?? '나'
      const stops = state.stops.filter(stop => stop.courseId === course.id).sort((a, b) => a.position - b.position)
        .flatMap(stop => { const place = state.places.find(item => item.id === stop.placeId); return place ? [{ start_time: stop.startTime, memo: stop.memo, place: snap(place) }] : [] })
      state.shares.push({ ...base, fromName, itemKind: 'course', title: course.title, payload: { title: course.title, course_date: course.courseDate, memo: course.memo, stops } })
    },
    async acceptShare(shareId, spaceId) {
      const share = state.shares.find(item => item.id === shareId && item.toUser === PREVIEW_ME && item.status === 'pending')
      if (!share) throw new GalpiError('이미 답했거나 취소된 공유예요')
      if (!mine(spaceId)) throw new GalpiError('내가 들어 있는 우리 갈피에만 넣을 수 있어요')
      const bring = (snapshot: PlaceSnapshot) => {
        const same = findSamePlace(state.places.filter(place => place.spaceId === spaceId), snapshot)
        if (same) return same.id
        const place: Place = { id: id('place'), spaceId, kind: snapshot.kind, name: snapshot.name, kakaoPlaceId: snapshot.kakao_place_id || null,
          kakaoCategory: snapshot.kakao_category, categoryGroup: snapshot.category_group, address: snapshot.address, roadAddress: snapshot.road_address,
          phone: snapshot.phone, lat: snapshot.lat, lng: snapshot.lng, regionSido: snapshot.region_sido, regionSigungu: snapshot.region_sigungu,
          note: snapshot.note, photoUrl: snapshot.photo_url, photoThumb: snapshot.photo_thumb, source: 'shared', sharedFrom: share.fromName,
          createdBy: PREVIEW_ME, createdAt: new Date().toISOString() }
        state.places.unshift(place)
        for (const label of snapshot.tags) {
          let tag = state.tags.find(item => item.spaceId === spaceId && item.facet === 'category' && item.label === label.label)
          if (!tag) { tag = { id: id('tag'), spaceId, facet: 'category', label: label.label, kind: label.kind }; state.tags.push(tag) }
          state.placeTags.push({ placeId: place.id, tagId: tag.id })
        }
        return place.id
      }
      let made: string
      if (share.itemKind === 'place') made = bring(share.payload)
      else {
        made = await this.createCourse(spaceId, { title: share.payload.title, courseDate: share.payload.course_date, memo: share.payload.memo })
        await this.saveStops(made, share.payload.stops.map(stop => ({ placeId: bring(stop.place), startTime: stop.start_time, memo: stop.memo })))
      }
      Object.assign(share, { status: 'accepted', acceptedSpace: spaceId, respondedAt: new Date().toISOString() })
      return made
    },
    async answerShare(shareId, status) {
      const share = state.shares.find(item => item.id === shareId && item.status === 'pending'
        && (status === 'declined' ? item.toUser === PREVIEW_ME : item.fromUser === PREVIEW_ME))
      if (!share) throw new GalpiError('이미 답했거나 취소된 공유예요')
      Object.assign(share, { status, respondedAt: new Date().toISOString() })
    },
    subscribeShares() {
      return () => {}
    },
    subscribe() {
      return () => {}
    },
  }
}
