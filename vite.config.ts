import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import expEssayAssets from './scripts/vite-exp-essay'
import galpiPhotosDev from './scripts/vite-galpi-photos'
import docIndex from './scripts/vite-doc-index'

export default defineConfig(({ mode }) => {
  // Kakao Developers refuses localhost and 127.0.0.1 as web domains, so local Kakao Maps work
  // runs on a hosts-file alias (e.g. dev.example.com → 127.0.0.1) that is registered with Kakao.
  const env = loadEnv(mode, process.cwd(), '')
  const devHost = env.DEV_HOST?.trim()
  return {
    plugins: [react(), tailwindcss(), docIndex(), expEssayAssets(), galpiPhotosDev(env.KAKAO_REST_API_KEY?.trim() || undefined)],
    // Node resolves "localhost" to ::1, but the hosts alias points at 127.0.0.1, so listen there.
    server: devHost ? { host: '127.0.0.1', allowedHosts: [devHost] } : undefined,
  }
})
