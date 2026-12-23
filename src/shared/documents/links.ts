import { documentIndex, type DocumentEntry } from './index'

/* Where a document opens: user guides and developer docs both live under 문서, the others under their own page. */
export const documentRoute = (doc: Pick<DocumentEntry, 'path' | 'category'>, hash = '') => `/${doc.category === 'development' ? 'documentations' : doc.category}?${new URLSearchParams({ doc: doc.path })}${hash}`

/** The document a relative Markdown link (`../x/y.md#part`) in `from` points at, with the part after `#`. */
export function linkedDocument(href: string | undefined, from: string) {
  if (!href || !/^\.\.?\//.test(href) && !/^[/\w-]+\.md(?:#|$)/.test(href)) return null
  const destination = new URL(href, `https://migdot.invalid${from}`)
  const target = documentIndex.find(doc => doc.path === destination.pathname)
  return target ? { doc: target, hash: destination.hash } : null
}

/* GitHub-style heading ids, so links such as `#처음-5분` or `overview.md#habit-ninja-루틴` land on the heading. */
export const headingId = (value: string) => value.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-')
