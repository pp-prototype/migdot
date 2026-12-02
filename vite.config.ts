import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import expEssayAssets from './scripts/vite-exp-essay'

export default defineConfig({ plugins: [react(), tailwindcss(), expEssayAssets()] })
