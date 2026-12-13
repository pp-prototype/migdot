import type { Companion, CompanionPick, Member, Review, Tag, Visit } from './model'

/** How a companion reads on screen: the member's name in this space, or the person tag's label. */
export function companionLabel(companion: Pick<Companion, 'userId' | 'tagId'>, members: Member[], tags: Tag[]) {
  if (companion.userId) return members.find(member => member.userId === companion.userId)?.displayName ?? '떠난 멤버'
  return tags.find(tag => tag.id === companion.tagId)?.label ?? ''
}

export const pickKey = (pick: CompanionPick) => ('userId' in pick ? `u:${pick.userId}` : `t:${pick.tagId}`)
export const companionKey = (companion: Pick<Companion, 'userId' | 'tagId'>) => (companion.userId ? `u:${companion.userId}` : `t:${companion.tagId}`)

/** Visits per place. */
export function visitCounts(visits: Visit[]) {
  const counts = new Map<string, number>()
  for (const visit of visits) counts.set(visit.placeId, (counts.get(visit.placeId) ?? 0) + 1)
  return counts
}

export type PlaceSummary = {
  count: number
  last: string | null
  /** Everyone who went at least once, most often first. */
  people: { key: string; label: string; times: number }[]
  /** Everyone's reviews of this place. */
  rating: Rating | null
  myAverage: number | null
  /** My reviews on this place, newest visit first. */
  mine: { visit: Visit; review: Review }[]
}

export function placeSummary(placeId: string, data: { visits: Visit[]; reviews: Review[]; companions: Companion[]; members: Member[]; tags: Tag[] }, me: string): PlaceSummary {
  const visits = data.visits.filter(visit => visit.placeId === placeId).sort((a, b) => b.visitedOn.localeCompare(a.visitedOn))
  const ids = new Set(visits.map(visit => visit.id))
  const people = new Map<string, { key: string; label: string; times: number }>()
  for (const companion of data.companions) {
    if (!ids.has(companion.visitId)) continue
    const key = companionKey(companion)
    const label = companionLabel(companion, data.members, data.tags)
    if (!label) continue
    const entry = people.get(key) ?? { key, label, times: 0 }
    entry.times++
    people.set(key, entry)
  }
  const mine = visits.flatMap(visit => {
    const review = data.reviews.find(item => item.visitId === visit.id && item.authorId === me)
    return review ? [{ visit, review }] : []
  })
  return {
    count: visits.length,
    last: visits[0]?.visitedOn ?? null,
    rating: placeRatings(visits, data.reviews).get(placeId) ?? null,
    people: [...people.values()].sort((a, b) => b.times - a.times || a.label.localeCompare(b.label, 'ko')),
    myAverage: mine.length ? Math.round(mine.reduce((sum, item) => sum + item.review.rating, 0) / mine.length * 10) / 10 : null,
    mine,
  }
}

/** Places someone went to: a member (`u:<id>`) or a person tag (`t:<id>`). */
export function placesWentWith(key: string, visits: Visit[], companions: Companion[]) {
  const visitIds = new Set(companions.filter(companion => companionKey(companion) === key).map(companion => companion.visitId))
  return new Set(visits.filter(visit => visitIds.has(visit.id)).map(visit => visit.placeId))
}

export type Rating = { average: number; count: number }

/** Everyone's place reviews per place: the average rating (one decimal) and how many reviews it comes from. */
export function placeRatings(visits: Visit[], reviews: Review[]) {
  const placeOf = new Map(visits.map(visit => [visit.id, visit.placeId]))
  const sums = new Map<string, { total: number; count: number }>()
  for (const review of reviews) {
    const placeId = placeOf.get(review.visitId)
    if (!placeId) continue
    const sum = sums.get(placeId) ?? { total: 0, count: 0 }
    sum.total += review.rating
    sum.count++
    sums.set(placeId, sum)
  }
  return new Map([...sums].map(([placeId, sum]) => [placeId, { average: Math.round(sum.total / sum.count * 10) / 10, count: sum.count } satisfies Rating]))
}

/** "4.0", "4.3": always one decimal so a column of ratings lines up. */
export const formatRating = (average: number) => average.toFixed(1)
