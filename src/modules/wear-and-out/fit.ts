import { measureLabels, measuresOf, type Item } from './wardrobe'

/** Differences from the reference item's size chart, for the measurements both have. */
export function fitDiff(item: Item, reference: Item) {
  const parts = measuresOf(item.category).flatMap(key => {
    const mine = item.measure?.[key]
    const theirs = reference.measure?.[key]
    if (!mine || !theirs) return []
    const diff = Math.round((mine - theirs) * 2) / 2
    return [{ key, diff, text: `${measureLabels[key]} ${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)}` }]
  })
  if (!parts.length) return undefined
  return parts.every(part => Math.abs(part.diff) < 1) ? '기준 옷과 거의 같아요' : parts.map(part => part.text).join(' · ')
}
