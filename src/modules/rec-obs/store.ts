import { supabase } from '../../shared/lib/supabase'

export type StyleId = 'journal' | 'tape' | 'mmo' | 'lab' | 'rts' | 'dot' | 'fancy' | 'yokai'
export type Overlay = {
  style: StyleId
  mode: 'wide' | 'retro'
  broadcast: 'PLAYING' | 'BREAK' | 'AFK'
  game: string
  goal: string
  run: string
  best: string
  logo: boolean
  /** Id of the looping character from the sprite catalog (Pixel Journal: on the bottom bar); null shows none. */
  sprite: string | null
  current: number | null
  total: number | null
  notes: string
}
/** One entry of public/_rec-obs/sprites/catalog.json, written by local/rec-obs/sprite-strip.mjs. */
export type Sprite = { id: string; name: string; file: string; frames: number; frameMs: number; frameWidth: number; frameHeight: number }
export const spriteBase = '/_rec-obs/sprites/'

/** The built-in characters the editor offers; an unreadable catalog offers none. */
export async function loadSprites(): Promise<Sprite[]> {
  const response = await fetch(spriteBase + 'catalog.json', { cache: 'no-cache' })
  if (!response.ok) return []
  const { sprites = [] } = await response.json() as { sprites?: Sprite[] }
  return sprites
}
export type Device = { id: string; label: string; created_at: string; last_seen_at: string | null }

export const limits = { game: 40, goal: 65, run: 12, best: 60, notes: 100 } as const
/** Overlay styles in public/_rec-obs/styles/. Keep in sync with local/rec-obs/core.mjs and the DB check. */
export const styles: { id: StyleId; name: string; description: string }[] = [
  { id: 'journal', name: 'Pixel Journal', description: '판타지 MMO 상태창과 마을 장면, 캐릭터 스티커. PlayREC 기본 디자인' },
  { id: 'tape', name: 'Tape REC', description: '캠코더 화면과 카세트 라벨. 휴식은 VCR 파란 화면' },
  { id: 'mmo', name: '고전 MMO', description: '2000년대 온라인게임 창. 진행은 EXP 바, 휴식은 알림 창' },
  { id: 'lab', name: '관측 기록지', description: '모눈종이 연구 노트. 분석·공략 방송용, 휴식은 도장' },
  { id: 'rts', name: '사이버 RTS', description: '금속 콘솔과 초록 계기판. 자원 카운터와 유닛 정보, 휴식은 작전 정지' },
  { id: 'dot', name: '도트 해피니스', description: '나무 틀과 양피지의 픽셀 농장 일지. 휴식은 밤하늘 대화 상자' },
  { id: 'fancy', name: '팬시 유니버스', description: '비디오 대여점과 CRT TV의 도시 액션 게임 UI, 캐릭터 스티커. 휴식은 PLEASE STAND BY' },
  { id: 'yokai', name: '월하 요괴담', description: '달밤의 요괴 사냥. 옻칠과 금박 창, 붓글씨, 진행은 혼불. 휴식은 찻집' },
]
export const emptyOverlay: Overlay = { style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: true, sprite: null, current: null, total: null, notes: '' }
export const sampleOverlay: Overlay = { ...emptyOverlay, game: 'REC-OBS 체험', goal: '오버레이 표시 확인', run: '1', best: '첫 방송', current: 1, total: 4, notes: '- 체험 모드에서는 저장되지 않습니다' }

const fields = 'style,mode,broadcast,game,goal,run,best,logo,sprite,current,total,notes,updated_at'
/** Before 202612120001_rec_obs_sprite.sql runs there is no sprite column; loading still works without it. */
const fieldsWithoutSprite = fields.replace('sprite,', '')
const missingSprite = ({ code = '', message = '' }: { code?: string; message?: string }) =>
  (code === '42703' || code === 'PGRST204') && message.includes('sprite')

function client() {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  return supabase
}

/** The shape overlay.html renders, same as the local server's /data. */
export function toOverlayData(overlay: Overlay, liveSince: string) {
  return { ...overlay, logo: overlay.logo ? 'on' : 'off', sprite: overlay.sprite ?? '', current: overlay.current ?? '', total: overlay.total ?? 0, liveSince }
}

export async function loadOverlay(owner: string): Promise<{ overlay: Overlay; updatedAt: string | null }> {
  const select = (columns: string) => client().from('rec_obs_overlays').select(columns).eq('owner_id', owner).maybeSingle()
  let { data, error } = await select(fields)
  if (error && missingSprite(error)) ({ data, error } = await select(fieldsWithoutSprite))
  if (error) throw error
  if (!data) return { overlay: emptyOverlay, updatedAt: null }
  const { updated_at, ...overlay } = data as unknown as Overlay & { updated_at: string }
  return { overlay: { ...emptyOverlay, ...overlay }, updatedAt: updated_at }
}

export async function saveOverlay(owner: string, overlay: Overlay): Promise<string> {
  const { data, error } = await client().from('rec_obs_overlays')
    .upsert({ ...overlay, owner_id: owner }, { onConflict: 'owner_id' }).select('updated_at').single()
  if (error) throw error
  return data.updated_at as string
}

/** Explains a failed save. A missing style migration is the likely cause after new styles ship. */
export function saveErrorMessage(error: unknown): string {
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string }
  if (missingSprite({ code, message })) {
    return '데이터베이스에 캐릭터 애니메이션 열이 없습니다. Supabase SQL Editor에서 supabase/migrations/202612120001_rec_obs_sprite.sql을 실행한 뒤 다시 저장하세요.'
  }
  if (code === '23514' && message.includes('style')) {
    return '데이터베이스가 이 스타일을 아직 허용하지 않습니다. Supabase SQL Editor에서 supabase/migrations/202612140001_rec_obs_yokai_styles.sql을 실행한 뒤 다시 저장하세요.'
  }
  if ((code === 'PGRST204' || code === '42703') && message.includes('style')) {
    return '데이터베이스에 스타일 열이 없습니다. Supabase SQL Editor에서 202612040002_rec_obs_styles.sql과 202612140001_rec_obs_yokai_styles.sql을 차례로 실행하세요.'
  }
  return '저장하지 못했습니다. 연결을 확인하고 다시 시도하세요.'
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
