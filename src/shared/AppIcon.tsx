import { appArt } from './app-art'
import { Icon } from './Icon'

/** An app's icon inside a tile: its illustration when it has one (scripts/app-art.mjs), else its glyph. */
export function AppIcon({ app }: { app: { id: string; icon?: string } }) {
  return appArt.has(app.id) ? <img className="app-art" src={`/icons/${app.id}-128.png`} alt="" draggable={false} /> : <Icon name={app.icon ?? 'grid'} />
}

