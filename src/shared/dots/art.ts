import snowLuteStill from './art/snow-lute.png'
import snowLuteMotion from './art/snow-lute.gif'

/** Images of the month pictures (pictures.ts): `still` while collecting, `motion` (optional) once complete. */
export const pictureArt: Record<string, { still: string; motion?: string }> = {
  'snow-lute': { still: snowLuteStill, motion: snowLuteMotion },
}
