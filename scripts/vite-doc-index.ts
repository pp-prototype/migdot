import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/*
 * The hub only needs each document's title, date and category, not its body. This plugin serves
 * that list as `virtual:doc-index`, so the main bundle stays free of the Markdown files; the
 * records pages load the full text themselves.
 */
const root = fileURLToPath(new URL('../', import.meta.url))
const docs = join(root, 'docs')
const id = 'virtual:doc-index'
const resolved = `\0${id}`

function markdownFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return markdownFiles(path)
    return entry.isFile() && entry.name.endsWith('.md') ? [path] : []
  })
}

export function documentIndex() {
  return markdownFiles(docs).map(file => {
    const path = `/${relative(root, file).split(sep).join('/')}`
    const content = readFileSync(file, 'utf8')
    return {
      path,
      category: path.split('/')[2],
      title: content.match(/^# (.+)$/m)?.[1] ?? path,
      date: path.match(/\d{4}-\d{2}-\d{2}/)?.[0],
    }
  })
}

export default function docIndex(): Plugin {
  return {
    name: 'doc-index',
    resolveId: source => (source === id ? resolved : undefined),
    load(source) {
      if (source !== resolved) return
      return `export default ${JSON.stringify(documentIndex())}`
    },
    configureServer(server) {
      const refresh = (file: string) => {
        if (!file.startsWith(docs) || !file.endsWith('.md')) return
        const module = server.moduleGraph.getModuleById(resolved)
        if (module) server.reloadModule(module)
      }
      server.watcher.on('add', refresh)
      server.watcher.on('unlink', refresh)
      server.watcher.on('change', refresh)
    },
  }
}
