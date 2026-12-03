import { useAuth } from '../../shared/auth/context'
import CloudLearner from './CloudLearner'
import TopicCard from './TopicCard'
import LearnerHeader from './LearnerHeader'
import LearnerTools from './LearnerTools'
import shell from './learner-shell.module.css'
import { cloudRecords, trialRecords } from './records'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { sampleWorkspace } from './sample-data'
import { boardPage, boardRows, notePosition } from './board-layout'
import { Icon } from '../../shared/Icon'
import { summarizeTopics } from './topic-summaries'
import type { Note } from './types'
import reactImage from './assets/react.svg'
import designImage from './assets/design.svg'
import englishImage from './assets/english.svg'
import styles from './learner.module.css'

const images: Record<string, string> = { react: reactImage, design: designImage, english: englishImage }
const root = '/post-it-learner'
const sampleTopics = summarizeTopics(sampleWorkspace.topics, sampleWorkspace.notes.map(note => ({
  topic_id: note.topic,
  created_at: note.date,
})))

function NoteDetail({ note, close }: { note: Note; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    dialog.current?.showModal()
    return () => { before?.focus() }
  }, [])
  return <dialog ref={dialog} className={styles.dialog} aria-label={note.title} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}><button className={styles.close} onClick={close} aria-label="닫기"><Icon name="close" /></button><img src={images[note.topic] ?? designImage} alt="학습 주제 예시 일러스트" /><p className={styles.date}><span className={shell.noteNumber}>#{note.registrationNumber}</span> · {note.date.slice(0, 10)}</p><h2>{note.title}</h2><p className={styles.body}>{note.body}</p><p className={styles.tag}>#{note.tag}</p></dialog>
}

export default function LearnerPage() {
  const { status, user } = useAuth()
  const owner = user?.id
  const records = useMemo(() => owner ? cloudRecords(owner) : null, [owner])
  return <div className={shell.app}><div className={shell.content}>
    {status === 'preview' ? <DevelopmentLearner /> : records && <CloudLearner key={owner} records={records} />}
  </div></div>
}

function DevelopmentLearner() {
  const { '*': path = '' } = useParams()
  const [records] = useState(trialRecords)
  return path === 'try' || path.startsWith('try/')
    ? <CloudLearner records={records} trial />
    : <PreviewLearner />
}

function PreviewLearner() {
  const { '*': subpath = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const topicId = subpath.startsWith('topics/') ? subpath.slice(7) : null
  const topic = sampleWorkspace.topics.find(item => item.id === topicId)
  const requestedPage = Number(params.get('page') ?? '0')
  const notes = sampleWorkspace.notes.filter(note => note.topic === topicId && `${note.title} ${note.body} ${note.tag}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const stack = boardPage(notes, Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 0)
  const selected = sampleWorkspace.notes.find(note => note.id === params.get('note') && note.topic === topicId)
  function updateQuery(value: string) { setParams(value ? { q: value } : {}, { replace: true }) }
  function closeDetail() { const next = new URLSearchParams(params); next.delete('note'); setParams(next, { replace: true }) }
  const invalid = subpath !== '' && !topic
  const topicMatches = sampleTopics.filter(item => `${item.name} ${item.description}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  function goToPage(page: number) { const next = new URLSearchParams(params); next.set('page', String(page)); setParams(next) }
  return <div className={styles.learner}>
    <LearnerHeader root={root} inTopic={Boolean(topic)} />
    <div className={shell.notice}>
      <p>예시 데이터로 둘러보는 중 · 개인 기록을 불러오거나 저장하지 않습니다</p>
      <Link className={shell.primaryLink} to={`${root}/try`}>기록 기능 체험하기</Link>
    </div>
    {invalid ? <div className={shell.cork}><section className={shell.emptyNote}><span className={shell.pin} aria-hidden="true" /><h2>학습 주제를 찾을 수 없습니다</h2><Link to={root}>학습 주제 목록으로</Link></section></div> : <>
      <div className={shell.sectionHead}>
        {topic
          ? <div><h2>{topic.name}</h2><p>{topic.description}</p></div>
          : <h2>학습 주제 <span>{sampleWorkspace.topics.length}개</span></h2>}
        <LearnerTools key={subpath} label={topic ? '포스트잇 검색' : '학습 주제 검색'} query={query} onSearch={updateQuery} />
      </div>
      {!topic ? <div className={`${shell.cork} ${styles.topics}`}>
        {topicMatches.map(item => <TopicCard key={item.id} to={`${root}/topics/${item.id}`} cover={images[item.id] ?? designImage} name={item.name} description={item.description} noteCount={item.noteCount} latestUpload={item.latestUpload} />)}
        {topicMatches.length === 0 && <p className={shell.emptyNote} role="status"><span className={shell.pin} aria-hidden="true" />일치하는 학습 주제가 없습니다</p>}
      </div> : <>
        <section className={`${shell.cork} ${styles.frame}`} aria-label={`${topic.name} 코르크 보드`}><div className={styles.board} style={boardRows(stack.notes.length)}>
          {stack.notes.map((note, index) => <button key={note.id} className={`${styles.note} ${styles[note.color]}`} style={notePosition(index, stack.notes.length)} onClick={() => { const next = new URLSearchParams(params); next.set('note', note.id); setParams(next) }}><span className={shell.pin} /><span className={`${shell.noteNumber} ${shell.noteCorner}`}>#{note.registrationNumber}</span><div className={styles.polaroid}><img src={images[note.topic] ?? designImage} alt="학습 주제 예시 일러스트" /><span>{note.date.slice(0, 10)}</span></div><h3>{note.title}</h3><p>#{note.tag}</p></button>)}
          {notes.length === 0 && <p className={shell.emptyNote} role="status"><span className={shell.pin} aria-hidden="true" />일치하는 기록이 없습니다</p>}
        </div></section>
        <div className={styles.pagination}>
          <p>예시 기록 {notes.length}장 · 보드 한 장에 최대 12장</p>
          {stack.pages > 1 && <div>
            <button disabled={stack.page === 0} onClick={() => goToPage(stack.page - 1)}><Icon name="chevronLeft" />최근</button>
            <span>{stack.page + 1} / {stack.pages}</span>
            <button disabled={stack.page === stack.pages - 1} onClick={() => goToPage(stack.page + 1)}>이전 기록<Icon name="chevronRight" /></button>
          </div>}
        </div>
        <p className={styles.caption}>포스트잇을 선택하면 크게 볼 수 있고, 겹친 포스트잇은 마우스를 올리면 앞으로 나옵니다</p>
      </>}
    </>}
    {selected && <NoteDetail key={selected.id} note={selected} close={closeDetail} />}
  </div>
}
