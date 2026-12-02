import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import type { Plugin } from 'vite'

const directory = new URL('../sites/exp-essay/dist/', import.meta.url)
const prefix = '/_exp-essay/'
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.jpg', 'image/jpeg'],
  ['.txt', 'text/plain; charset=utf-8'],
])

export default function expEssayAssets(): Plugin {
  const names = () => readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && types.has(extname(entry.name))).map(entry => entry.name)
  const asset = (name: string) => {
    const content = readFileSync(new URL(name, directory))
    return name === 'index.html'
      ? content.toString().replace('<body>', '<body data-essay-hub>')
      : content
  }
  return {
    name: 'exp-essay-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0] ?? ''
        if (!path.startsWith(prefix)) return next()
        const name = path.slice(prefix.length)
        const type = types.get(extname(name))
        if (!type || !names().includes(name)) {
          response.statusCode = 404
          response.end()
          return
        }
        response.setHeader('Content-Type', type)
        response.setHeader('Cache-Control', 'no-cache')
        response.end(asset(name))
      })
    },
    generateBundle() {
      for (const name of names()) {
        this.emitFile({ type: 'asset', fileName: prefix.slice(1) + name, source: asset(name) })
      }
    },
  }
}
