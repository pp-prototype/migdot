import { supabase } from '../../shared/lib/supabase'
import type { LegacyPlan } from './legacy'
import type { Facet, Kind, Member, Place, PlaceDraft, PlacePatch, PlaceTag, Space, SpaceData, Tag } from './model'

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
  /** Calls back when another member changes the space. Returns the unsubscribe function. */
  subscribe(spaceId: string, onChange: () => void): () => void
}

export class GalpiError extends Error {}

type PgError = { code?: string; message?: string }
function explain(error: PgError | null | undefined, fallback: string): GalpiError {
  const message = error?.message ?? ''
  if (message.includes('galpi:no-member')) return new GalpiError('이 이메일로 가입한 MIG DOT 회원이 없어요')
  if (message.includes('galpi:no-grant')) return new GalpiError('이 회원에게 갈피 권한이 없어요. 권한 관리에서 먼저 갈피 권한을 주세요')
  if (message.includes('galpi:already-member')) return new GalpiError('이미 이 갈피에 있는 멤버예요')
  if (error?.code === '23505') return new GalpiError(message.includes('galpi_tags') ? '같은 이름의 태그가 이미 있어요' : '이미 꽂아 둔 장소예요')
  if (error?.code === '42501') return new GalpiError('이 갈피에 접근할 권한이 없어요')
  if (error?.code === '23514') return new GalpiError('입력한 내용의 길이나 형식을 확인해 주세요')
  return new GalpiError(fallback)
}

/* ---------- Supabase ---------- */

type PlaceRow = { id: string; space_id: string; kind: Kind; name: string; kakao_place_id: string | null; kakao_category: string; category_group: string
  address: string; road_address: string; phone: string; lat: number; lng: number; region_sido: string; region_sigungu: string; note: string; photo_url: string; photo_thumb: string
  source: Place['source']; created_by: string; created_at: string }
const placeColumns = 'id,space_id,kind,name,kakao_place_id,kakao_category,category_group,address,road_address,phone,lat,lng,region_sido,region_sigungu,note,photo_url,photo_thumb,source,created_by,created_at'

const fromPlaceRow = (row: PlaceRow): Place => ({
  id: row.id, spaceId: row.space_id, kind: row.kind, name: row.name, kakaoPlaceId: row.kakao_place_id, kakaoCategory: row.kakao_category,
  categoryGroup: row.category_group, address: row.address, roadAddress: row.road_address, phone: row.phone, lat: row.lat, lng: row.lng,
  regionSido: row.region_sido, regionSigungu: row.region_sigungu, note: row.note, photoUrl: row.photo_url ?? '', photoThumb: row.photo_thumb ?? '', source: row.source, createdBy: row.created_by, createdAt: row.created_at,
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
      return {
        space: space as Space,
        members: (members as { space_id: string; user_id: string; role: Member['role']; display_name: string }[])
          .map(row => ({ spaceId: row.space_id, userId: row.user_id, role: row.role, displayName: row.display_name })),
        places: (places as unknown as PlaceRow[]).map(fromPlaceRow),
        tags: (tags as TagRow[]).map(fromTagRow),
        placeTags: (links as { place_id: string; tag_id: string }[]).map(row => ({ placeId: row.place_id, tagId: row.tag_id })),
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
      await check(db.from('galpi_places').delete().eq('id', placeId), '지우지 못했어요')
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
    subscribe(spaceId, onChange) {
      const channel = db.channel(`galpi:${spaceId}`)
      for (const table of ['galpi_members', 'galpi_places', 'galpi_tags', 'galpi_place_tags']) {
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

type Memory = { spaces: Space[]; members: Member[]; places: Place[]; tags: Tag[]; placeTags: PlaceTag[] }

export function previewBackend(seed: Memory): GalpiBackend {
  const state: Memory = structuredClone(seed)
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
    },
    async addTag(spaceId, facet, label, kind) {
      if (state.tags.some(tag => tag.spaceId === spaceId && tag.facet === facet && tag.label === label)) throw new GalpiError('같은 이름의 태그가 이미 있어요')
      const tag: Tag = { id: id('tag'), spaceId, facet, label, kind }
      state.tags.push(tag)
      return tag
    },
    async deleteTag(tagId) {
      state.tags = state.tags.filter(tag => tag.id !== tagId)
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
    subscribe() {
      return () => {}
    },
  }
}
