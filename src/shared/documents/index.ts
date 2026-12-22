import entries from 'virtual:doc-index'

/* Title, date and category of every document under docs/, newest first; no bodies (see scripts/vite-doc-index.ts). */
export type DocumentEntry = { path: string; category: string; title: string; date?: string }

export const documentIndex: DocumentEntry[] = [...entries]
  .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.path.localeCompare(a.path))
