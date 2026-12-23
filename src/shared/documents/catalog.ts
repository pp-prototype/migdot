import { documentIndex, type DocumentEntry } from './index'

/* Full text of every document, for the records pages only: importing this pulls all Markdown into the bundle. */
const sources = import.meta.glob('/docs/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

export const documents: (DocumentEntry & { content: string })[] = documentIndex.map(entry => ({ ...entry, content: sources[entry.path] ?? '' }))
