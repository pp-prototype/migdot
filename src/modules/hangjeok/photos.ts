import { daysBetween, modeLabels, type Day, type Mode, type VoyagePhoto, type Workspace } from './model'
import { modeOf } from './log'

/** Keeps the bucket and the slideshow light: a few photos a week for years. */
export const MAX_PHOTOS = 300
export const NOTE_LIMIT = 80

export const photosOf = (ws: Workspace): VoyagePhoto[] => [...(ws.photos ?? [])].sort((a, b) =>
  a.takenAt.localeCompare(b.takenAt) || (a.takenTime ?? '').localeCompare(b.takenTime ?? '') || a.addedAt.localeCompare(b.addedAt))

/** The slideshow: photos left on it, oldest first, so the reel plays the voyage in order. */
export const slidePhotos = (ws: Workspace) => photosOf(ws).filter(p => p.onSlide)

export const photoRoom = (ws: Workspace) => Math.max(0, MAX_PHOTOS - (ws.photos?.length ?? 0))

export function addPhotos(ws: Workspace, photos: VoyagePhoto[]): Workspace {
  if (photos.length > photoRoom(ws)) throw new Error(`항해 사진은 ${MAX_PHOTOS}장까지 둘 수 있어요.`)
  return { ...ws, photos: [...(ws.photos ?? []), ...photos.map(p => ({ ...p, note: cleanNote(p.note) }))] }
}

export type PhotoPatch = Partial<Pick<VoyagePhoto, 'takenAt' | 'note' | 'onSlide'>>

export function updatePhoto(ws: Workspace, id: string, patch: PhotoPatch): Workspace {
  const next = { ...patch }
  if (next.note !== undefined) next.note = cleanNote(next.note)
  return { ...ws, photos: (ws.photos ?? []).map(p => (p.id === id ? { ...p, ...next, takenTime: next.takenAt && next.takenAt !== p.takenAt ? null : p.takenTime } : p)) }
}

export const removePhoto = (ws: Workspace, id: string): Workspace => ({ ...ws, photos: (ws.photos ?? []).filter(p => p.id !== id) })

const cleanNote = (note: string) => note.trim().replace(/\s+/g, ' ').slice(0, NOTE_LIMIT)

/** 출항일: the first small promise. Onboarding sets the first ones on the day of departure. */
export function departureDay(ws: Workspace): Day | null {
  const days = ws.rules.map(r => r.activeFrom).sort()
  return days[0] ?? null
}

export type Stage =
  | { kind: 'sailing'; portNo: number; title: string }
  | { kind: 'arrived'; portNo: number; title: string }
  | { kind: 'open'; title: string }

/** Where the voyage stood that day: the first port set by then and not yet reached, else the last one reached. */
export function stageOn(ws: Workspace, day: Day): Stage {
  const arrivedBy = (portId: string) => ws.arrivals.some(a => a.portId === portId && a.at <= day)
  const sailing = ws.ports.findIndex(p => p.since <= day && p.status !== 'held' && !arrivedBy(p.id))
  if (sailing >= 0) return { kind: 'sailing', portNo: sailing + 1, title: ws.ports[sailing].title }
  for (let i = ws.ports.length - 1; i >= 0; i--) {
    if (arrivedBy(ws.ports[i].id)) return { kind: 'arrived', portNo: i + 1, title: ws.ports[i].title }
  }
  return { kind: 'open', title: ws.settings.destination?.title || '항해 중' }
}

export type Stamp = {
  /** Day of the voyage, 1 on departure; null before departure. */
  voyageDay: number | null
  stage: Stage
  mode: Mode
  day: Day
}

export function stampFor(ws: Workspace, day: Day): Stamp {
  const start = departureDay(ws)
  const offset = start ? daysBetween(start, day) : -1
  return { voyageDay: offset >= 0 ? offset + 1 : null, stage: stageOn(ws, day), mode: modeOf(ws, day), day }
}

const stageLabel = (stage: Stage) => stage.kind === 'open' ? stage.title
  : `제${stage.portNo}기항지${stage.kind === 'arrived' ? ' 도착' : ''} · ${stage.title}`

/** The stamp as words: the medal's short mark and the three lines beside it. */
export function stampLines(stamp: Stamp) {
  const [y, m, d] = stamp.day.split('-')
  return {
    mark: stamp.voyageDay === null ? '출항 전' : `D+${stamp.voyageDay}`,
    headline: stamp.voyageDay === null ? '출항 전' : `항해 ${stamp.voyageDay}일째`,
    stage: stageLabel(stamp.stage),
    date: `${y}.${m}.${d} · ${modeLabels[stamp.mode]}`,
  }
}
