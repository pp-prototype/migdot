// Checks the Wear & Out cloud store against an in-memory stand-in for Supabase (no network).
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import console from 'node:console'
import { URL, fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const memory = new Map()
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) }

// Fake Supabase: one table row per owner with revision matching, and a storage bucket.
function fake() {
  const rows = new Map(), objects = new Map(), log = []
  const query = () => {
    const q = { filters: {}, op: 'select' }
    const run = async () => {
      if (q.op === 'insert') {
        if (rows.has(q.values.owner_id)) return { data: null, error: { message: 'duplicate' } }
        rows.set(q.values.owner_id, { ...q.values }); return { data: { revision: q.values.revision }, error: null }
      }
      const row = rows.get(q.filters.owner_id)
      if (q.op === 'update') {
        if (!row || (q.filters.revision && row.revision !== q.filters.revision)) return { data: null, error: null }
        Object.assign(row, q.values); return { data: { revision: row.revision }, error: null }
      }
      return { data: row ? { wardrobe: JSON.parse(JSON.stringify(row.wardrobe)), revision: row.revision } : null, error: null }
    }
    Object.assign(q, {
      select() { return q }, eq(k, v) { q.filters[k] = v; return q },
      insert(v) { q.op = 'insert'; q.values = v; return q }, update(v) { q.op = 'update'; q.values = v; return q },
      maybeSingle: run,
    })
    return q
  }
  return { rows, objects, log, client: {
    from: () => query(),
    storage: { from: () => ({
      async upload(path, blob) { objects.set(path, blob.size); log.push(['upload', path]); return { error: null } },
      async remove(paths) { paths.forEach(p => objects.delete(p)); log.push(['remove', ...paths]); return { error: null } },
      async createSignedUrls(paths) { return { data: paths.map(path => ({ path, signedUrl: 'https://signed/' + path })), error: null } },
    }) },
  } }
}

const vite = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const { cloudStore, photoRefs, WardrobeConflict } = await vite.ssrLoadModule('/src/modules/wear-and-out/store.ts')
  const owner = 'u1', key = 'migdot:wear-and-out:v1:u1'
  const png = 'data:image/webp;base64,' + Buffer.from('cutout').toString('base64')
  const raw = 'data:image/webp;base64,' + Buffer.from('original').toString('base64')
  const item = { id: 'i1', name: '셔츠', category: 'top', color: '#fff', fit: '', warmth: '', min: null, max: null, photo: png, originalPhoto: raw, photoEdited: true }
  memory.set(key, JSON.stringify({ items: [item], wears: [{ id: 'w1', date: '2026-12-01', outfit: { top: { ...item, originalPhoto: undefined } }, weather: null, feel: '', note: '' }], presets: [], profile: { shape: 'straight', face: 'oval' }, samplesAdded: true }))

  // 1. First cloud load moves the local wardrobe up; the shared cutout uploads once.
  const f = fake()
  const store = cloudStore(owner, key, f.client)
  const loaded = await store.load()
  assert.equal(f.log.filter(e => e[0] === 'upload').length, 2, 'cutout + original uploaded once each')
  assert.ok(loaded.items[0].photo.startsWith('storage:u1/i1/'))
  assert.equal(loaded.wears[0].outfit.top.photo, loaded.items[0].photo, 'record points at the same stored cutout')
  assert.ok(f.rows.get(owner), 'row created')
  assert.ok(!JSON.stringify(f.rows.get(owner).wardrobe).includes('data:'), 'no data URLs in the row')
  assert.ok(memory.get(key), 'local copy kept as backup')

  // 2. A second load reads the row and does not migrate again.
  const again = cloudStore(owner, key, f.client)
  await again.load()
  assert.equal(f.log.filter(e => e[0] === 'upload').length, 2)

  // 3. Stale revision: another device saved in between.
  await again.save({ ...loaded, presets: [{ id: 'p', outfit: {}, createdAt: '' }] })
  await assert.rejects(store.save(loaded), WardrobeConflict)

  // 4. Deleting the item keeps the cutout a record still shows, drops the original.
  const before = await cloudStore(owner, key, f.client).load()
  const after = { ...before, items: [] }
  const kept = photoRefs(after)
  const unused = [...photoRefs(before)].filter(ref => !kept.has(ref))
  assert.deepEqual(unused, [before.items[0].originalPhoto])

  // 5. storePhotos uploads only data URLs and resolve signs stored paths.
  const fresh = cloudStore(owner, key, f.client)
  const { item: stored, added } = await fresh.storePhotos({ ...item, id: 'i2', boardPhoto: '/wear-and-out/x.webp' })
  assert.equal(added.length, 2); assert.equal(stored.boardPhoto, '/wear-and-out/x.webp')
  const urls = await fresh.resolve([stored.photo, '/wear-and-out/x.webp'])
  assert.deepEqual(Object.keys(urls), [stored.photo])

  // 6. No local wardrobe: a new account starts empty and saves by inserting.
  const g = fake()
  const blank = cloudStore('u2', 'none', g.client)
  const start = await blank.load()
  assert.equal(g.rows.size, 0)
  await blank.save(start)
  assert.ok(g.rows.get('u2'))
  console.log('PASS cloud store: migration, reload, conflict, photo cleanup, uploads, new account')
} finally { await vite.close() }
