import { supabase } from '../../shared/lib/supabase'

export type Overlay = {
  mode: 'wide' | 'retro'
  broadcast: 'PLAYING' | 'BREAK' | 'AFK'
  game: string
  goal: string
  run: string
  best: string
  logo: boolean
  current: number | null
  total: number | null
  notes: string
}
export type Device = { id: string; label: string; created_at: string; last_seen_at: string | null }

export const limits = { game: 40, goal: 65, run: 12, best: 60, notes: 100 } as const
export const emptyOverlay: Overlay = { mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: true, current: null, total: null, notes: '' }
export const sampleOverlay: Overlay = { ...emptyOverlay, game: 'REC-OBS 체험', goal: '오버레이 표시 확인', run: '1', best: '첫 방송', current: 1, total: 4, notes: '- 체험 모드에서는 저장되지 않습니다' }

const fields = 'mode,broadcast,game,goal,run,best,logo,current,total,notes,updated_at'

function client() {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  return supabase
}

/** The shape overlay.html renders, same as the local server's /data. */
export function toOverlayData(overlay: Overlay) {
  return { ...overlay, logo: overlay.logo ? 'on' : 'off', current: overlay.current ?? '', total: overlay.total ?? 0 }
}

export async function loadOverlay(owner: string): Promise<{ overlay: Overlay; updatedAt: string | null }> {
  const { data, error } = await client().from('rec_obs_overlays').select(fields).eq('owner_id', owner).maybeSingle()
  if (error) throw error
  if (!data) return { overlay: emptyOverlay, updatedAt: null }
  const { updated_at, ...overlay } = data as Overlay & { updated_at: string }
  return { overlay: { ...emptyOverlay, ...overlay }, updatedAt: updated_at }
}

export async function saveOverlay(owner: string, overlay: Overlay): Promise<string> {
  const { data, error } = await client().from('rec_obs_overlays')
    .upsert({ ...overlay, owner_id: owner }, { onConflict: 'owner_id' }).select('updated_at').single()
  if (error) throw error
  return data.updated_at as string
}

export async function listDevices(): Promise<Device[]> {
  const { data, error } = await client().from('rec_obs_devices').select('id,label,created_at,last_seen_at').order('created_at')
  if (error) throw error
  return data ?? []
}

/** Returns the new device key. It is shown once; only its hash is stored. */
export async function createDevice(label: string): Promise<string> {
  const { data, error } = await client().rpc('rec_obs_create_device', { device_label: label })
  if (error) throw error
  return data as string
}

export async function deleteDevice(id: string) {
  const { error } = await client().from('rec_obs_devices').delete().eq('id', id)
  if (error) throw error
}

/** Marks this browser as the linked computer. Only controls the Launch button; not a security boundary. */
const markerKey = (owner: string) => `rec-obs:linked-device:${owner}`
export const linkedDevice = {
  get: (owner: string) => { try { return localStorage.getItem(markerKey(owner)) } catch { return null } },
  set: (owner: string, id: string) => { try { localStorage.setItem(markerKey(owner), id) } catch { /* storage blocked */ } },
  clear: (owner: string) => { try { localStorage.removeItem(markerKey(owner)) } catch { /* storage blocked */ } },
}

export function setupCommand(key: string) {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
  const publishable = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''
  return `npm run rec-obs:setup -- --key ${key} --url ${url} --publishable ${publishable}`
}

/** A device seen within two minutes is probably running; the server records at most once a minute. */
export function seenRecently(device: Device, now = Date.now()) {
  return device.last_seen_at !== null && now - Date.parse(device.last_seen_at) < 2 * 60_000
}
