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
  /** Set when the goal is marked reached or the finale is shown again: the overlay plays QUEST CLEAR once per value. */
  finale_at: string | null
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
export type Board = Pick<Overlay, 'game' | 'goal' | 'run' | 'best' | 'current' | 'total' | 'notes' | 'milestones'> & {
  nextNote: string
  /** When the goal was reached; null while it is still being played. */
  clearedAt: string | null
}
export type SavedBoard = Board & { updatedAt: string | null }
export const nextNoteLimit = 200
export const boardOf = (overlay: Overlay, nextNote = '', clearedAt: string | null = null): Board => ({
  game: overlay.game, goal: overlay.goal, run: overlay.run, best: overlay.best, current: overlay.current, total: overlay.total, notes: overlay.notes,
  milestones: overlay.milestones, nextNote, clearedAt,
})
export const sameGame = (a: string, b: string) => a.trim() === b.trim()
/** The goal is reached by the numbers: the progress hit the final goal. The player still marks it (card, item 7). */
export const reachedTotal = (overlay: Pick<Overlay, 'current' | 'total'>) => (overlay.total ?? 0) > 0 && (overlay.current ?? 0) >= (overlay.total ?? 0)

export const emptyOverlay: Overlay = { style: 'journal', mode: 'wide', broadcast: 'PLAYING', game: '', goal: '', run: '', best: '', logo: true, sprite: null, current: null, total: null, notes: '', milestones: [], finale_at: null }
export const sampleOverlay: Overlay = {
  ...emptyOverlay, game: '별의 탑', goal: '100층 정상까지 오르기', run: '12', best: '47층 · 수문장 격파', current: 47, total: 100, notes: '오늘은 50층 보스까지',
  milestones: [
    { id: 'sample-1', text: '첫 보스 클리어', at: '2026-12-10T12:20:00Z' },
    { id: 'sample-2', text: '30층 돌파', at: '2026-12-17T13:05:00Z' },
    { id: 'sample-3', text: '47층 수문장 격파', at: '2026-12-23T13:40:00Z' },
  ],
}
/** Trial boards: one being played, one cleared, so switching, the Launch line and the collection board can be tried. */
export const sampleBoards: SavedBoard[] = [
  { ...boardOf(sampleOverlay, '50층 보스 전에 포션 20개 채우기'), updatedAt: '2026-12-23T13:00:00Z' },
  { game: '마을 농장 이야기', goal: '첫 겨울 나기', run: '28', best: '호박 축제 금상', current: 28, total: 28, notes: '', nextNote: '봄이 오면 2회차로 다시', clearedAt: '2026-12-20T13:30:00Z', updatedAt: '2026-12-20T13:30:00Z',
    milestones: [
      { id: 'sample-4', text: '첫 수확', at: '2026-12-02T12:10:00Z' },
      { id: 'sample-5', text: '닭장 완성', at: '2026-12-06T12:40:00Z' },
      { id: 'sample-6', text: '광산 20층', at: '2026-12-11T13:15:00Z' },
      { id: 'sample-7', text: '호박 축제 금상', at: '2026-12-16T12:50:00Z' },
      { id: 'sample-8', text: '겨울 식량 다 모음', at: '2026-12-20T13:25:00Z' },
    ] },
]
/** When the local server last saw OBS start streaming or recording (rec_obs_report_live). */
export type Live = { since: string | null; active: boolean }

function client() {
  if (!supabase) throw new Error('저장소에 연결할 수 없습니다.')
  return supabase
}

type DbError = { code?: string; message?: string }
const missingColumn = (column: string) => ({ code = '', message = '' }: DbError) =>
  (code === '42703' || code === 'PGRST204') && message.includes(column)
/** Before 202612120001_rec_obs_sprite.sql runs there is no sprite column; loading still works without it. */
const missingSprite = missingColumn('sprite')
/** Columns an older database may lack, and the migration that adds each. Loading and saving go on without them. */
const optional = { sprite: 'sprite', milestones: 'milestones', finale_at: 'clear', live_since: 'clear', live_active: 'clear' } as const
type Optional = keyof typeof optional
const missingOptional = (error: DbError) => (Object.keys(optional) as Optional[]).find(column => missingColumn(column)(error)) ?? null
const fields = ['style', 'mode', 'broadcast', 'game', 'goal', 'run', 'best', 'logo', 'sprite', 'current', 'total', 'notes', 'milestones', 'finale_at', 'live_since', 'live_active', 'updated_at']

export const gamesMigration = 'supabase/migrations/202612240001_rec_obs_games.sql'
export const milestonesMigration = 'supabase/migrations/202612240002_rec_obs_milestones.sql'
export const clearMigration = 'supabase/migrations/202612240003_rec_obs_clear_and_live.sql'
/** Which R3 migration the database still lacks. clear: the goal mark, the finale and the OBS clock. */
export type Missing = { games: boolean; milestones: boolean; clear: boolean }
export const nothingMissing: Missing = { games: false, milestones: false, clear: false }

/** The shape overlay.html renders, same as the local server's /data. */
export function toOverlayData(overlay: Overlay, liveSince: string, milestoneCount = overlay.milestones.length) {
  return { ...overlay, logo: overlay.logo ? 'on' : 'off', sprite: overlay.sprite ?? '', current: overlay.current ?? '', total: overlay.total ?? 0, finale_at: overlay.finale_at ?? '', milestoneCount, liveSince }
}

type OverlayRow = Overlay & { updated_at: string; live_since?: string | null; live_active?: boolean }
export async function loadOverlay(owner: string): Promise<{ overlay: Overlay; updatedAt: string | null; live: Live; missing: Pick<Missing, 'milestones' | 'clear'> }> {
  let columns = fields
  const select = () => client().from('rec_obs_overlays').select(columns.join(',')).eq('owner_id', owner).maybeSingle()
  let { data, error } = await select()
  // An older database may lack several columns; the error names one at a time, so drop it and ask again.
  for (let tries = 0; error && tries < 6; tries++) {
    const column = missingOptional(error)
    if (!column) break
    columns = columns.filter(name => name !== column)
    ;({ data, error } = await select())
  }
  if (error) throw error
  const missing = { milestones: !columns.includes('milestones'), clear: !columns.includes('finale_at') || !columns.includes('live_since') }
  if (!data) return { overlay: emptyOverlay, updatedAt: null, live: { since: null, active: false }, missing }
  const { updated_at, live_since = null, live_active = false, ...overlay } = data as unknown as OverlayRow
  return {
    overlay: { ...emptyOverlay, ...overlay, milestones: Array.isArray(overlay.milestones) ? overlay.milestones : [], finale_at: overlay.finale_at ?? null },
    updatedAt: updated_at, live: { since: live_since, active: Boolean(live_active) }, missing,
  }
}

/** The broadcast clock the local server reported. Polled while the page is open, for the chapters. */
export async function loadLive(owner: string): Promise<Live | null> {
  const { data, error } = await client().from('rec_obs_overlays').select('live_since,live_active').eq('owner_id', owner).maybeSingle()
  if (error) return null
  const row = data as { live_since: string | null; live_active: boolean } | null
  return row ? { since: row.live_since, active: row.live_active } : { since: null, active: false }
}

const missingGames = ({ code = '', message = '' }: DbError) =>
  code === '42P01' || code === 'PGRST205' || (code === 'PGRST202' && message.includes('rec_obs_games'))
const missingCleared = missingColumn('cleared_at')

type GameRow = { game: string; goal: string; run: string; best: string; current: number | null; total: number | null; notes: string; next_note: string; milestones: Milestone[] | null; cleared_at?: string | null; updated_at: string }
const boardColumns = 'game,goal,run,best,current,total,notes,next_note,milestones,updated_at'
/** Saved boards, most recent first. Before the games migration runs there are none, and missing.games is true. */
export async function loadBoards(): Promise<{ boards: SavedBoard[]; missing: Pick<Missing, 'games' | 'clear'> }> {
  const select = (columns: string) => client().from('rec_obs_games').select(columns).order('updated_at', { ascending: false })
  let { data, error } = await select(boardColumns + ',cleared_at')
  let clear = false
  if (error && missingCleared(error)) { clear = true; ({ data, error } = await select(boardColumns)) }
  if (error && missingGames(error)) return { boards: [], missing: { games: true, clear } }
  if (error) throw error
  const boards = ((data ?? []) as unknown as GameRow[]).map(({ next_note, updated_at, milestones, cleared_at = null, ...row }) =>
    ({ ...row, milestones: milestones ?? [], nextNote: next_note, clearedAt: cleared_at, updatedAt: updated_at }))
  return { boards, missing: { games: false, clear } }
}

/**
 * Keeps the board under its game name. previous is the name it was loaded as: a changed name renames that row.
 * Returns 'missing' when the games table is missing (the overlay itself is saved separately), 'partial' when the
 * cleared mark could not be kept yet.
 */
export async function saveBoard(owner: string, board: Board, previous: string | null): Promise<'saved' | 'partial' | 'missing'> {
  const game = board.game.trim()
  if (!game) return 'saved'
  const { nextNote, clearedAt, ...rest } = board
  let row: Record<string, unknown> = { ...rest, game, next_note: nextNote, cleared_at: clearedAt, owner_id: owner }
  let result: 'saved' | 'partial' = 'saved'
  for (let tries = 0; tries < 2; tries++) {
    const error = await writeBoard(owner, row, game, previous)
    if (!error) return result
    if (missingGames(error)) return 'missing'
    if (!missingCleared(error)) throw error
    row = { ...row }
    delete row.cleared_at
    result = 'partial'
  }
  return result
}

async function writeBoard(owner: string, row: Record<string, unknown>, game: string, previous: string | null): Promise<DbError | null> {
  if (previous && !sameGame(previous, game)) {
    const { data, error } = await client().from('rec_obs_games').update(row).eq('owner_id', owner).eq('game', previous.trim()).select('game')
    // A name that already has a board (code 23505) falls through to the upsert, which overwrites that board.
    if (error && error.code !== '23505') return error
    if (!error && data?.length) return null
  }
  const { error } = await client().from('rec_obs_games').upsert(row, { onConflict: 'owner_id,game' })
  return error
}

/**
 * Saves what is on air. Columns the database lacks yet are left out; the result names which migration is missing,
 * so the page can say so, and the rest still reaches the broadcast.
 */
export async function saveOverlay(owner: string, overlay: Overlay): Promise<Pick<Missing, 'milestones' | 'clear'>> {
  const upsert = (row: Partial<Overlay>) => client().from('rec_obs_overlays')
    .upsert({ ...row, owner_id: owner }, { onConflict: 'owner_id' }).select('updated_at').single()
  let row: Partial<Overlay> = overlay
  const missing = { milestones: false, clear: false }
  for (let tries = 0; tries < 3; tries++) {
    const { error } = await upsert(row)
    if (!error) return missing
    const column = missingOptional(error)
    if (column !== 'milestones' && column !== 'finale_at') throw error
    missing[column === 'milestones' ? 'milestones' : 'clear'] = true
    row = { ...row, [column]: undefined }
  }
  throw new Error('저장하지 못했습니다.')
}

/**
 * YouTube chapters for one broadcast: the milestones stuck since it started, from every game played in it.
 * YouTube shows chapters only when the list starts at 00:00 and has at least three, ten seconds apart.
 */
export function chaptersOf(boards: Pick<Board, 'game' | 'milestones'>[], since: string, until = Date.now()) {
  const start = Date.parse(since)
  const games = new Set<string>()
  const marks = boards.flatMap(board => board.milestones.map(item => ({ ...item, game: board.game.trim() })))
    .filter(item => { const at = Date.parse(item.at); return at > start && at <= until })
    .filter((item, i, list) => list.findIndex(other => other.id === item.id) === i)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  for (const item of marks) games.add(item.game)
  const label = (item: { text: string; game: string }) => games.size > 1 ? `${item.game} · ${item.text}` : item.text
  const lines = [{ at: start, text: games.size === 1 ? `방송 시작 · ${[...games][0]}` : '방송 시작' }]
  for (const item of marks) {
    const at = Date.parse(item.at)
    // Two marks within ten seconds: YouTube would drop the list, so the later one wins the slot.
    if (at - lines.at(-1)!.at < 10_000 && lines.length > 1) lines.pop()
    if (at - lines.at(-1)!.at >= 10_000) lines.push({ at, text: label(item) })
  }
  const long = until - start >= 3600_000 || lines.some(line => line.at - start >= 3600_000)
  const stamp = (ms: number) => {
    const total = Math.floor(ms / 1000), h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, sec = total % 60
    const pad = (n: number) => String(n).padStart(2, '0')
    return long ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`
  }
  return { text: lines.map(line => `${stamp(line.at - start)} ${line.text}`).join('\n'), count: lines.length }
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
