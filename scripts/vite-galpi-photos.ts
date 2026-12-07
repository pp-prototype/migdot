import type { Plugin } from 'vite'
import { KakaoRefused, parsePhotoRequest, searchPhotos } from '../supabase/functions/galpi-photos/kakao-image.ts'

/** Dev-only stand-in for the galpi-photos Edge Function, so thumbnails work in `npm run dev:local` too.
    Reads KAKAO_REST_API_KEY from .env (no VITE_ prefix, so it never reaches the browser bundle). */
export default function galpiPhotosDev(key: string | undefined): Plugin {
  return {
    name: 'galpi-photos-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__galpi/photos', (request, response) => {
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
          const parsed = parsePhotoRequest(body)
          if (!parsed) return send(400, { error: 'bad-request' })
          searchPhotos(key, parsed).then(results => send(200, { results }), (failure: unknown) =>
            send(502, failure instanceof KakaoRefused ? { error: 'kakao-refused', message: failure.message } : { error: 'upstream' }))
        })
      })
    },
  }
}
