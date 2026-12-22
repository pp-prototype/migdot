import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { preparePhoto } from '../../shared/lib/prepare-photo'
import { newId, type Day, type VoyagePhoto, type Workspace } from './model'
import { addPhotos, photoRoom, removePhoto, MAX_PHOTOS } from './photos'
import { readTakenAt } from './exif'
import { extensionOf, removePhotoFiles, signedFor, signPhotos, uploadPhoto } from './storage'

type Options = {
  /** No owner: the local preview, where photos live as object URLs until the page reloads. */
  owner?: string
  ws: Workspace | null
  today: Day
  save: (next: Workspace) => Promise<boolean>
  report: (message: string) => void
}

export type PhotoLibrary = {
  /** Viewable URL by storage path; a photo without one is still loading. */
  urls: Record<string, string>
  /** What is being done right now, for a status line; empty when idle. */
  progress: string
  add: (files: File[]) => Promise<void>
  remove: (id: string) => Promise<boolean>
}

const isJpeg = (file: File) => file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)

export function usePhotoLibrary({ owner, ws, today, save, report }: Options): PhotoLibrary {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState('')
  // Uploads take a while: the save at the end uses the logbook as it is then, not as it was when they started.
  const latest = useRef({ ws, save })
  useEffect(() => { latest.current = { ws, save } }, [ws, save])

  const pathsKey = (ws?.photos ?? []).map(p => p.path).sort().join('|')
  useEffect(() => {
    if (!owner || !pathsKey) return
    let live = true
    const sign = () => signPhotos(pathsKey.split('|')).then(
      signed => { if (live) setUrls(signed) },
      () => { if (live) report('항해 사진을 불러오지 못했습니다. 연결을 확인해 주세요.') },
    )
    void sign()
    const timer = window.setInterval(sign, (signedFor * 1000) / 2)
    return () => { live = false; window.clearInterval(timer) }
  }, [owner, pathsKey, report])

  const add = useCallback(async (picked: File[]) => {
    const current = latest.current.ws
    if (!current || !picked.length) return
    const room = photoRoom(current)
    const files = picked.slice(0, room)
    const problems: string[] = []
    if (picked.length > room) problems.push(`항해 사진은 ${MAX_PHOTOS}장까지 둘 수 있어 ${picked.length - room}장은 올리지 않았습니다.`)
    const made: VoyagePhoto[] = []
    const local: Record<string, string> = {}
    try {
      for (const [i, file] of files.entries()) {
        setProgress(`사진 ${i + 1} / ${files.length} 올리는 중…`)
        try {
          const taken = isJpeg(file) ? readTakenAt(await file.slice(0, 256 * 1024).arrayBuffer()) : null
          const prepared = await preparePhoto(file, { jpegFallback: true })
          let path: string
          if (owner) path = await uploadPhoto(owner, prepared.blob, prepared.type)
          else {
            path = `preview/${newId()}.${extensionOf(prepared.type)}`
            local[path] = URL.createObjectURL(prepared.blob)
          }
          made.push({ id: newId(), path, takenAt: taken?.day ?? today, takenTime: taken?.time ?? null, width: prepared.width, height: prepared.height, note: '', onSlide: true, addedAt: today })
        } catch (error) {
          problems.push(`${file.name}: ${error instanceof Error ? error.message : '올리지 못했습니다.'}`)
        }
      }
      if (made.length) {
        setProgress('항해 일지에 적는 중…')
        const { ws: now, save: write } = latest.current
        const saved = now ? await write(addPhotos(now, made)) : false
        if (saved) setUrls(u => ({ ...u, ...local }))
        else {
          // The logbook did not take them: leave no file behind.
          Object.values(local).forEach(url => URL.revokeObjectURL(url))
          if (owner) await removePhotoFiles(made.map(p => p.path)).catch(() => undefined)
        }
      }
    } finally {
      setProgress('')
    }
    if (problems.length) report(problems.join(' · '))
  }, [owner, today, report])

  const remove = useCallback(async (id: string) => {
    const { ws: now, save: write } = latest.current
    const photo = now?.photos?.find(p => p.id === id)
    if (!now || !photo) return false
    if (!(await write(removePhoto(now, id)))) return false
    // The logbook no longer points at the file; a failed removal only leaves an unseen file in one's own folder.
    if (owner) await removePhotoFiles([photo.path]).catch(() => undefined)
    else setUrls(u => {
      if (u[photo.path]) URL.revokeObjectURL(u[photo.path])
      const rest = { ...u }
      delete rest[photo.path]
      return rest
    })
    return true
  }, [owner])

  return useMemo(() => ({ urls, progress, add, remove }), [urls, progress, add, remove])
}
