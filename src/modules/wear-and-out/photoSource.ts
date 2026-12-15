import { createContext, useContext } from 'react'

/**
 * Turns a stored photo value into something an <img> can show. App art and data URLs pass through;
 * cloud photos map to signed URLs, and are undefined until those arrive.
 */
export const PhotoSource = createContext<(photo: string) => string | undefined>(photo => photo.startsWith('storage:') ? undefined : photo)
export const usePhotoSource = () => useContext(PhotoSource)
