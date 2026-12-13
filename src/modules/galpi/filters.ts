import { categoryDetail } from './kakao-place'
import { KINDS, normalizeName, type Companion, type Kind, type Member, type Place, type PlaceTag, type Tag, type Visit } from './model'
import { placesWentWith } from './visits'

export type Tab = 'region' | 'category' | 'person'
export const TABS: Tab[] = ['region', 'category', 'person']
export const TAB_LABEL: Record<Tab, string> = { region: '지역', category: '카테고리', person: '사람' }

export type Filter = { kind: Kind | 'all'; tab: Tab; chip: string | null; q: string }
export const DEFAULT_FILTER: Filter = { kind: 'all', tab: 'region', chip: null, q: '' }

export type Chip = { id: string; label: string; count: number; level?: 1 | 2; tag?: Tag }
type Ctx = { members: Member[]; tags: Tag[]; placeTags: PlaceTag[]; visits?: Visit[]; companions?: Companion[] }

export function parseFilter(params: URLSearchParams): Filter {
  const kind = params.get('kind')
  const tab = params.get('tab')
  return {
    kind: KINDS.includes(kind as Kind) ? (kind as Kind) : 'all',
    tab: TABS.includes(tab as Tab) ? (tab as Tab) : 'region',
    chip: params.get('chip') || null,
    q: (params.get('q') ?? '').slice(0, 50),
  }
}

/** Keeps unrelated params (such as an open place) and drops the defaults so URLs stay short. */
export function writeFilter(params: URLSearchParams, filter: Filter): URLSearchParams {
  const next = new URLSearchParams(params)
  const set = (key: string, value: string | null, fallback: string | null) => {
    if (value && value !== fallback) next.set(key, value)
    else next.delete(key)
  }
  set('kind', filter.kind, 'all')
  set('tab', filter.tab, 'region')
  set('chip', filter.chip, null)
  set('q', filter.q.trim() ? filter.q : '', '')
  return next
}

export const regionKey = (place: Place) => [place.regionSido, place.regionSigungu].filter(Boolean).join(' ')
const tagIdsOf = (placeTags: PlaceTag[], placeId: string) => placeTags.filter(link => link.placeId === placeId).map(link => link.tagId)

function inKind(place: Place, kind: Filter['kind']) {
  return kind === 'all' || place.kind === kind
}

function matchesQuery(place: Place, q: string, tags: Tag[], placeTags: PlaceTag[]) {
  const needle = normalizeName(q)
  if (!needle) return true
  const own = new Set(tagIdsOf(placeTags, place.id))
  const haystack = [place.name, place.note, place.kakaoCategory, place.address, place.roadAddress,
    ...tags.filter(tag => own.has(tag.id)).map(tag => tag.label)]
  return haystack.some(text => normalizeName(text).includes(needle))
}

/** "짝꿍과 간 곳", "민지와 간 곳": the particle follows the last syllable. */
export function wentLabel(name: string) {
  return `${name}${josa(name, '과', '와')} 간 곳`
}

/** The Korean particle that fits after a name: `withFinal` after a final consonant, `without` after a vowel. */
export function josa(name: string, withFinal: string, without: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00
  return code >= 0 && code < 11172 ? (code % 28 ? withFinal : without) : `${without}(${withFinal})`
}

const wentWith = (ctx: Ctx, chip: string) => placesWentWith(chip.startsWith('w:') ? `u:${chip.slice(2)}` : chip, ctx.visits ?? [], ctx.companions ?? [])

export function matchesChip(place: Place, chip: string, ctx: Ctx): boolean {
  if (chip.startsWith('r:')) {
    const key = regionKey(place), want = chip.slice(2)
    return key === want || key.startsWith(`${want} `)
  }
  if (chip.startsWith('k:')) return categoryDetail(place.kakaoCategory) === chip.slice(2)
  if (chip.startsWith('m:')) return place.createdBy === chip.slice(2)
  // A person tag also matches places someone went to with that person.
  if (chip.startsWith('t:')) return ctx.placeTags.some(link => link.placeId === place.id && link.tagId === chip.slice(2))
    || wentWith(ctx, chip).has(place.id)
  if (chip.startsWith('w:')) return wentWith(ctx, chip).has(place.id)
  return true
}

/** Places that pass the 갈래, the search text and the chosen chip. */
export function applyFilter(places: Place[], filter: Filter, ctx: Ctx): Place[] {
  return places.filter(place => inKind(place, filter.kind)
    && matchesQuery(place, filter.q, ctx.tags, ctx.placeTags)
    && (!filter.chip || matchesChip(place, filter.chip, ctx)))
}

function counted(entries: Map<string, { label: string; count: number; level?: 1 | 2; tag?: Tag }>): Chip[] {
  return [...entries].map(([id, chip]) => ({ id, ...chip }))
}

/** Chips for the current tab, counted over the places left by the 갈래 and the search text. */
export function chipsFor(places: Place[], filter: Filter, ctx: Ctx): Chip[] {
  const pool = places.filter(place => inKind(place, filter.kind) && matchesQuery(place, filter.q, ctx.tags, ctx.placeTags))
  const tagCount = (tag: Tag) => pool.filter(place => ctx.placeTags.some(link => link.placeId === place.id && link.tagId === tag.id)).length

  if (filter.tab === 'region') {
    const chosenSido = filter.chip?.startsWith('r:') ? filter.chip.slice(2).split(' ')[0] : null
    const sido = new Map<string, { label: string; count: number; level: 1 }>()
    const sigungu = new Map<string, { label: string; count: number; level: 2 }>()
    for (const place of pool) {
      if (!place.regionSido) continue
      const top = sido.get(`r:${place.regionSido}`) ?? { label: place.regionSido, count: 0, level: 1 as const }
      top.count++
      sido.set(`r:${place.regionSido}`, top)
      if (place.regionSido === chosenSido && place.regionSigungu) {
        const id = `r:${regionKey(place)}`
        const sub = sigungu.get(id) ?? { label: place.regionSigungu, count: 0, level: 2 as const }
        sub.count++
        sigungu.set(id, sub)
      }
    }
    const byCount = (a: Chip, b: Chip) => b.count - a.count || a.label.localeCompare(b.label, 'ko')
    return [...counted(sido).sort(byCount), ...counted(sigungu).sort(byCount)]
  }

  if (filter.tab === 'category') {
    const tags = ctx.tags.filter(tag => (tag.facet === 'category' || tag.facet === 'custom')
      && (filter.kind === 'all' || !tag.kind || tag.kind === filter.kind))
    const tagChips = tags.map(tag => ({ id: `t:${tag.id}`, label: tag.label, count: tagCount(tag), tag }))
      .sort((a, b) => Number(b.tag.facet === 'category') - Number(a.tag.facet === 'category') || b.count - a.count || a.label.localeCompare(b.label, 'ko'))
    const auto = new Map<string, { label: string; count: number }>()
    for (const place of pool) {
      const detail = categoryDetail(place.kakaoCategory)
      if (!detail) continue
      const chip = auto.get(`k:${detail}`) ?? { label: detail, count: 0 }
      chip.count++
      auto.set(`k:${detail}`, chip)
    }
    return [...tagChips, ...counted(auto).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'))]
  }

  const memberChips = ctx.members.map(member => ({
    id: `m:${member.userId}`, label: `${member.displayName}의 갈피`,
    count: pool.filter(place => place.createdBy === member.userId).length,
  }))
  const wentChips = ctx.members.map(member => ({
    id: `w:${member.userId}`, label: wentLabel(member.displayName),
    count: pool.filter(place => matchesChip(place, `w:${member.userId}`, ctx)).length,
  })).filter(chip => chip.count > 0)
  const personTags = ctx.tags.filter(tag => tag.facet === 'person')
    .map(tag => ({ id: `t:${tag.id}`, label: tag.label, count: pool.filter(place => matchesChip(place, `t:${tag.id}`, ctx)).length, tag }))
  return [...memberChips, ...wentChips, ...personTags]
}

export function kindCounts(places: Place[]): Record<Kind | 'all', number> {
  const counts = { all: places.length, mat: 0, bol: 0, nol: 0, swim: 0 }
  for (const place of places) counts[place.kind]++
  return counts
}
