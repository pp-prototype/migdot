import type { CSSProperties, MouseEvent } from 'react'
import type { BoardAchievement, BoardChore, Project } from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc, TYPE_STYLE } from './sprites'

type Click = (event: MouseEvent<HTMLButtonElement>) => void

export function AchievementTile({ item, project, onClick, shaking }: { item: BoardAchievement; project: Project; onClick: Click; shaking: boolean }) {
  const { achievement: a, status, prep } = item
  const style = TYPE_STYLE[a.type]
  const needs = a.after.flatMap(id => project.achievements.find(other => other.id === id)?.title ?? [])
  const meta = status === 'locked' ? `선행: ${needs.join(', ')}` : a.prep && status === 'open' ? `준비 ${prep}/${a.prep}` : a.unlock
  return <button type="button" onClick={onClick}
    className={`${s.tile} ${s.ach} ${s[item.size]} ${shaking ? s.shake : ''}`}
    style={{ '--c': style.color } as CSSProperties}
    data-kind="achievement" data-status={status} data-type={a.type}
    aria-label={`${a.title}, ${status === 'cleared' ? '깸' : status === 'locked' ? `잠김, ${meta}` : meta}`}>
    <span className={s.art} style={{ backgroundImage: `url("${style.scene}")` }} aria-hidden />
    <img className={s.sprite} src={iconSrc(a.icon, a.type)} alt="" />
    <span className={`${s.tag} ${style.dark ? s.tagDark : ''}`}>{style.label}</span>
    <span className={s.reward}>+{a.reward} LV</span>
    <span className={s.info}>
      <span className={s.title}>{a.title}</span>
      <span className={s.meta}>{meta}</span>
      {a.prep && status === 'open' ? <span className={s.prep} aria-hidden>
        {Array.from({ length: a.prep }, (_, i) => <i key={i} data-on={i < prep || undefined} />)}
      </span> : null}
    </span>
    {status === 'cleared' && <span className={s.stamp}>CLEAR</span>}
  </button>
}

export function ChoreTile({ item, onClick }: { item: BoardChore; onClick: Click }) {
  const { chore, done, size } = item
  return <button type="button" onClick={onClick} className={`${s.tile} ${s.chore} ${s[size]}`} data-kind="chore" data-done={done}
    aria-pressed={done} aria-label={`${chore.title}, ${chore.note}`}>
    <img className={s.choreIcon} src={iconSrc(chore.icon)} alt="" />
    <span>
      <span className={s.choreTitle}>{chore.title}</span>
      <span className={s.choreNote}>{chore.note}</span>
    </span>
    <span className={s.jj} aria-hidden>+1 짬</span>
  </button>
}
