import { useCallback, useEffect, useMemo, useState } from 'react'
import { preparePhoto } from '../../shared/lib/prepare-photo'
import { newId, type Photo, type Workspace } from './model'
import { removePhotoFiles, signedFor, signPhotos, uploadPhoto } from './storage'

export type Photos = {
  /** Viewable URL by storage path; a photo without one is still loading. */
  urls: Record<string, string>
  /** Shrinks the picture, drops its EXIF and stores it; the answer that uses it is saved separately. */
  upload: (file: File) => Promise<Photo>
  /** Deletes files no answer points to any more. Failures only leave an unseen file in one's own folder. */
  discard: (paths: string[]) => void
}

/** No owner: the local preview, where pictures live as object URLs until the page reloads. */
export function usePhotos(owner: string | undefined, ws: Workspace | null, report: (message: string) => void): Photos {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const pathsKey = [...(ws?.observations ?? []).flatMap(o => o.photos.map(p => p.path)), ...(ws?.screens ?? []).map(s => s.photo.path)].sort().join('|')

  useEffect(() => {
    if (!owner || !pathsKey) return
    let live = true
    const sign = () => signPhotos(pathsKey.split('|')).then(
      signed => { if (live) setUrls(u => ({ ...u, ...signed })) },
      () => { if (live) report('사진을 불러오지 못했습니다. 연결을 확인해 주세요.') },
    )
    void sign()
    const timer = window.setInterval(sign, (signedFor * 1000) / 2)
    return () => { live = false; window.clearInterval(timer) }
  }, [owner, pathsKey, report])

  const upload = useCallback(async (file: File): Promise<Photo> => {
    const prepared = await preparePhoto(file)
    let path: string
    let url: string
    if (owner) {
      path = await uploadPhoto(owner, prepared.blob)
      url = (await signPhotos([path]))[path] ?? URL.createObjectURL(prepared.blob)
    } else {
      path = `preview/${newId()}.webp`
      url = URL.createObjectURL(prepared.blob)
    }
    setUrls(u => ({ ...u, [path]: url }))
    return { id: newId(), path, width: prepared.width, height: prepared.height, caption: '' }
  }, [owner])

  const discard = useCallback((paths: string[]) => {
    if (!paths.length) return
    if (owner) void removePhotoFiles(paths).catch(() => undefined)
    setUrls(u => {
      const rest = { ...u }
      for (const path of paths) {
        if (!owner && rest[path]) URL.revokeObjectURL(rest[path])
        delete rest[path]
      }
      return rest
    })
  }, [owner])

  return useMemo(() => ({ urls, upload, discard }), [urls, upload, discard])
}
