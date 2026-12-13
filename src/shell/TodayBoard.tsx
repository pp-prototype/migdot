import { Suspense, useState } from 'react'
import { useAuth } from '../shared/auth/context'
import { TodayBoundary, TodayCardFrame } from '../shared/today/TodayCard'
import { todayCards } from './modules'

const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' })

/** The main page's first section: one card per app the user can open, each loading on its own. */
export default function TodayBoard() {
  const auth = useAuth()
  const cards = todayCards(auth.canAccess)
  const [date] = useState(() => dateFormat.format(Date.now()))
  if (!cards.length) return null
  return <section className="today-board" aria-labelledby="today-title">
    <div className="section-heading"><h2 id="today-title">오늘</h2><p>{date}</p></div>
    <div className="today-grid">
      {cards.map(({ id, title, icon, Card }) => <TodayBoundary key={`${id}:${auth.user?.id ?? 'preview'}`} id={id} title={title} icon={icon}>
        <Suspense fallback={<TodayCardFrame id={id} title={title} icon={icon} state={{ status: 'loading' }} />}><Card id={id} title={title} icon={icon} /></Suspense>
      </TodayBoundary>)}
    </div>
  </section>
}
