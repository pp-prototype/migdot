import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { noteHeading } from './records'
import type { LastNote } from './topic-summaries'
import { agoLabel, type TopicState } from './topic-state'
import shell from './learner-shell.module.css'
import styles from './topic-card.module.css'

const shortDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' })

/**
 * A topic pinned to the cork. The quiet memo speaks here (service card, item 6): an open or stalled
 * board shows its last scene; a finished one shows its stamp and span.
 */
export default function TopicCard({ to, cover, name, noteCount, state, lastNote, closedAt, createdAt }: {
  to: string
  cover: string
  name: string
  noteCount: number
  state: TopicState
  lastNote: LastNote | null
  closedAt: string | null
  createdAt: string
}) {
  const finished = state === 'success' || state === 'released'
  return <Link className={styles.card} to={to} data-state={state}>
    {!finished && <span className={shell.pin} aria-hidden="true" />}
    <div className={styles.image}><img src={cover} alt="" /></div>
    {finished && <span className={styles.stamp} data-outcome={state}>{state === 'success' ? '해냈다' : '내려놓음'}</span>}
    <div className={styles.content}>
      <div>
        <div className={styles.titleRow}>
          <h4>{name}</h4>
          <span className={styles.count} role="img" aria-label={`포스트잇 ${noteCount}장`}>
            <span className={`${shell.logo} ${styles.countIcon}`} aria-hidden="true" />
            {noteCount}
          </span>
        </div>
        {!finished && (lastNote
          ? <p className={styles.scene}>
            <span>{state === 'stalled' ? `마지막 포스트잇은 ${agoLabel(lastNote.created_at)}이에요` : `마지막 포스트잇 · ${agoLabel(lastNote.created_at)}`}</span>
            <q>{noteHeading(lastNote)}</q>
          </p>
          : <p className={styles.scene}><span>아직 붙인 포스트잇이 없어요</span></p>)}
      </div>
      <div className={styles.footer}>
        {finished && closedAt
          ? <span><time dateTime={createdAt}>{shortDate.format(new Date(createdAt))}</time> – <time dateTime={closedAt}>{shortDate.format(new Date(closedAt))}</time></span>
          : state === 'stalled' ? <span className={styles.stalled}>멈춘 보드</span> : <span>붙이는 중</span>}
        <span className={styles.action}>{finished ? '책거리 보드' : '보드 열기'}<Icon name="arrow" /></span>
      </div>
    </div>
  </Link>
}
