import { useEffect, useRef, type CSSProperties } from 'react'
import { noteHeading, type NoteRecord, type TopicRecord } from './records'
import { recap } from './topic-state'
import PhotoCount from './PhotoCount'
import shell from './learner-shell.module.css'
import styles from './finished.module.css'

const paperTones = ['yellow', 'mint', 'peach', 'blue'] as const
const longDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' })
const shortDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })

/** A stable pseudo-random number in [-1, 1) per post-it, so the sheet looks the same on every visit. */
function jitter(id: string, salt: number) {
  let hash = salt * 2654435761
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 2246822519)
  return ((hash >>> 0) % 2000) / 1000 - 1
}

/**
 * The 책거리 board (service card, item 9): when a topic closes, its post-its gather onto one sheet like a
 * rolling paper, and the recap sits in the middle. `arriving` plays the gathering once, right after closing.
 */
export default function FinishedBoard({ topic, notes, arriving, selected, onOpen }: {
  topic: TopicRecord
  notes: NoteRecord[]
  arriving: boolean
  selected: string | null
  onOpen: (id: string, button: HTMLButtonElement) => void
}) {
  const summary = recap(topic, notes)
  const success = topic.outcome === 'success'
  const heading = useRef<HTMLHeadingElement>(null)
  // Right after closing, the button that opened the dialog is gone: land on the board's title.
  useEffect(() => {
    if (arriving) heading.current?.focus({ preventScroll: true })
  }, [arriving])
  return <section className={`${shell.cork} ${styles.frame}`} aria-labelledby="finished-title" data-arriving={arriving || undefined} style={{ "--count": summary.count } as CSSProperties}>
    <div className={styles.sheet}>
      <header className={styles.recap}>
        <span className={styles.stamp} data-outcome={topic.outcome ?? undefined}>{success ? '해냈다' : '내려놓음'}</span>
        <p className={styles.kicker}>책거리 보드</p>
        <h2 id="finished-title" ref={heading} tabIndex={-1}>{topic.name}</h2>
        <p className={styles.period}>
          <time dateTime={summary.start}>{longDate.format(new Date(summary.start))}</time> – <time dateTime={summary.end}>{longDate.format(new Date(summary.end))}</time>
          <span> · {summary.spanDays}일</span>
        </p>
        <dl className={styles.stats}>
          <div><dt>포스트잇</dt><dd>{summary.count}<small>장</small></dd></div>
          <div><dt>붙인 날</dt><dd>{summary.activeDays}<small>일</small></dd></div>
          {summary.photos.length > 0 && <div><dt>사진</dt><dd>{summary.photos.length}<small>장</small></dd></div>}
        </dl>
        {topic.closing_note && <blockquote className={styles.closingNote}>{topic.closing_note}</blockquote>}
        {summary.first && <div className={styles.ends}>
          <figure><figcaption>처음 · {shortDate.format(new Date(summary.first.created_at))}</figcaption><p>{noteHeading(summary.first)}</p></figure>
          {summary.last && <figure><figcaption>끝 · {shortDate.format(new Date(summary.last.created_at))}</figcaption><p>{noteHeading(summary.last)}</p></figure>}
        </div>}
        {summary.photos.length > 1 && <ol className={styles.photos} aria-label="사진으로 이어 보기">
          {summary.photos.map(photo => <li key={photo.key}><img src={photo.url} loading="lazy" alt={`#${photo.number} 사진`} /></li>)}
        </ol>}
      </header>
      {summary.ordered.map((note, index) => <button
        key={note.id}
        className={styles.tile}
        data-tone={paperTones[Number.parseInt(note.id.slice(-1), 16) % paperTones.length]}
        aria-label={`#${note.registration_number} ${noteHeading(note)}`}
        aria-current={selected === note.id ? 'true' : undefined}
        aria-controls={selected === note.id ? 'learning-note-detail' : undefined}
        style={{
          '--tilt': `${jitter(note.id, 1) * 3}deg`,
          '--from-x': `${jitter(note.id, 2) * 18}vw`,
          '--from-y': `${-8 - Math.abs(jitter(note.id, 3)) * 14}vh`,
          '--from-tilt': `${jitter(note.id, 4) * 24}deg`,
          '--order': Math.min(index, 24),
        } as CSSProperties}
        onClick={event => onOpen(note.id, event.currentTarget)}
      >
        <span className={styles.number}>#{note.registration_number}</span>
        {note.photos.length > 0 && <span className={styles.photo}><img src={note.photos[0].url} loading="lazy" alt="" /><PhotoCount count={note.photos.length} /></span>}
        <span className={styles.heading}>{noteHeading(note)}</span>
        <span className={styles.date}>{shortDate.format(new Date(note.created_at))}</span>
      </button>)}
      {summary.count === 0 && <p className={styles.blank}>붙인 포스트잇 없이 닫은 보드입니다.</p>}
    </div>
  </section>
}
