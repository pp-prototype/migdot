import type { CSSProperties } from 'react'
import { pictureProgress, TOKEN_LIMIT, type DailyDots, type PictureState } from '../../supabase/functions/_shared/daily-dots.ts'
import { pictures } from '../shared/dots/pictures'
import { useDailyDots } from '../shared/dots/useDailyDots'

/*
 * "오늘의 점" on the home: the streak, today's state, rest tokens and the dot picture the filled days are painting.
 * The picture keeps its name hidden until the last cell, like a nonogram: the clues hint at it, the cells reveal it.
 */
export function DotsCard() {
  const { state } = useDailyDots()
  if (state.status !== 'ready') return null
  return <DotsSummary dots={state.dots} />
}

function DotsSummary({ dots }: { dots: DailyDots }) {
  const { completed, current } = pictureProgress(dots.days, pictures)
  const done = current.filled === current.size
  return <section className="dots-card" aria-label="오늘의 점">
    <div className="dots-copy">
      <p className="eyebrow"><span className="gold-dot" />오늘의 점</p>
      <h2 id="dots-title"><strong>{dots.streak}</strong>일 연속</h2>
      <p className={dots.todayDone ? 'dots-today done' : 'dots-today'} role="status">{dots.todayDone ? '오늘 칸을 채웠어요. 내일 또 만나요.' : dots.streak > 0 ? `오늘 1분이면 ${dots.streak + 1}일째 칸이 채워져요.` : '아무 앱에서나 기록 하나를 남기면 첫 칸이 채워져요.'}</p>
      <dl className="dots-meta">
        <div><dt>최고 기록</dt><dd>{dots.best}일</dd></div>
        <div><dt>쉬는 날 토큰</dt><dd aria-label={`${dots.tokens}개 / 최대 ${TOKEN_LIMIT}개`}>{Array.from({ length: TOKEN_LIMIT }, (_, i) => <span key={i} className={i < dots.tokens ? 'token on' : 'token'} />)}</dd></div>
        <div><dt>완성한 그림</dt><dd>{completed.length}장</dd></div>
      </dl>
      <p className="dots-note">하루 이틀 쉬어도 모아 둔 토큰이 그 칸을 대신 채워요. 7일을 이으면 하나씩, 두 개까지 모입니다.</p>
    </div>
    <figure className="dots-figure">
      <DotPicture state={current} today={dots.todayDone ? dots.today : null} next={!dots.todayDone} />
      <figcaption>{done ? current.picture.title : `${completed.length + 1}번째 그림`} · {current.filled}/{current.size}칸</figcaption>
    </figure>
  </section>
}

/** A picture as a nonogram grid. `today` marks the cell filled today; `next` outlines where today's dot will go. */
export function DotPicture({ state, today = null, next = false }: { state: PictureState; today?: string | null; next?: boolean }) {
  const width = state.colClues.length
  const height = state.rowClues.length
  const byPosition = new Map(state.cells.map(cell => [`${cell.row}:${cell.col}`, cell]))
  const upcoming = next ? state.cells.find(cell => cell.kind === null) : undefined
  return <div className="dot-picture" style={{ '--cols': width, '--rows': height } as CSSProperties} role="img" aria-label={`${state.size}칸 중 ${state.filled}칸을 채운 그림`}>
    <span className="dot-corner" />
    {state.colClues.map((clue, col) => <span key={`c${col}`} className="dot-clue col">{clue.length ? clue.map((n, i) => <b key={i}>{n}</b>) : <b>0</b>}</span>)}
    {state.rowClues.map((clue, row) => [
      <span key={`r${row}`} className="dot-clue row">{clue.length ? clue.map((n, i) => <b key={i}>{n}</b>) : <b>0</b>}</span>,
      ...Array.from({ length: width }, (_, col) => {
        const cell = byPosition.get(`${row}:${col}`)
        const kind = cell?.kind
        const classes = ['dot-cell', kind ?? '', cell && today && cell.day === today ? 'today' : '', cell && cell === upcoming ? 'next' : ''].filter(Boolean).join(' ')
        return <span key={`${row}:${col}`} className={classes} />
      }),
    ])}
  </div>
}

/** For visitors and pending accounts: what a few days look like, in place of the old app constellation. */
export function DotsSample() {
  const sample = pictureProgress([0, 1, 2, 3].map(i => ({ day: `sample-${i}`, kind: i === 2 ? 'frozen' as const : 'active' as const })), pictures).current
  return <figure className="dots-sample" aria-label="하루 한 칸씩 채우는 점 그림 예시">
    <DotPicture state={sample} />
    <figcaption>기록한 날마다 한 칸씩, 점으로 그림을 완성해요</figcaption>
  </figure>
}
