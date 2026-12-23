import type { CSSProperties } from 'react'
import { DAY_PIECE_LIMIT, monthPicture, monthPictures, PIECES_PER_MONTH, seoulDay, TOKEN_LIMIT, type DailyDots, type DotDay, type MonthPicture } from '../../supabase/functions/_shared/daily-dots.ts'
import { pictureArt } from '../shared/dots/art'
import { pictures } from '../shared/dots/pictures'
import { useDailyDots } from '../shared/dots/useDailyDots'

/*
 * "오늘의 점" on the home: the streak, today's state, rest tokens and this month's picture. The picture is one image
 * cut into a square grid; each app recorded adds a piece at a random place (three a day at most) and missing pieces
 * wait as shadows. Thirty uses in a month complete it. Earlier months sit in a small strip on top of the card.
 */
export function DotsCard() {
  const { state } = useDailyDots()
  if (state.status !== 'ready') return null
  return <DotsSummary dots={state.dots} />
}

const monthName = (month: string) => `${Number(month.slice(5, 7))}월`

function todayLine(dots: DailyDots, month: MonthPicture) {
  const gained = month.tiles.filter(tile => tile.day === dots.today).length
  if (month.full) return gained ? `오늘 ${gained}조각으로 ${monthName(month.month)} 그림을 완성했어요.` : `${monthName(month.month)} 그림을 완성했어요. 연속은 계속 이어 가요.`
  if (dots.todayDone) return gained < DAY_PIECE_LIMIT ? `오늘 ${gained}조각을 모았어요. 다른 앱에 기록하면 한 조각 더 들어와요.` : `오늘 몫 ${DAY_PIECE_LIMIT}조각을 다 모았어요. 내일 또 만나요.`
  if (dots.streak > 0) return `오늘 1분이면 ${dots.streak + 1}일째 조각이 들어와요.`
  return '아무 앱에서나 기록 하나를 남기면 첫 조각이 들어와요.'
}

function DotsSummary({ dots }: { dots: DailyDots }) {
  const months = monthPictures(dots.days, dots.today, pictures)
  const month = months[months.length - 1]
  const earlier = months.slice(0, -1).reverse()
  return <section className="dots-card" aria-label="오늘의 점">
    {earlier.length > 0 && <ul className="dots-album" aria-label="지난달까지 모은 그림">
      {earlier.map(past => <li key={past.month}>
        <DotPicture month={past} />
        <span>{past.month.slice(0, 4) === month.month.slice(0, 4) ? '' : `${past.month.slice(2, 4)}년 `}{monthName(past.month)}{past.full ? ' 완성' : ''}<small>{past.filled}/{past.size}</small></span>
      </li>)}
    </ul>}
    <div className="dots-copy">
      <p className="eyebrow"><span className="gold-dot" />오늘의 점</p>
      <h2 id="dots-title"><strong>{dots.streak}</strong>일 연속</h2>
      <p className={dots.todayDone ? 'dots-today done' : 'dots-today'} role="status">{todayLine(dots, month)}</p>
      <dl className="dots-meta">
        <div><dt>최고 기록</dt><dd>{dots.best}일</dd></div>
        <div><dt>쉬는 날 토큰</dt><dd aria-label={`${dots.tokens}개 / 최대 ${TOKEN_LIMIT}개`}>{Array.from({ length: TOKEN_LIMIT }, (_, i) => <span key={i} className={i < dots.tokens ? 'token on' : 'token'} />)}</dd></div>
        <div><dt>이달 남은 날</dt><dd>{month.daysLeft}일</dd></div>
      </dl>
      <p className="dots-note">앱 하나에 기록할 때마다 그림 한 조각, 하루 {DAY_PIECE_LIMIT}조각까지 들어와요. 조각은 그림 어디에든 무작위로 들어오고, 한 달에 {PIECES_PER_MONTH}조각을 모으면 그림이 완성돼요. 다 모으지 못한 그림도 그달의 그림으로 위에 남아요. 하루 이틀 쉬어도 모아 둔 토큰이 연속을 잇고 한 조각을 채워요.</p>
    </div>
    <figure className="dots-figure">
      <DotPicture month={month} today={dots.today} next />
      <figcaption>{monthName(month.month)}의 그림 <b>{month.picture.title}</b> · {month.filled}/{month.size}조각</figcaption>
    </figure>
  </section>
}

/**
 * The month picture: collected pieces show the image, missing ones a shadow of it. `today` marks today's pieces,
 * `next` the piece that comes next.
 */
export function DotPicture({ month, today = null, next = false }: { month: MonthPicture; today?: string | null; next?: boolean }) {
  const art = pictureArt[month.picture.id]
  const label = month.full ? `${monthName(month.month)} ${month.picture.title}, 완성한 그림` : `${monthName(month.month)} ${month.picture.title}, ${month.size}조각 중 ${month.filled}조각을 모은 그림`
  const grid = month.picture.grid
  return <div className={month.full ? 'dot-picture full' : 'dot-picture'} style={{ '--grid': grid } as CSSProperties} role="img" aria-label={label}>
    {month.tiles.map(tile => {
      const classes = ['dot-tile', tile.kind ?? 'missing', today && tile.day === today ? 'today' : '', next && !month.closed && tile.piece === month.filled ? 'next' : ''].filter(Boolean).join(' ')
      const style = art ? {
        backgroundImage: `url(${art})`,
        backgroundSize: `${grid * 100}% ${grid * 100}%`,
        backgroundPosition: `${(tile.col / (grid - 1)) * 100}% ${(tile.row / (grid - 1)) * 100}%`,
      } : undefined
      return <span key={tile.index} className={classes} style={style} />
    })}
  </div>
}

/** For visitors and pending accounts: a month picture half collected, in place of the old app constellation. */
export function DotsSample() {
  const month = seoulDay().slice(0, 7)
  const days: DotDay[] = Array.from({ length: 10 }, (_, i) => ({ day: `${month}-${String(i + 1).padStart(2, '0')}`, kind: i === 6 ? 'frozen' : 'active', modules: i % 2 ? ['a', 'b'] : ['a'] }))
  return <figure className="dots-sample" aria-label="기록할 때마다 한 조각씩 모으는 그림 예시">
    <DotPicture month={monthPicture(days, month, `${month}-28`, pictures)} />
    <figcaption>앱에 기록할 때마다 한 조각씩, 한 달에 그림 한 장을 완성해요</figcaption>
  </figure>
}
