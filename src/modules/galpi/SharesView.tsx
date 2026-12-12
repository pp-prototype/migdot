import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { formatCourseDate, localToday } from './courses'
import { josa } from './filters'
import { KIND_LABEL } from './model'
import { SHARE_MESSAGE_MAX, SHARE_STATUS_LABEL, shareSummary, type PlaceSnapshot, type Share } from './shares'
import { useGalpi } from './store'
import Thumb from './Thumb'
import styles from './galpi.module.css'

const snapshotPhoto = (place: PlaceSnapshot | undefined) =>
  place && (place.photo_thumb || place.photo_url) ? { thumb: place.photo_thumb || place.photo_url, image: place.photo_url, link: '', site: '' } : null
const sentOn = (share: Share) => formatCourseDate(share.createdAt.slice(0, 10), localToday())

/** Requests to and from me: answer what arrived, follow or withdraw what I sent. */
export default function SharesView() {
  const { backend, shares } = useGalpi()
  const incoming = shares.filter(share => share.toUser === backend.userId)
  // A request just accepted stays in place with a link to what it made, until the page is left.
  const [recent, setRecent] = useState<Record<string, Done>>({})
  const waiting = incoming.filter(share => share.status === 'pending')
  const shown = incoming.filter(share => share.status === 'pending' || recent[share.id])
  const answered = incoming.filter(share => share.status !== 'pending')
  const outgoing = shares.filter(share => share.fromUser === backend.userId)
  return <div className={styles.shares}>
    <section className={styles.panelSection} aria-labelledby="galpi-shares-in">
      <h2 id="galpi-shares-in">받은 공유 <span className={styles.muted}>{waiting.length}</span></h2>
      <p className={styles.muted}>다른 사람이 보낸 갈피와 코스예요. 받으면 고른 우리 갈피에 사본이 생겨요. 방문, 후기, 함께 간 사람은 따라오지 않아요.</p>
      {waiting.length === 0 && <p className={styles.empty}>기다리는 공유가 없어요</p>}
      <ul className={styles.shareList} aria-label="받은 공유">
        {shown.map(share => <li key={share.id}><Incoming share={share} done={recent[share.id]}
          onDone={done => setRecent(prev => ({ ...prev, [share.id]: done }))} /></li>)}
      </ul>
      {answered.length > 0 && <details className={styles.shareHistory}>
        <summary>답한 공유 {answered.length}</summary>
        <ul>{answered.map(share => <li key={share.id}>{share.title} <span className={styles.muted}>· {share.fromName} · {SHARE_STATUS_LABEL[share.status]}</span></li>)}</ul>
      </details>}
    </section>
    <section className={styles.panelSection} aria-labelledby="galpi-shares-out">
      <h2 id="galpi-shares-out">보낸 공유</h2>
      <p className={styles.muted}>갈피 상세나 코스 화면의 <b>공유 요청 보내기</b>로 보내요.</p>
      {outgoing.length === 0 && <p className={styles.empty}>아직 보낸 공유가 없어요</p>}
      <ul className={styles.sentList} aria-label="보낸 공유">
        {outgoing.map(share => <li key={share.id}><Outgoing share={share} /></li>)}
      </ul>
    </section>
  </div>
}

type Done = { to: string; label: string }

function Incoming({ share, done, onDone }: { share: Share; done?: Done; onDone: (done: Done) => void }) {
  const { backend, spaces, current, chooseSpace, reload, reloadShares } = useGalpi()
  const [spaceId, setSpaceId] = useState(current.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const first = share.itemKind === 'place' ? share.payload : share.payload.stops[0]?.place
  async function act(event: FormEvent | null, accept: boolean) {
    event?.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (accept) {
        const made = await backend.acceptShare(share.id, spaceId)
        const space = spaces.find(item => item.id === spaceId)
        onDone({ to: share.itemKind === 'place' ? `/galpi?place=${made}` : `/galpi/courses/${made}`, label: `${space?.name ?? '우리 갈피'}에 넣었어요` })
        if (spaceId === current.id) await reload()
        else chooseSpace(spaceId)
      } else {
        await backend.answerShare(share.id, 'declined')
      }
      await reloadShares()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '저장하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  if (done) return <p className={styles.status} role="status">{share.title} · <Link to={done.to}>{done.label}</Link></p>
  return <form className={styles.shareCard} aria-label={`${share.fromName}${josa(share.fromName, '이', '가')} 보낸 ${share.title}`} onSubmit={event => void act(event, true)}>
    <Thumb photo={snapshotPhoto(first)} kind={first?.kind ?? 'mat'} className={styles.shareThumb} />
    <div className={styles.shareBody}>
      <p className={styles.muted}>{share.fromName}{josa(share.fromName, '이', '가')} 보냄 · {sentOn(share)}</p>
      <h3>{share.title}</h3>
      <p className={styles.muted}>{shareSummary(share)}</p>
      {share.message && <blockquote className={styles.shareMessage}>{share.message}</blockquote>}
      {share.itemKind === 'place' && share.payload.note && <p>{share.payload.note}</p>}
      {share.itemKind === 'place' && share.payload.tags.length > 0 && <p className={styles.muted}>{share.payload.tags.map(tag => `#${tag.label}`).join(' ')}</p>}
      {share.itemKind === 'course' && <ol className={styles.shareStops}>
        {share.payload.stops.map((stop, index) => <li key={index}>
          {stop.start_time && <span className={styles.muted}>{stop.start_time} </span>}{stop.place.name}
          <span className={styles.muted}> · {KIND_LABEL[stop.place.kind]}{stop.memo && ` · ${stop.memo}`}</span>
        </li>)}
      </ol>}
      <div className={styles.inline}>
        {spaces.length > 1 && <label>넣을 우리 갈피
          <select className={styles.select} value={spaceId} onChange={event => setSpaceId(event.target.value)} disabled={busy}>
            {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
          </select>
        </label>}
        <button type="submit" className={styles.primary} disabled={busy}><Icon name="plus" />받기</button>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => void act(null, false)}>거절</button>
      </div>
      {error && <p className={styles.alert} role="alert">{error}</p>}
    </div>
  </form>
}

function Outgoing({ share }: { share: Share }) {
  const { backend, reloadShares } = useGalpi()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function cancel() {
    setBusy(true)
    setError('')
    try {
      await backend.answerShare(share.id, 'cancelled')
      await reloadShares()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '취소하지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  return <div className={styles.sentRow}>
    <span><b>{share.title}</b> <span className={styles.muted}>· {share.itemKind === 'place' ? '갈피' : '코스'} · {share.toEmail} · {sentOn(share)}</span></span>
    <span className={share.status === 'accepted' ? styles.been : styles.muted}>{SHARE_STATUS_LABEL[share.status]}</span>
    {share.status === 'pending' && <button type="button" className={styles.linkButton} disabled={busy} onClick={() => void cancel()}>취소</button>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
  </div>
}

/** "공유 요청 보내기" on a place or a course. */
export function ShareForm({ itemKind, itemId, name }: { itemKind: 'place' | 'course'; itemId: string; name: string }) {
  const { backend, reloadShares } = useGalpi()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function send(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setStatus('')
    try {
      await backend.sendShare(itemKind, itemId, email.trim(), message.trim())
      setStatus(`${email.trim()}에게 ${name} 공유 요청을 보냈어요`)
      setEmail('')
      setMessage('')
      setOpen(false)
      await reloadShares()
    } catch (failure) {
      setStatus(failure instanceof Error ? failure.message : '공유 요청을 보내지 못했어요')
    } finally {
      setBusy(false)
    }
  }
  return <div className={styles.shareForm}>
    <button type="button" className={styles.linkButton} aria-expanded={open} onClick={() => setOpen(value => !value)}><Icon name="arrow" />공유 요청 보내기</button>
    {open && <form onSubmit={send} aria-label={`${name} 공유 요청`}>
      <p className={styles.muted}>{itemKind === 'place'
        ? '갈피 정보, 고른 사진, 메모, 카테고리를 보내요. 방문, 후기, 함께 간 사람은 보내지 않아요.'
        : '코스 이름, 날짜, 메모와 들를 곳을 보내요. 다녀온 기록과 후기는 보내지 않아요.'}</p>
      <label>받는 사람 이메일<input type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="off" placeholder="MIG DOT에 가입한 이메일" /></label>
      <label>한 줄 메시지<input value={message} onChange={event => setMessage(event.target.value)} maxLength={SHARE_MESSAGE_MAX} placeholder="선택" /></label>
      <button type="submit" className={styles.secondary} disabled={busy || !email.trim()}>보내기</button>
    </form>}
    {status && <p className={styles.status} role="status">{status}</p>}
  </div>
}
