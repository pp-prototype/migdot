import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import RecordEditor, { type Draft } from './RecordEditor'
import TopicCard from './TopicCard'
import ClosingDialog from './ClosingDialog'
import FinishedBoard from './FinishedBoard'
import LearnerHeader from './LearnerHeader'
import LearnerTools from './LearnerTools'
import { Icon } from '../../shared/Icon'
import shell from './learner-shell.module.css'
import { noteHeading, type LearningRecords, type NoteRecord, type TopicRecord } from './records'
import type { TopicActivity } from './topic-summaries'
import { agoLabel, topicState, type TopicState } from './topic-state'
import PhotoCount from './PhotoCount'
import { clipboardImages, thumbnailUrl } from './thumbnail'
import { randomId } from '../../shared/lib/uuid'
import defaultCover from './assets/design.svg'
import styles from './cloud.module.css'

const paperTones = ['yellow', 'mint', 'peach', 'blue'] as const

const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' })

type Library = { topics: (TopicRecord & TopicActivity)[]; topic: TopicRecord | null; notes: NoteRecord[] }

type Mode = 'sample' | 'trial'

/** The real screens. `mode` is for the local preview: sample boards, or an empty trial board under /try. */
export default function CloudLearner({ records, mode }: { records: LearningRecords; mode?: Mode }) {
  const trial = mode === 'trial'
  const { '*': subpath = '' } = useParams()
  const path = trial ? subpath.slice(3).replace(/^\//, '') : subpath
  const root = trial ? '/post-it-learner/try' : '/post-it-learner'
  const topicId = /^topics\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(path)?.[1]
  return <LibraryView key={path} records={records} root={root} mode={mode} topicId={topicId} invalid={Boolean(path && !topicId)} />
}

/** Boards in progress share the cork, stalled ones after the rest; finished ones hang on the wall. */
const shelves: { key: 'open' | 'finished'; title: string; states: TopicState[] }[] = [
  { key: 'open', title: '붙이는 중', states: ['open', 'stalled'] },
  { key: 'finished', title: '완성한 보드', states: ['success', 'released'] },
]

function LibraryView({ records, root, mode, topicId, invalid }: { records: LearningRecords; root: string; mode?: Mode; topicId?: string; invalid: boolean }) {
  const [library, setLibrary] = useState<Library | null>(null)
  const [error, setError] = useState(false)
  const [status, setStatus] = useState('')
  const [revision, setRevision] = useState(0)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [pasted, setPasted] = useState<{ draft: string; files: File[] } | null>(null)
  const [closing, setClosing] = useState(false)
  const [arriving, setArriving] = useState(false)
  const detail = useRef<HTMLElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const pendingFocus = useRef<string | null>(null)
  const addNote = useRef<HTMLButtonElement>(null)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const query = params.get('q') ?? ''
  const noteId = params.get('note')
  const refresh = () => setRevision(value => value + 1)

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') setRevision(value => value + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [])

  useEffect(() => {
    if (invalid) return
    let current = true
    async function read(): Promise<Library> {
      if (!topicId) return { topics: await records.loadTopics(), topic: null, notes: [] }
      const [topic, notes] = await Promise.all([records.loadTopic(topicId), records.loadNotes(topicId)])
      return { topics: [], topic, notes }
    }
    read().then(result => {
      if (!current) return
      setLibrary(result)
      setError(false)
    }).catch(() => {
      if (current) setError(true)
    })
    return () => { current = false }
  }, [records, topicId, invalid, revision])

  useEffect(() => {
    if (noteId && pendingFocus.current === noteId) {
      pendingFocus.current = null
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'start' })
    }
  }, [noteId])

  // An editor opened by a paste had no button to return focus to: land on 새 포스트잇.
  const hadDraft = useRef(false)
  useEffect(() => {
    if (!draft && hadDraft.current && document.activeElement === document.body) addNote.current?.focus()
    hadDraft.current = Boolean(draft)
  }, [draft])

  const boardTopic = library?.topic && !library.topic.outcome ? library.topic.id : undefined
  useEffect(() => {
    if (!boardTopic || draft) return
    const topic = boardTopic
    function onPaste(event: ClipboardEvent) {
      const files = clipboardImages(event.clipboardData)
      if (!files.length || event.defaultPrevented) return
      event.preventDefault()
      const id = randomId()
      setPasted({ draft: id, files })
      setDraft({ kind: 'note', id, topic })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [boardTopic, draft])

  function openNote(id: string, button: HTMLButtonElement) {
    opener.current = button
    if (noteId === id) {
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'start' })
      return
    }
    pendingFocus.current = id
    updateParam('note', id)
  }

  function closeNote(deleted = false) {
    updateParam('note', '', true)
    const target = !deleted && opener.current?.isConnected ? opener.current : addNote.current
    target?.focus()
    opener.current = null
  }

  function updateParam(key: string, value: string, replace = false) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace })
  }

  function finish(message: string, createdTopic?: string, deleted?: boolean) {
    setDraft(null)
    if (createdTopic) {
      navigate(`${root}/topics/${createdTopic}`)
      return
    }
    if (deleted) closeNote(true)
    setStatus(message)
    refresh()
  }

  const topic = library?.topic
  const notes = library?.notes ?? []
  const latestUpload = notes.reduce<string | null>((latest, note) => (!latest || Date.parse(note.created_at) > Date.parse(latest) ? note.created_at : latest), null)
  const state = topic ? topicState(topic, latestUpload) : null
  const finished = state === 'success' || state === 'released'

  async function reopen() {
    if (!topic || !window.confirm('보드를 다시 열까요? 지금의 한 줄 소감은 지워지고, 다음에 닫을 때 책거리 보드가 새로 엮입니다.')) return
    try {
      await records.saveRecord({ id: topic.id, version: topic.version, fields: { outcome: null, closing_note: '' } })
      setArriving(false)
      setStatus('보드를 다시 열었습니다.')
      refresh()
    } catch {
      setStatus('보드를 다시 열지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.')
    }
  }
  const selected = notes.find(note => note.id === noteId)
  const matches = (value: string) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  const visibleNotes = notes.filter(note => matches(`${note.title} ${note.body} ${note.tag}`))
  const visibleTopics = library?.topics.filter(item => matches(`${item.name} ${item.description}`)) ?? []
  const missing = invalid || (topicId && library && !topic)

  const tools = <LearnerTools
    label={topic ? '포스트잇 검색' : '주제 검색'}
    query={query}
    onSearch={value => updateParam('q', value, true)}
    searchable={!finished}
    create={finished ? undefined : <button ref={topic ? addNote : undefined} className={shell.create} onClick={() => {
      const id = randomId()
      setDraft(topic ? { kind: 'note', id, topic: topic.id } : { kind: 'topic', id })
    }}>
      <span className={`${shell.logo} ${shell.createPaper}`} aria-hidden="true"><Icon name="plus" /></span>
      {topic ? '새 포스트잇' : '새 주제'}
    </button>}
    management={{ label: topic ? '보드 관리' : '목록 관리', actions: <>
      {topic && <button onClick={() => setDraft({ kind: 'topic', id: topic.id, record: topic })}><Icon name="edit" />주제 수정</button>}
      {topic && !finished && <button onClick={() => setClosing(true)}><Icon name="check" />주제 닫기</button>}
      {topic && finished && <button onClick={() => void reopen()}><Icon name="refresh" />다시 열기</button>}
      <button onClick={refresh}><Icon name="refresh" />새로고침</button>
    </> }}
  />
  const searching = Boolean(query.trim())
  const empty = topic ? visibleNotes.length === 0 : visibleTopics.length === 0
  const emptyMessage = topic
    ? <>아직 포스트잇이 없습니다. 하다가 떠오른 것을 한 장 붙여 보세요.<span className={styles.pasteHint}> 캡처는 이 보드에서 Ctrl+V로 바로 붙일 수 있습니다.</span></>
    : '아직 주제가 없습니다. 지금 하고 있는 게임, 책, 공부를 주제로 만들어 보세요.'

  return <div className={styles.learner}>
    <LearnerHeader root={root} inTopic={Boolean(topicId)} />

    {mode === 'sample' && <div className={shell.notice}>
      <p>예시 보드로 둘러보는 중 · 바꾼 내용은 새로고침하면 처음으로 돌아갑니다</p>
      <Link to="/post-it-learner/try">빈 보드로 시작하기</Link>
    </div>}
    {mode === 'trial' && <div className={shell.notice}>
      <p>빈 보드로 체험하는 중 · 작성한 기록은 이 탭에서만 유지되며 새로고침하면 초기화됩니다</p>
      <Link to="/post-it-learner">예시 보드 보기</Link>
    </div>}
    {status && <p className={styles.status} role="status">{status}</p>}
    {error && <div className={styles.feedback}>
      <p role="alert">기록을 불러오지 못했습니다. 연결 상태 또는 로그인 상태를 확인해 주세요.</p>
      <button onClick={refresh}>다시 불러오기</button>
    </div>}
    {missing ? <div className={shell.cork}><div className={shell.emptyNote}><span className={shell.pin} aria-hidden="true" /><h2>주제를 찾을 수 없습니다</h2><Link to={root}>주제 목록</Link></div></div>
      : !library ? !error && <p className={styles.status} role="status">기록을 불러오는 중입니다</p>
        : <>
          <div className={shell.sectionHead}>
            <div>
              {!finished && <h2 id={topic ? undefined : 'learning-topic-list'}>
                {topic ? topic.name : <>주제 <span>{visibleTopics.length}개</span></>}
              </h2>}
              {topic?.description && <p>{topic.description}</p>}
            </div>
            {tools}
          </div>
          {noteId && (
            <section key={noteId} ref={detail} id="learning-note-detail" className={styles.detail} aria-label="포스트잇 상세" tabIndex={-1}>
              <span className={shell.pin} aria-hidden="true" />
              <div className={styles.detailHeading}>
                {selected?.title && <h2>{selected.title}</h2>}
                <button className={styles.backToBoard} onClick={() => closeNote()}><Icon name="back" />목록으로</button>
              </div>
              {selected ? <>
                {selected.photos.length > 0 && <div className={styles.detailPhotos}>
                  {selected.photos.map((photo, index) => <img key={photo.path ?? 'row'} className={styles.detailPhoto} src={photo.url}
                    alt={selected.photos.length > 1 ? `포스트잇 첨부 사진 ${index + 1}` : '포스트잇 첨부 사진'} />)}
                </div>}
                {selected.body && <p className={styles.body}>{selected.body}</p>}
                <p className={styles.meta}>{selected.registration_number && <><span className={shell.noteNumber}>#{selected.registration_number}</span> · </>}{dateFormat.format(new Date(selected.created_at))}{selected.tag && ` · #${selected.tag}`}</p>
                <button className={shell.detailAction} onClick={() => setDraft({ kind: 'note', id: selected.id, topic: selected.topic_id, record: selected })}><Icon name="edit" />{selected.title || selected.body ? '포스트잇 수정' : '글 쓰기'}</button>
              </> : <p role="status">포스트잇을 찾을 수 없습니다.</p>}
            </section>
          )}
          {topic && state === 'stalled' && !searching && <div className={styles.stallNote} role="note">
            <p>{latestUpload ? `마지막 포스트잇은 ${agoLabel(latestUpload)}이에요.` : `포스트잇 없이 ${agoLabel(topic.reopened_at ?? topic.created_at).replace(' 전', '')}째예요.`}</p>
            <button onClick={() => setClosing(true)}>여기서 닫기</button>
          </div>}
          {topic && finished ? <FinishedBoard topic={topic} notes={notes} arriving={arriving} selected={noteId} onOpen={openNote} />
            : empty && searching ? <div className={styles.feedback}>
            <p role="status">일치하는 검색 결과가 없습니다.</p>
            <button onClick={() => updateParam('q', '', true)}>검색어 지우기</button>
          </div> : topic ? (
            <div className={shell.cork}>
              {empty ? <p className={shell.emptyNote} role="status"><span className={shell.pin} aria-hidden="true" />{emptyMessage}</p>
                : <ul className={styles.board} aria-label="포스트잇 보드">
                  {visibleNotes.map(note => <li key={note.id}>
                    <button
                      className={styles.note}
                      data-tone={paperTones[Number.parseInt(note.id.slice(-1), 16) % paperTones.length]}
                      aria-label={note.title ? undefined : noteHeading(note)}
                      aria-current={noteId === note.id ? 'true' : undefined}
                      aria-controls={noteId === note.id ? 'learning-note-detail' : undefined}
                      onClick={event => openNote(note.id, event.currentTarget)}
                    >
                      <span className={shell.pin} aria-hidden="true" />
                      {note.registration_number && <span className={`${shell.noteNumber} ${shell.noteCorner}`}>#{note.registration_number}</span>}
                      {note.photos.length > 0 && <span className={styles.notePhoto}><img src={note.photos[0].url} loading="lazy" alt="" /><PhotoCount count={note.photos.length} /></span>}
                      {note.title && <strong>{note.title}</strong>}
                      {!note.photos.length && note.body && <span className={styles.noteExcerpt} aria-hidden="true">{note.body}</span>}
                      <span className={styles.meta}>{dateFormat.format(new Date(note.created_at))}{note.tag && ` · #${note.tag}`}</span>
                    </button>
                  </li>)}
                </ul>}
            </div>
          ) : empty ? (
            <section className={shell.cork} aria-labelledby="learning-topic-list">
              <p className={shell.emptyNote} role="status"><span className={shell.pin} aria-hidden="true" />{emptyMessage}</p>
            </section>
          ) : (
            <div className={styles.shelves}>
              {shelves.map(shelf => {
                const items = visibleTopics
                  .map(item => ({ item, state: topicState(item, item.latestUpload) }))
                  .filter(entry => shelf.states.includes(entry.state))
                  .sort((a, b) => shelf.key === 'finished'
                    ? Date.parse(b.item.closed_at ?? '') - Date.parse(a.item.closed_at ?? '')
                    : Number(a.state === 'stalled') - Number(b.state === 'stalled'))
                const stalled = items.filter(entry => entry.state === 'stalled').length
                if (!items.length) return null
                return <section key={shelf.key} className={styles.shelf} data-shelf={shelf.key} aria-labelledby={`shelf-${shelf.key}`}>
                  <h3 id={`shelf-${shelf.key}`}>{shelf.title} <span>{items.length}{stalled > 0 && ` · 멈춤 ${stalled}`}</span></h3>
                  <ul className={`${styles.grid} ${shelf.key === 'finished' ? styles.wall : shell.cork}`}>
                    {items.map(({ item, state: itemState }) => <li key={item.id}>
                      <TopicCard
                        to={`${root}/topics/${item.id}`}
                        cover={item.thumbnail_jpeg ? thumbnailUrl(item.thumbnail_jpeg) : item.cover ?? defaultCover}
                        name={item.name}
                        noteCount={item.noteCount}
                        state={itemState}
                        lastNote={item.lastNote}
                        closedAt={item.closed_at}
                        createdAt={item.created_at}
                      />
                    </li>)}
                  </ul>
                </section>
              })}
            </div>
          )}
        </>}
    {closing && topic && <ClosingDialog records={records} topic={topic} noteCount={notes.length} cancel={() => setClosing(false)} done={() => {
      setClosing(false)
      updateParam('note', '', true)
      setArriving(true)
      refresh()
    }} />}
    {draft && <RecordEditor key={draft.id} draft={draft} pastedImages={pasted?.draft === draft.id ? pasted.files : undefined} records={records} cancel={() => setDraft(null)} done={finish} />}
  </div>
}
