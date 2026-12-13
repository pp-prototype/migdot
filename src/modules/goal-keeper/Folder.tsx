import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { GrassColor } from './model'
import { coverHex, tabTint } from './calendar'
import styles from './goal-keeper.module.css'

export type FolderTab = { key: string; label: string; color: GrassColor; current: boolean; to?: string; onSelect?: () => void; panelId?: string }

const tabStyle = (color: GrassColor) => ({ '--tab': coverHex(color), '--tab-tint': tabTint(color) }) as CSSProperties

/**
 * A hard-cover document folder: index tabs stick out above a coloured cover,
 * and the content sits on a white sheet inside it.
 */
export function Folder({ color, tabs, extraTab, label, panelId, children }: { color: GrassColor; tabs: FolderTab[]; extraTab?: ReactNode; label: string; panelId?: string; children: ReactNode }) {
  const switching = tabs.some(t => t.onSelect)
  return <div className={styles.folder}>
    <div className={styles.folderTabs} role={switching ? 'tablist' : undefined} aria-label={label}>
      {tabs.map(tab => {
        const props = { className: styles.folderTab, style: tabStyle(tab.color), 'data-current': tab.current ? '' : undefined, title: tab.label }
        const text = <span>{tab.label}</span>
        if (tab.onSelect) return <button key={tab.key} type="button" role="tab" aria-selected={tab.current} aria-controls={tab.panelId} onClick={tab.onSelect} {...props}>{text}</button>
        if (tab.to && !tab.current) return <Link key={tab.key} to={tab.to} {...props}>{text}</Link>
        return <span key={tab.key} aria-current={tab.current ? 'page' : undefined} {...props}>{text}</span>
      })}
      {extraTab}
    </div>
    <div className={styles.cover} style={{ '--cover': coverHex(color) } as CSSProperties}>
      <div className={styles.paper} id={panelId} role={switching ? 'tabpanel' : undefined} aria-label={switching ? tabs.find(t => t.current)?.label : undefined}>
        {children}
      </div>
    </div>
  </div>
}
