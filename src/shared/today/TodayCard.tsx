import { Component, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../Icon'
import { AppIcon } from '../AppIcon'
import type { FrameState, TodayCardProps } from './today'

export function TodayCardFrame({ id, title, icon, state, preview }: TodayCardProps & { state: FrameState; preview?: boolean }) {
  const heading = `today-${id}`
  return <article className="today-card" aria-labelledby={heading} aria-busy={state.status === 'loading' || undefined}>
    <header>
      <span className="today-icon"><AppIcon app={{ id, icon }} /></span>
      <h3 id={heading}>{title}</h3>
      {preview && <span className="preview-label">미리보기</span>}
    </header>
    {state.status === 'loading' && <p className="today-headline today-placeholder" role="status">불러오는 중…</p>}
    {state.status === 'error' && <>
      <p className="today-headline today-placeholder" role="alert">불러오지 못했어요</p>
      <button type="button" className="today-action" onClick={state.retry}>다시 시도 <Icon name="refresh" /></button>
    </>}
    {state.status === 'ready' && <>
      <p className="today-headline">{state.view.headline}</p>
      {state.view.detail && <p className="today-detail">{state.view.detail}</p>}
      <Link className="today-action" to={state.view.action.to}>{state.view.action.label} <Icon name="arrow" /></Link>
    </>}
  </article>
}

/** Keeps a card that fails to render from taking the main page down with it. */
export class TodayBoundary extends Component<TodayCardProps & { children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    const { id, title, icon, children } = this.props
    if (!this.state.failed) return children
    return <TodayCardFrame id={id} title={title} icon={icon} state={{ status: 'error', retry: () => this.setState({ failed: false }) }} />
  }
}
