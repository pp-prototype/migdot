import { pasteScreenshot } from './paste'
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
  return <div className={s.mission} data-mission={a.id} onPaste={event => {
    if (state === 'cleared') pasteScreenshot(event.nativeEvent, onPick)
  }} data-state={state} data-next={next || undefined} data-captured={state === 'cleared' && !!photo}>
    <button type="button" className={s.missionMain} onClick={onTap} aria-label={`${a.title}, ${state === 'cleared' ? '완료 · 전시실 보기' : state === 'locked' ? '잠김' : `${fmt(points)}점`}`}>
      {photo && state === 'cleared'
        ? <img className={s.missionPhoto} src={photo} alt="" />
        : <img className={s.missionIcon} src={iconSrc(a.icon, a.type)} alt="" />}
      <span className={s.missionText}><b>{a.title}</b><small>{note}</small></span>
      <span className={s.missionPoints}>+{fmt(points)}<small>{state === 'cleared' ? '획득' : '점'}</small></span>
    </button>
    {a.unlock && <details className={s.guide}>
      <summary>{a.type === 'PLAY' ? '탐구 질문' : '플레이 가이드'}</summary>
      <p>{a.unlock}</p>
    </details>}
    {state === 'cleared' && <span className={s.missionTools}>
      <label className={s.toolButton}>{photo ? '사진 바꾸기' : '사진 올리기'}
        <input type="file" accept="image/*" className={s.srOnly} onChange={pick} aria-label={`사진 올리기: ${a.title}`} />
      </label>
      <button type="button" className={s.toolButton} onClick={event => event.currentTarget.focus()}
        title="여기를 선택하고 스크린샷을 붙여넣으세요">붙여넣기 ⌘/Ctrl+V</button>
      <button type="button" className={s.toolButton} onClick={onUndo}>되돌리기</button>
    </span>}
  </div>
}

export function WeeklyRow({ chore, done, onClaim }: { chore: Chore; done: boolean; onClaim: (event: MouseEvent<HTMLButtonElement>) => void }) {
  return <div className={s.mission} data-mission={chore.id} data-state={done ? 'cleared' : 'open'}>
    <span className={s.missionMain} aria-hidden={false}>
      <img className={s.missionIcon} src={iconSrc(chore.icon)} alt="" />
      <span className={s.missionText}><b>{chore.title}</b><small>{chore.minutes}분</small></span>
      <button type="button" className={s.claim} onClick={onClaim} aria-label={`${chore.title} ${done ? '되돌리기' : '완료'}`}>{done ? '되돌리기' : '완료'}</button>
    </span>
  </div>
}
