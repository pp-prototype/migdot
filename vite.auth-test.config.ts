import { defineConfig, type ConfigEnv } from 'vite'
import config from './vite.config.ts'

// vite.config.ts exports a function (it reads DEV_HOST for the mode), so call it before extending.
export default defineConfig(async (env: ConfigEnv) => ({ ...(await config(env)), cacheDir: 'node_modules/.vite-auth-tests' }))
