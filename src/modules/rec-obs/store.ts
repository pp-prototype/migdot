import { supabase } from '../../shared/lib/supabase'

export type StyleId = 'journal' | 'tape' | 'mmo' | 'lab' | 'rts' | 'dot' | 'fancy' | 'yokai'
/** The styles offered in the picker (service card, item 5): Journal first, then Fancy and Yokai. The rest stay servable. */
export const offeredStyles: readonly StyleId[] = ['journal', 'fancy', 'yokai']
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
  /** Milestones written by hand, oldest first. The overlay pops a new one and logs the latest. */
  milestones: Milestone[]
}
export type Milestone = { id: string; text: string; at: string }
export const milestoneLimit = { text: 40, count: 300 } as const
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
/** One game's board, kept so switching games restores it (rec_obs_games). nextNote never reaches the overlay. */
export type Board = Pick<Overlay, 'game' | 'goal' | 'run' | 'best' | 'current' | 'total' | 'notes' | 'milestones'> & { nextNote: string }
export type SavedBoard = Board & { updatedAt: string | null }
export const nextNoteLimit = 200
export const boardOf = (overlay: Overlay, nextNote = ''): Board => ({
  game: overlay.game, goal: overlay.goal, run: overlay.run, best: overlay.best, current: overlay.current, total: overlay.total, notes: overlay.notes,
  milestones: overlay.milestones, nextNote,
})
export const sameGame = (a: string, b: string) => a.trim() === b.trim()

export const emptyOverlay: Overlay = { style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: true, sprite: null, current: null, total: null, notes: '', milestones: [] }
export const sampleOverlay: Overlay = {
  ...emptyOverlay, game: '별의 탑', goal: '100층 정상까지 오르기', run: '12', best: '47층 · 수문장 격파', current: 47, total: 100, notes: '오늘은 50층 보스까지',
  milestones: [
    { id: 'sample-1', text: '첫 보스 클리어', at: '2026-12-10T12:20:00Z' },
    { id: 'sample-2', text: '30층 돌파', at: '2026-12-17T13:05:00Z' },
    { id: 'sample-3', text: '47층 수문장 격파', at: '2026-12-23T13:40:00Z' },
  ],
}
/** Trial boards: two games so switching and the Launch line can be tried without an account. */
export const sampleBoards: SavedBoard[] = [
  { ...boardOf(sampleOverlay, '50층 보스 전에 포션 20개 채우기'), updatedAt: '2026-12-23T13:00:00Z' },
  { game: '마을 농장 이야기', goal: '첫 겨울 나기', run: '3', best: '호박 금상', current: 21, total: 28, notes: '', nextNote: '겨울 축제 전에 사과나무 심기', updatedAt: '2026-12-20T13:00:00Z',
    milestones: [{ id: 'sample-4', text: '호박 축제 금상', at: '2026-12-20T12:50:00Z' }] },
]

const fields = ['style', 'mode', 'broadcast', 'game', 'goal', 'run', 'best', 'logo', 'sprite', 'current', 'total', 'notes', 'milestones', 'updated_at']
type DbError = { code?: string; message?: string }
const missingColumn = (column: string) => ({ code = '', message = '' }: DbError) =>
  (code === '42703' || code === 'PGRST204') && message.includes(column)
/** Before 202612120001_rec_obs_sprite.sql runs there is no sprite column; loading still works without it. */
const missingSprite = missingColumn('sprite')
/** Before 202612240002_rec_obs_milestones.sql runs there is no milestones column; loading and saving still work. */
const missingMilestones = missingColumn('milestones')

function client() {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  return supabase
}

/** The shape overlay.html renders, same as the local server's /data. */
export function toOverlayData(overlay: Overlay, liveSince: string) {
  return { ...overlay, logo: overlay.logo ? 'on' : 'off', sprite: overlay.sprite ?? '', current: overlay.current ?? '', total: overlay.total ?? 0, liveSince }
}

export async function loadOverlay(owner: string): Promise<{ overlay: Overlay; updatedAt: string | null; milestones: boolean }> {
  let columns = fields
  const select = () => client().from('rec_obs_overlays').select(columns.join(',')).eq('owner_id', owner).maybeSingle()
  let { data, error } = await select()
  // An older database may lack either column; the error names one at a time, so drop it and ask again.
  for (let tries = 0; error && tries < 2; tries++) {
    const column = missingMilestones(error) ? 'milestones' : missingSprite(error) ? 'sprite' : null
    if (!column) break
    columns = columns.filter(name => name !== column)
    ;({ data, error } = await select())
  }
  if (error) throw error
  const milestones = columns.includes('milestones')
  if (!data) return { overlay: emptyOverlay, updatedAt: null, milestones }
  const { updated_at, ...overlay } = data as unknown as Overlay & { updated_at: string }
  return { overlay: { ...emptyOverlay, ...overlay, milestones: Array.isArray(overlay.milestones) ? overlay.milestones : [] }, updatedAt: updated_at, milestones }
}

const missingGames = ({ code = '', message = '' }: { code?: string; message?: string }) =>
  code === '42P01' || code === 'PGRST205' || (code === 'PGRST202' && message.includes('rec_obs_games'))
export const gamesMigration = 'supabase/migrations/202612240001_rec_obs_games.sql'
export const milestonesMigration = 'supabase/migrations/202612240002_rec_obs_milestones.sql'

type GameRow = { game: string; goal: string; run: string; best: string; current: number | null; total: number | null; notes: string; next_note: string; milestones: Milestone[] | null; updated_at: string }
/** Saved boards, most recent first. Before the games migration runs there are none, and missing is true. */
export async function loadBoards(): Promise<{ boards: SavedBoard[]; missing: boolean }> {
  const { data, error } = await client().from('rec_obs_games').select('game,goal,run,best,current,total,notes,next_note,milestones,updated_at').order('updated_at', { ascending: false })
  if (error && missingGames(error)) return { boards: [], missing: true }
  if (error) throw error
  return { boards: ((data ?? []) as GameRow[]).map(({ next_note, updated_at, milestones, ...row }) => ({ ...row, milestones: milestones ?? [], nextNote: next_note, updatedAt: updated_at })), missing: false }
}

/**
 * Keeps the board under its game name. previous is the name it was loaded as: a changed name renames that row.
 * Returns false when the games table is missing (the overlay itself is saved separately).
 */
export async function saveBoard(owner: string, board: Board, previous: string | null): Promise<boolean> {
  const game = board.game.trim()
  if (!game) return true
  const { nextNote, ...rest } = board
  const row = { ...rest, game, next_note: nextNote, owner_id: owner }
  if (previous && !sameGame(previous, game)) {
    const { data, error } = await client().from('rec_obs_games').update(row).eq('owner_id', owner).eq('game', previous.trim()).select('game')
    if (error && missingGames(error)) return false
    // A name that already has a board (code 23505) falls through to the upsert, which overwrites that board.
    if (error && error.code !== '23505') throw error
    if (!error && data?.length) return true
  }
  const { error } = await client().from('rec_obs_games').upsert(row, { onConflict: 'owner_id,game' })
  if (error && missingGames(error)) return false
  if (error) throw error
  return true
}

/** Saves what is on air. Returns false when the database has no milestones column yet (saved without them). */
export async function saveOverlay(owner: string, overlay: Overlay): Promise<boolean> {
  const upsert = (row: Partial<Overlay>) => client().from('rec_obs_overlays')
    .upsert({ ...row, owner_id: owner }, { onConflict: 'owner_id' }).select('updated_at').single()
  const { error } = await upsert(overlay)
  if (!error) return true
  if (!missingMilestones(error)) throw error
  const retry = await upsert({ ...overlay, milestones: undefined })
  if (retry.error) throw retry.error
  return false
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
