import { supabase } from '../../shared/lib/supabase'
import { randomId } from '../../shared/lib/uuid'
import { emptyWardrobe, normalizeWardrobe, readWardrobe, type Item, type Wardrobe } from './wardrobe'

/** Photo values in a wardrobe: app art (`/wear-and-out/…`), cloud photos (`storage:<path>`) or, in local preview, data URLs. */
export const cloudPhoto = 'storage:'
const bucket = 'wear-and-out'
const table = 'wear_and_out_wardrobes'
// Signed URLs outlive a long session; the page re-signs well before they expire.
export const signedFor = 60 * 60 * 24

export class WardrobeConflict extends Error {}

export type WardrobeStore = {
  load(): Promise<Wardrobe>
  save(next: Wardrobe): Promise<void>
  /** Moves an item's data-URL photos into storage. `added` lists what to remove if the save then fails. */
  storePhotos(item: Item): Promise<{ item: Item; added: string[] }>
  removePhotos(refs: string[]): Promise<void>
  /** Viewable URLs for stored photos. */
  resolve(refs: string[]): Promise<Record<string, string>>
}

const photoFields = ['photo', 'boardPhoto', 'originalPhoto'] as const

/** Every stored photo the wardrobe still uses, worn snapshots included: a deleted item's photo stays while a record shows it. */
export function photoRefs(wardrobe: Wardrobe) {
  const refs = new Set<string>()
  const add = (item: Item) => {
    for (const field of photoFields) if (item[field]?.startsWith(cloudPhoto)) refs.add(item[field]!)
  }
  wardrobe.items.forEach(add)
  for (const wear of wardrobe.wears) Object.values(wear.outfit).forEach(add)
  return refs
}

export function localStore(key: string): WardrobeStore {
  return {
    async load() { return readWardrobe(key) },
    async save(next) { localStorage.setItem(key, JSON.stringify(next)) },
    async storePhotos(item) { return { item, added: [] } },
    async removePhotos() {},
    async resolve() { return {} },
  }
}

function dataBlob(value: string) {
  const [head, body] = value.split(',', 2)
  const type = /^data:([^;,]+)/.exec(head)?.[1] ?? 'image/webp'
  const bytes = Uint8Array.from(atob(body), char => char.charCodeAt(0))
  return new Blob([bytes], { type })
}

/**
 * The account's wardrobe in Supabase. On the first visit with no saved row, a wardrobe this
 * browser kept locally (`legacyKey`) is moved up, photos included; the local copy stays as a backup.
 */
export function cloudStore(owner: string, legacyKey: string, connection = supabase): WardrobeStore {
  let revision: string | null = null
  const client = () => {
    if (!connection) throw new Error('저장소에 연결할 수 없습니다.')
    return connection
  }

  async function upload(itemId: string, value: string) {
    const blob = dataBlob(value)
    const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : 'webp'
    const path = `${owner}/${itemId}/${randomId()}.${extension}`
    const { error } = await client().storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: false })
    if (error) throw error
    return cloudPhoto + path
  }

  async function removePhotos(refs: string[]) {
    const paths = refs.filter(ref => ref.startsWith(cloudPhoto)).map(ref => ref.slice(cloudPhoto.length))
    if (!paths.length) return
    const { error } = await client().storage.from(bucket).remove(paths)
    if (error) throw error
  }

  async function read() {
    const { data, error } = await client().from(table).select('wardrobe,revision').eq('owner_id', owner).maybeSingle()
    if (error) throw error
    return data as { wardrobe: Wardrobe; revision: string } | null
  }

  async function save(next: Wardrobe) {
    const id = randomId()
    const values = { revision: id, wardrobe: next }
    const write = revision
      ? client().from(table).update(values).eq('owner_id', owner).eq('revision', revision)
      : client().from(table).insert({ ...values, owner_id: owner })
    const { data, error } = await write.select('revision').maybeSingle()
    if (data?.revision === id) {
      revision = id
      return
    }
    const current = await read()
    // The write may have committed even if its response was lost.
    if (current?.revision === id) {
      revision = id
      return
    }
    if ((current?.revision ?? null) !== revision) throw new WardrobeConflict()
    throw error ?? new Error('저장이 완료되지 않았습니다.')
  }

  async function migrate(): Promise<Wardrobe | null> {
    if (!localStorage.getItem(legacyKey)) return null
    const legacy = readWardrobe(legacyKey)
    const uploaded = new Map<string, string>()
    const moveItem = async (item: Item) => {
      const moved = { ...item }
      for (const field of photoFields) {
        const value = item[field]
        if (!value?.startsWith('data:')) continue
        if (!uploaded.has(value)) uploaded.set(value, await upload(item.id, value))
        moved[field] = uploaded.get(value)!
      }
      return moved
    }
    try {
      const items: Item[] = []
      for (const item of legacy.items) items.push(await moveItem(item))
      const wears = []
      for (const wear of legacy.wears) {
        const outfit: typeof wear.outfit = {}
        for (const [slot, item] of Object.entries(wear.outfit)) outfit[slot as keyof typeof outfit] = await moveItem(item)
        wears.push({ ...wear, outfit })
      }
      const next = { ...legacy, items, wears }
      await save(next)
      return next
    } catch (error) {
      await removePhotos([...uploaded.values()]).catch(() => undefined)
      throw error
    }
  }

  return {
    async load() {
      const saved = await read()
      if (saved) {
        revision = saved.revision
        return normalizeWardrobe(saved.wardrobe)
      }
      try {
        return await migrate() ?? emptyWardrobe
      } catch (error) {
        // Another tab created the row first: use it.
        if (!(error instanceof WardrobeConflict)) throw error
        const current = await read()
        if (!current) throw error
        revision = current.revision
        return normalizeWardrobe(current.wardrobe)
      }
    },
    save,
    async storePhotos(item) {
      const stored = { ...item }
      const added: string[] = []
      try {
        for (const field of photoFields) {
          const value = item[field]
          if (!value?.startsWith('data:')) continue
          stored[field] = await upload(item.id, value)
          added.push(stored[field]!)
        }
      } catch (error) {
        await removePhotos(added).catch(() => undefined)
        throw error
      }
      return { item: stored, added }
    },
    removePhotos,
    async resolve(refs) {
      const paths = refs.filter(ref => ref.startsWith(cloudPhoto)).map(ref => ref.slice(cloudPhoto.length))
      if (!paths.length) return {}
      const { data, error } = await client().storage.from(bucket).createSignedUrls(paths, signedFor)
      if (error) throw error
      return Object.fromEntries(data.flatMap(entry => entry.path && entry.signedUrl ? [[cloudPhoto + entry.path, entry.signedUrl]] : []))
    },
  }
}
