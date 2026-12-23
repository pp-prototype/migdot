import { Fragment, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { kindLabel, statusLabel } from './model'
import { paperOf, progressOf, removeTarget, type PaperChapter, type PaperItem } from './research'
import { screensOf, workProgressOf } from './works'
import { WorkFigure } from './WorkFigure'
import { useDiver } from './store'
import { MissingTarget, StatusMark, TargetHeader } from './parts'
import { base, frameNo, useTarget } from './paths'
import styles from './diver.module.css'

export default function PaperView() {
  const target = useTarget()
  const { ws, save, busy, photos } = useDiver()
  const navigate = useNavigate()
  const { hash } = useLocation()
  // Links from search and the question card land on one answer.
  useEffect(() => {
    if (!hash) return
    const id = decodeURIComponent(hash.slice(1))
    // One answer lands in the middle of the screen; a chapter from the contents starts at the top.
    document.getElementById(id)?.scrollIntoView({ block: id.startsWith('q-') ? 'center' : 'start' })
  }, [hash])
  if (!target) return <MissingTarget />

  const paper = paperOf(ws, target)
  const progress = progressOf(ws, target)
  const workProgress = workProgressOf(ws, target)
  const screens = screensOf(ws, target.id)
  const ask = (id: string) => `${base}/t/${target.id}?q=${encodeURIComponent(id)}`
  const doWork = (id: string) => `${base}/t/${target.id}?w=${encodeURIComponent(id)}`

  async function remove() {
    if (!window.confirm(`"${target!.name}" 탐사 대상과 답 ${progress.answered}개, 작업 ${workProgress.done}개, 모은 화면과 사진을 모두 지울까요? 되돌릴 수 없습니다.`)) return
    const result = removeTarget(ws, target!.id)
    if (!(await save(result.ws))) return
    photos.discard(result.orphaned)
    navigate(base)
  }

  const key = (item: PaperItem) => (item.kind === 'work' || item.kind === 'openWork' ? item.def.id : item.q.id)
  const conceptTags = (list: { id: string; name: string }[]) => list.map(c => <Link key={c.id} className={styles.conceptTag} to={`${base}/search?q=${encodeURIComponent(c.name)}`}>{c.name}</Link>)

  function itemOf(item: PaperItem) {
    switch (item.kind) {
      case 'open': return <p className={styles.openSlot}>
        <span><span className={styles.srOnly}>아직 묻지 않은 질문 · </span>{item.q.ask}</span>
        <Link to={ask(item.q.id)}>지금 답하기</Link>
      </p>
      case 'openWork': return <p className={`${styles.openSlot} ${styles.openWork}`}>
        <span><span className={styles.workTag}>작업</span> {item.def.title} · <span className={styles.muted}>{item.def.why}</span></span>
        <Link to={doWork(item.def.id)}>지금 하기</Link>
      </p>
      case 'work': return <figure id={`w-${item.def.id}`} className={styles.workFigure}>
        <WorkFigure kind={item.def.kind} screens={screens} urls={photos.urls} flow={item.work.flow} loop={item.work.loop} parts={item.work.parts} />
        <figcaption>그림 {item.figure}. {item.def.title}{item.work.flow?.task ? ` — ${item.work.flow.task}` : ''}</figcaption>
        {item.work.note && <p className={styles.claimNote}>메모 · {item.work.note}</p>}
        <p className={styles.claimFoot}>
          {conceptTags(item.concepts)}
          <span className={styles.muted}>작업 · {item.work.updatedAt}</span>
          <Link className={styles.quietLink} to={doWork(item.def.id)}>작업 고치기</Link>
        </p>
      </figure>
      case 'answer': return <div id={`q-${item.q.id}`} className={styles.claim} data-status={item.obs.status}>
        <p className={styles.sentence}>
          <StatusMark status={item.obs.status} /> {item.sentence}
          {item.figures.length > 0 && <span className={styles.figRef}> (그림 {item.figures.map(f => f.n).join(', ')})</span>}
        </p>
        {item.obs.note && <p className={styles.claimNote}>{item.obs.status === 'unknown' ? '미확인 사유' : '메모'} · {item.obs.note}</p>}
        {item.figures.length > 0 && <div className={styles.figures}>{item.figures.map(f => <figure key={f.photo.id}>
          <div className={styles.frame}>
            {photos.urls[f.photo.path] ? <img src={photos.urls[f.photo.path]} alt={f.photo.caption || item.q.section} loading="lazy" /> : <span className={styles.muted}>불러오는 중…</span>}
            <span className={styles.frameNo}>{frameNo(f.n)}</span>
          </div>
          <figcaption>그림 {f.n}. {f.photo.caption || item.q.section}</figcaption>
        </figure>)}</div>}
        <p className={styles.claimFoot}>
          {conceptTags(item.concepts)}
          <span className={styles.muted}>질문 · {item.q.ask} · {statusLabel[item.obs.status]} {item.obs.answeredAt}</span>
          <Link className={styles.quietLink} to={ask(item.q.id)}>답 고치기</Link>
        </p>
      </div>
    }
  }

  return <div className={styles.stack}>
    <TargetHeader target={target} />
    <div className={styles.reading}>
    <article className={styles.paper} aria-label={`${target.name} 연구서`}>
      <header className={styles.paperHead}>
        <p className={styles.paperKicker}>리버스 엔지니어링 연구서 · {kindLabel[target.kind]}{target.mine && ' · 내 제품'}</p>
        <h2>{target.name}</h2>
        <p className={styles.paperMeta}>{target.version || '버전 기록 없음'} · 탐사 시작 {target.createdAt}</p>
        <div className={styles.abstract}>
          <p><b>요약</b> 답 {progress.answered}개(확인 {progress.counts.confirmed} · 추론 {progress.counts.inferred} · 미확인 {progress.counts.unknown}), 작업 {workProgress.done}개, 그림 {paper.figures}개, 개념 {paper.index.length}개. 아직 묻지 않은 질문 {progress.waiting}개, 하지 않은 작업 {workProgress.waiting}개.</p>
          <p className={styles.legendLine}>표시 · <StatusMark status="confirmed" /> 직접 본 것 · <StatusMark status="inferred" /> 본 것에서 짐작한 것 · <StatusMark status="unknown" /> 아직 모르는 것</p>
        </div>
        <nav aria-label="목차" className={styles.toc}>
          <p className={styles.paperKicker}>목차</p>
          <ol>{paper.chapters.map(c => <li key={c.topic}><a href={`#ch-${c.topic}`}>{c.topic}장 {c.name}</a></li>)}</ol>
        </nav>
      </header>

      {paper.chapters.map(chapter => <section key={chapter.topic} id={`ch-${chapter.topic}`} className={styles.chapter} aria-labelledby={`ch-${chapter.topic}-title`}>
        <h3 id={`ch-${chapter.topic}-title`}>{chapter.topic}장 {chapter.name}</h3>
        <p className={styles.chapterAsk}>{chapter.ask}</p>
        {chapter.sections.map((section, si) => <section key={section.title} className={styles.section}>
          <h4>{chapter.topic}.{si + 1} {section.title}</h4>
          {section.items.map(item => <Fragment key={key(item)}>{itemOf(item)}</Fragment>)}
        </section>)}
        {chapter.locked > 0 && <p className={styles.locked}>앞선 답이나 모은 화면에 따라 열릴 질문·작업 {chapter.locked}개</p>}
      </section>)}

      <section className={styles.chapter} aria-labelledby="index-title">
        <h3 id="index-title">개념 색인</h3>
        {paper.index.length
          ? <dl className={styles.index}>{paper.index.map(({ concept, records }) => <div key={concept.id}>
            <dt><Link to={`${base}/search?q=${encodeURIComponent(concept.name)}`}>{concept.name}</Link> <span className={styles.aka}>{concept.aka}</span></dt>
            <dd>{concept.summary} <span className={styles.muted}>· 기록 {records.length}개에서</span></dd>
          </div>)}</dl>
          : <p className={styles.muted}>아직 붙은 개념이 없습니다. 질문에 답하거나 작업을 끝내면 가리키는 개념이 여기에 모입니다.</p>}
      </section>
    </article>
    <SideContents chapters={paper.chapters} />
    </div>
    <div className={styles.row}>
      <button type="button" className={styles.quiet} onClick={remove} disabled={busy}>이 탐사 대상 지우기</button>
    </div>
  </div>
}

const answeredIn = (chapter: PaperChapter) => chapter.sections.reduce((n, s) => n + s.items.filter(i => i.kind === 'answer' || i.kind === 'work').length, 0)
const openIn = (chapter: PaperChapter) => chapter.sections.reduce((n, s) => n + s.items.length, 0)

/**
 * The contents again, pinned beside the paper on wide screens (the copy inside the paper takes over on narrow
 * screens and in print). It marks the chapter being read and how many of its open questions have answers.
 */
function SideContents({ chapters }: { chapters: PaperChapter[] }) {
  const [current, setCurrent] = useState('')
  const watched = [...chapters.map(c => `ch-${c.topic}`), 'index-title'].join(' ')
  useEffect(() => {
    const ids = watched.split(' ')
    let frame = 0
    // The chapter being read is the last one whose heading has passed the upper 40% of the screen.
    const look = () => {
      frame = 0
      const line = window.innerHeight * 0.4
      let reading = ''
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= line) reading = id
      }
      setCurrent(reading)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(look) }
    look()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [watched])

  return <nav className={styles.sideToc} aria-label="연구서 목차">
    <p className={styles.paperKicker}>목차</p>
    <ol>{chapters.map(c => <li key={c.topic}>
      <a href={`#ch-${c.topic}`} aria-current={current === `ch-${c.topic}` ? 'location' : undefined}>
        <span>{c.topic}장 {c.name}</span>
        <span className={styles.tocCount}><span className={styles.srOnly}>끝낸 질문·작업 </span>{answeredIn(c)}/{openIn(c)}</span>
      </a>
    </li>)}
      <li><a href="#index-title" aria-current={current === 'index-title' ? 'location' : undefined}><span>개념 색인</span></a></li>
    </ol>
  </nav>
}
