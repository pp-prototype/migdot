import type { Category, Item, Priority } from './wardrobe'

export const isWish = (item: Item) => item.status === 'planned'
const owned = (items: Item[], except: Item) => items.filter(item => !isWish(item) && item.photoEdited && item.id !== except.id)

// What a new piece is worn with: a full outfit is a top, a bottom and shoes; an outer goes over all three.
const wornWith: Record<Category, Category[]> = {
  top: ['bottom', 'shoes'],
  bottom: ['top', 'shoes'],
  shoes: ['top', 'bottom'],
  outer: ['top', 'bottom', 'shoes'],
}

/** How many outfits the owned wardrobe could make with this piece added. */
export function newOutfits(item: Item, items: Item[]) {
  const mine = owned(items, item)
  return wornWith[item.category].reduce((count, category) => count * mine.filter(other => other.category === category).length, 1)
}

function rgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

/** An owned piece of the same category in a close color: buying this may add little. */
export function similarOwned(item: Item, items: Item[]) {
  if (!/^#[0-9a-f]{6}$/i.test(item.color)) return undefined
  const color = rgb(item.color)
  return owned(items, item).find(other => other.category === item.category && /^#[0-9a-f]{6}$/i.test(other.color)
    && rgb(other.color).every((channel, index) => Math.abs(channel - color[index]) <= 40))
}

const rank: Record<Priority, number> = { high: 0, normal: 1, low: 2 }
export type WishSort = 'priority' | 'added' | 'price'
export function sortWishes(items: Item[], sort: WishSort) {
  const added = (item: Item) => item.addedAt ?? ''
  return [...items].sort((a, b) => sort === 'price'
    ? (a.price ?? Infinity) - (b.price ?? Infinity)
    : sort === 'added'
      ? added(b).localeCompare(added(a))
      : rank[a.priority ?? 'normal'] - rank[b.priority ?? 'normal'] || added(b).localeCompare(added(a)))
}

export const won = (value: number) => `${new Intl.NumberFormat('ko-KR').format(value)}원`

/** Only web links are kept, so a stored link can never run script when opened. */
export function shopLink(value: string) {
  try {
    const url = new URL(value.trim())
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined
  } catch {
    return undefined
  }
}
