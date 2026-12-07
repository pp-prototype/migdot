import type { Plugin } from 'vite'
import { KakaoRefused, parsePhotoRequest, searchPhotos } from '../supabase/functions/galpi-photos/kakao-image.ts'
import { KakaoRefused as RouteRefused, findRoadLegs, parseRouteRequest } from '../supabase/functions/galpi-route/kakao-route.ts'

/** Dev-only stand-ins for the galpi-photos and galpi-route Edge Functions, so thumbnails and road routes work in `npm run dev:local` too.
    Reads KAKAO_REST_API_KEY from .env (no VITE_ prefix, so it never reaches the browser bundle). */
export default function galpiPhotosDev(key: string | undefined): Plugin {
  return {
    name: 'galpi-photos-dev',
    apply: 'serve',
    configureServer(server) {
      const serve = (path: string, handle: (body: unknown) => Promise<unknown> | null, refused: (failure: unknown) => string | null) => {
        server.middlewares.use(path, (request, response) => {
          const send = (status: number, body: unknown) => {
            response.statusCode = status
            response.setHeader('Content-Type', 'application/json')
            response.end(JSON.stringify(body))
          }
          if (!key) return send(503, { error: 'not-configured' })
          if (request.method !== 'POST') return send(405, { error: 'method' })
          let raw = ''
          request.on('data', chunk => { raw += chunk; if (raw.length > 8000) request.destroy() })
          request.on('end', () => {
            let body: unknown = null
            try { body = JSON.parse(raw) } catch { /* handled below */ }
            const work = handle(body)
            if (!work) return send(400, { error: 'bad-request' })
            work.then(result => send(200, result), (failure: unknown) => {
              const message = refused(failure)
              send(502, message === null ? { error: 'upstream' } : { error: 'kakao-refused', message })
            })
          })
        })
      }
      serve('/__galpi/photos', body => {
        const parsed = parsePhotoRequest(body)
        return parsed && searchPhotos(key!, parsed).then(results => ({ results }))
      }, failure => failure instanceof KakaoRefused ? failure.message : null)
      serve('/__galpi/route', body => {
        const parsed = parseRouteRequest(body)
        return parsed && findRoadLegs(key!, parsed).then(legs => ({ legs }))
      }, failure => failure instanceof RouteRefused ? failure.message : null)
    },
  }
}
