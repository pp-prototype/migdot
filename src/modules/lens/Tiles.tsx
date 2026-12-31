import type { ChangeEvent, CSSProperties, MouseEvent } from 'react'
import type { BoardAchievement, BoardChore, Project } from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc, TYPE_STYLE } from './sprites'

type Click = (event: MouseEvent<HTMLButtonElement>) => void

type Moment = { photo?: string; onPick: (file: File) => void; onUndo: () => void }

export function AchievementTile({ item, project, onClick, shaking, moment }: { item: BoardAchievement; project: Project; onClick: Click; shaking: boolean; moment: Moment }) {
  const { achievement: a, status, prep } = item
  const style = TYPE_STYLE[a.type]
  const needs = a.after.flatMap(id => project.achievements.find(other => other.id === id)?.title ?? [])
  const meta = status === 'locked' ? `선행: ${needs.join(', ')}` : a.prep && status === 'open' ? `준비 ${prep}/${a.prep}` : a.unlock
  const photo = status === 'cleared' ? moment.photo : undefined
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) moment.onPick(file)
  }
  return <div className={`${s.cell} ${s[item.size]}`} data-achievement={a.id} data-captured={!!photo}>
  <button type="button" onClick={onClick}
    className={`${s.tile} ${s.ach} ${shaking ? s.shake : ''}`}
    style={{ '--c': style.color } as CSSProperties}
    data-kind="achievement" data-status={status} data-type={a.type}
    aria-label={`${a.title}, ${status === 'cleared' ? '깸' : status === 'locked' ? `잠김, ${meta}` : meta}`}>
    {photo
      ? <img className={s.photo} src={photo} alt="" />
      : <><span className={s.art} style={{ backgroundImage: `url("${style.scene}")` }} aria-hidden />
        <img className={s.sprite} src={iconSrc(a.icon, a.type)} alt="" /></>}
    <span className={`${s.tag} ${style.dark ? s.tagDark : ''}`}>{style.label}</span>
    <span className={s.reward}>+{a.reward} LV</span>
    <span className={s.info}>
      <span className={s.title}>{a.title}</span>
      <span className={s.meta}>{meta}</span>
      {a.prep && status === 'open' ? <span className={s.prep} aria-hidden>
        {Array.from({ length: a.prep }, (_, i) => <i key={i} data-on={i < prep || undefined} />)}
      </span> : null}
    </span>
    {status === 'cleared' && (photo ? <span className={s.ribbon}>CLEAR</span> : <span className={s.stamp}>CLEAR</span>)}
  </button>
  {status === 'cleared' && <span className={s.moment}>
    <label className={s.momentButton}>
      {photo ? '사진 바꾸기' : '사진 올리기'}
      <input type="file" accept="image/*" className={s.srOnly} onChange={pick} aria-label={`사진 올리기: ${a.title}`} />
    </label>
    <button type="button" className={`${s.momentButton} ${s.momentGhost}`} onClick={moment.onUndo}>되돌리기</button>
  </span>}
  </div>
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
