import { addDays, type BodyPhoto, type Day, type Workspace } from './model'

/** Keeps the private folder light. Meal photos are counted apart. */
export const MAX_PHOTOS = 300
/** Meal photos older than this are kept but not fetched. */
export const MEAL_PHOTO_DAYS = 21

export const photosOf = (ws: Workspace): BodyPhoto[] => [...(ws.photos ?? [])].sort((a, b) =>
  b.takenAt.localeCompare(a.takenAt) || (b.takenTime ?? '').localeCompare(a.takenTime ?? '') || b.addedAt.localeCompare(a.addedAt))
export const photoRoom = (ws: Workspace) => Math.max(0, MAX_PHOTOS - (ws.photos?.length ?? 0))
export function addPhotos(ws: Workspace, photos: BodyPhoto[]): Workspace {
  if (photos.length > photoRoom(ws)) throw new Error(`사진은 ${MAX_PHOTOS}장까지 둘 수 있다.`)
  return { ...ws, photos: [...(ws.photos ?? []), ...photos] }
}
export const removePhoto = (ws: Workspace, id: string): Workspace => ({ ...ws, photos: (ws.photos ?? []).filter(p => p.id !== id) })

/** Every file the screens can show now. */
export const shownPaths = (ws: Workspace, today: Day): string[] => [
  ...(ws.photos ?? []).map(p => p.path),
  ...(ws.training?.meals ?? []).flatMap(m => (m.photo && m.day >= addDays(today, -MEAL_PHOTO_DAYS) ? [m.photo] : [])),
].sort()
