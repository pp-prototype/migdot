import { Children, isValidElement, useEffect, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { DocumentEntry } from './index'
import { headingId, linkedDocument } from './links'

function text(node: ReactNode): string {
  return Children.toArray(node).map(child => typeof child === 'string' || typeof child === 'number' ? String(child) : isValidElement<{ children?: ReactNode }>(child) ? text(child.props.children) : '').join('')
}

const H2 = ({ children }: { children?: ReactNode }) => <h2 id={headingId(text(children))}>{children}</h2>
const H3 = ({ children }: { children?: ReactNode }) => <h3 id={headingId(text(children))}>{children}</h3>

/**
 * A document body. `resolve` turns a link to another document into an in-app address (or null to show the words only);
 * links to app pages such as `/apps` stay inside the app, and anything else is an ordinary link.
 */
export function DocMarkdown({ content, path, resolve, onFollow }: { content: string; path: string; resolve: (doc: DocumentEntry, hash: string) => string | null; onFollow?: () => void }) {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [hash, content])
  const components: Components = {
    h2: H2,
    h3: H3,
    a: ({ href, children }) => {
      const linked = linkedDocument(href, path)
      if (linked) {
        const to = resolve(linked.doc, linked.hash)
        return to ? <Link to={to} onClick={onFollow}>{children}</Link> : <>{children}</>
      }
      if (href && /^\/(?!\/)/.test(href)) return <Link to={href} onClick={onFollow}>{children}</Link>
      return <a href={href}>{children}</a>
    },
  }
  return <Markdown remarkPlugins={[remarkGfm]} components={components}>{content}</Markdown>
}
