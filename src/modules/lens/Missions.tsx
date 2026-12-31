import type { ChangeEvent, MouseEvent } from 'react'
import type { Achievement, Chore } from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc } from './sprites'

export type MissionState = 'cleared' | 'open' | 'locked'
const fmt = (n: number) => n.toLocaleString('ko-KR')

export function MissionRow({ a, points, state, next, note, photo, onTap, onPick, onUndo }: {
  a: Achievement; points: number; state: MissionState; next: boolean; note: string; photo?: string
  onTap: (event: MouseEvent<HTMLButtonElement>) => void; onPick: (file: File) => void; onUndo: () => void
}) {
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPick(file)
  }
  return <div className={s.mission} data-mission={a.id} data-state={state} data-next={next || undefined} data-captured={state === 'cleared' && !!photo}>
    <button type="button" className={s.missionMain} onClick={onTap} aria-label={`${a.title}, ${state === 'cleared' ? '완료' : state === 'locked' ? '잠김' : `${fmt(points)}점`}`}>
      {photo && state === 'cleared'
        ? <img className={s.missionPhoto} src={photo} alt="" />
        : <img className={s.missionIcon} src={iconSrc(a.icon, a.type)} alt="" />}
      <span className={s.missionText}><b>{a.title}</b><small>{note}</small></span>
      <span className={s.missionPoints}>+{fmt(points)}<small>{state === 'cleared' ? '획득' : '점'}</small></span>
    </button>
    {state === 'cleared' && <span className={s.missionTools}>
      <label className={s.toolButton}>{photo ? '사진 바꾸기' : '사진 올리기'}
        <input type="file" accept="image/*" className={s.srOnly} onChange={pick} aria-label={`사진 올리기: ${a.title}`} />
      </label>
      <button type="button" className={s.toolButton} onClick={onUndo}>되돌리기</button>
    </span>}
  </div>
}

export function WeeklyRow({ chore, done, onClaim }: { chore: Chore; done: boolean; onClaim: (event: MouseEvent<HTMLButtonElement>) => void }) {
  return <div className={s.mission} data-mission={chore.id} data-state={done ? 'cleared' : 'open'}>
    <span className={s.missionMain} aria-hidden={false}>
      <img className={s.missionIcon} src={iconSrc(chore.icon)} alt="" />
      <span className={s.missionText}><b>{chore.title}</b><small>{chore.minutes}분 · 짬 코인 +300 · 패스 +100</small></span>
      <button type="button" className={s.claim} onClick={onClaim} aria-label={`${chore.title} ${done ? '받음' : '완료'}`}>{done ? '받음' : '완료'}</button>
    </span>
  </div>
}
