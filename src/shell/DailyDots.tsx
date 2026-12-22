import type { CSSProperties } from 'react'
import { monthPicture, seoulDay, TOKEN_LIMIT, type DailyDots, type DotDay, type MonthPicture } from '../../supabase/functions/_shared/daily-dots.ts'
import { pictures } from '../shared/dots/pictures'
import { useDailyDots } from '../shared/dots/useDailyDots'

/*
 * "오늘의 점" on the home: the streak, today's state, rest tokens and this month's dot picture. Each app recorded
 * today paints one more cell; the cells spread over the whole grid so the picture's silhouette shows as it fills.
 */
export function DotsCard() {
  const { state } = useDailyDots()
  if (state.status !== 'ready') return null
  return <DotsSummary dots={state.dots} />
}

const monthName = (month: string) => `${Number(month.slice(5, 7))}월`

function todayLine(dots: DailyDots, month: MonthPicture) {
  const painted = month.cells.filter(cell => cell.day === dots.today).length
  if (month.full) return painted ? `오늘 ${painted}칸으로 ${monthName(month.month)} 그림을 꽉 채웠어요.` : `${monthName(month.month)} 그림을 꽉 채웠어요. 연속은 계속 이어 가요.`
  if (dots.todayDone) return `오늘 ${painted}칸을 채웠어요. 다른 앱에 기록하면 한 칸 더 채워져요.`
  if (dots.streak > 0) return `오늘 1분이면 ${dots.streak + 1}일째 칸이 채워져요.`
  return '아무 앱에서나 기록 하나를 남기면 첫 칸이 채워져요.'
}

function DotsSummary({ dots }: { dots: DailyDots }) {
  const month = monthPicture(dots.days, dots.today.slice(0, 7), dots.today, pictures)
  return <section className="dots-card" aria-label="오늘의 점">
    <div className="dots-copy">
      <p className="eyebrow"><span className="gold-dot" />오늘의 점</p>
      <h2 id="dots-title"><strong>{dots.streak}</strong>일 연속</h2>
      <p className={dots.todayDone ? 'dots-today done' : 'dots-today'} role="status">{todayLine(dots, month)}</p>
      <dl className="dots-meta">
        <div><dt>최고 기록</dt><dd>{dots.best}일</dd></div>
        <div><dt>쉬는 날 토큰</dt><dd aria-label={`${dots.tokens}개 / 최대 ${TOKEN_LIMIT}개`}>{Array.from({ length: TOKEN_LIMIT }, (_, i) => <span key={i} className={i < dots.tokens ? 'token on' : 'token'} />)}</dd></div>
        <div><dt>이달 남은 날</dt><dd>{month.daysLeft}일</dd></div>
      </dl>
      <p className="dots-note">앱 하나에 기록할 때마다 한 칸, 여러 앱을 쓴 날은 그만큼 더 채워져요. 그림은 매달 모두 같은 그림으로 새로 시작하고, 다 채우지 못한 그림도 그대로 남아요. 하루 이틀 쉬어도 모아 둔 토큰이 연속을 잇고 한 칸을 채워요.</p>
    </div>
    <figure className="dots-figure">
      <DotPicture month={month} today={dots.today} next />
      <figcaption>{month.full || month.closed ? month.picture.title : `${monthName(month.month)}의 그림`} · {month.filled}/{month.size}칸</figcaption>
    </figure>
  </section>
}

/** A month picture on its grid. `today` animates the cells painted today; `next` outlines the cell to fill next. */
export function DotPicture({ month, today = null, next = false }: { month: MonthPicture; today?: string | null; next?: boolean }) {
  const cols = Math.max(...month.picture.rows.map(line => line.length))
  const upcoming = next && !month.closed ? month.filled : -1
  return <div className="dot-picture" style={{ '--cols': cols, '--rows': month.picture.rows.length } as CSSProperties} role="img" aria-label={`${month.size}칸 중 ${month.filled}칸을 채운 그림`}>
    {month.cells.map(cell => {
      const classes = ['dot-cell', cell.ink ? 'ink' : 'bg', cell.kind ?? '', today && cell.day === today ? 'today' : '', cell.order === upcoming ? 'next' : ''].filter(Boolean).join(' ')
      return <span key={`${cell.row}:${cell.col}`} className={classes} />
    })}
  </div>
}

/** For visitors and pending accounts: a month picture about half filled, in place of the old app constellation. */
export function DotsSample() {
  const month = seoulDay().slice(0, 7)
  const days: DotDay[] = Array.from({ length: 16 }, (_, i) => ({ day: `${month}-${String(i + 1).padStart(2, '0')}`, kind: i === 9 ? 'frozen' : 'active', modules: ['a', 'b'] }))
  return <figure className="dots-sample" aria-label="하루 한 칸씩 채우는 점 그림 예시">
    <DotPicture month={monthPicture(days, month, `${month}-28`, pictures)} />
    <figcaption>앱에 기록할 때마다 한 칸씩, 한 달 동안 그림을 채워요</figcaption>
  </figure>
}
