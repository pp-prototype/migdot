import { useEffect, useState, type ReactNode } from 'react'
import { corrected, segments, writingInput, type Correction, type Friend, type HelpLine, type Mail, type Penpal, type Postcard, type Segment, type Writing } from '../../../supabase/functions/_shared/penpal.ts'
import { randomId } from '../../shared/lib/uuid'
import { useAsking } from './asking'
import Picture from './Picture'
import type { Ask, Commit, Take } from './StillaPage'
import { dayLabel, langOf, sourceLabel, wordKey, type Workspace } from './workspace'
import styles from './stilla.module.css'

type Shared = { workspace: Workspace; penpal: Penpal; friend: Friend; today: string; busy: boolean; commit: Commit; ask: Ask }

/** The first screen. An unread postcard waits alone; once it is read, the box holds today's. */
export default function Post({ take, reading, read, ...shared }: Shared & { take: Take; reading: string; read: (id: string) => void }) {
  const { workspace, penpal, friend, today, commit, ask } = shared
  const { writing, error, run } = useAsking()
  const [justTaken, setJustTaken] = useState('')
  const last = penpal.mail.at(-1)
  const waiting = last && (!last.readAt || last.day >= today) ? last : undefined
  const mail = penpal.mail.find(item => item.id === reading) ?? waiting

  async function takeOut() {
    const id = randomId()
    // Before the save: the card appears with it, and must already know that it is new.
    setJustTaken(id)
    const done = await run(async () => await take(today) as Postcard | null ?? await ask<Postcard>('stilla-postcard', writingInput(workspace, Date.now())), card => commit(current => {
      const box = current.penpal!
      return box.mail.some(item => item.day === today) ? current : { ...current, penpal: { ...box, mail: [...box.mail, { ...card, id, day: today }] } }
    }))
    if (done) read(id)
  }

  if (mail) return <Card key={mail.id} {...shared} mail={mail} fresh={mail.id === justTaken} next={waiting ? mail === waiting ? undefined : () => read(waiting.id) : () => read('')} />
  return <section className={styles.box} aria-busy={writing}>
    <h2 className={styles.say}>{writing ? `${friend.nameKo}의 엽서를 받아 오는 중이에요.` : penpal.mail.length ? `${friend.placeKo}의 ${friend.nameKo}에게서 엽서가 왔습니다.` : `${friend.nameKo}의 첫 엽서가 왔습니다.`}</h2>
    <button type="button" className={styles.postbox} disabled={writing} onClick={() => void takeOut()}>
      <span className={styles.slot} aria-hidden="true"><i /></span>
      <span>{writing ? '1분까지 걸릴 수 있어요' : '오늘의 엽서 꺼내기'}</span>
    </button>
    {error && <p className={styles.alert} role="alert">{error}</p>}
  </section>
}

function Card({ mail, fresh, next, ...shared }: Shared & { mail: Mail; fresh: boolean; next?: () => void }) {
  const { workspace, penpal, friend, today, busy, commit, ask } = shared
  const [picture, setPicture] = useState(fresh)
  const [replying, setReplying] = useState(false)
  const [draft, setDraft] = useState('')
  const help = useAsking(), letter = useAsking(), teacher = useAsking()
  const lang = langOf(penpal.profile.language)

  // Handed over picture side up, then it turns.
  useEffect(() => {
    if (!fresh) return
    const timer = window.setTimeout(() => setPicture(false), 1100)
    return () => window.clearTimeout(timer)
  }, [fresh])

  const change = (make: (mail: Mail) => Mail) => commit(current => ({ ...current, penpal: { ...current.penpal!, mail: current.penpal!.mail.map(item => item.id === mail.id ? make(item) : item) } }))
  const stuck = () => help.run(() => ask<HelpLine[]>('stilla-help', { language: penpal.profile.language, text: mail.text.join('\n') }), lines => change(item => ({ ...item, help: lines })))

  /** The letter and the correction are two people at two desks: one may fail while the other arrives. */
  function answer(text: string, reply: Mail['reply']) {
    const input = writingInput(workspace, Date.now())
    if (!reply?.letter) void letter.run(() => ask<Writing>('stilla-letter', { ...input, recent: [mail.text.join('\n')], reply: text }), written => change(item => ({ ...item, reply: { ...item.reply!, letter: written } })))
    if (!reply?.correction) void teacher.run(() => ask<Correction>('stilla-correct', { language: penpal.profile.language, level: penpal.profile.level, postcard: mail.text.join('\n'), reply: text }), correction => change(item => ({ ...item, reply: { ...item.reply!, correction } })))
  }
  async function send() {
    const text = draft.trim()
    // The reply is kept before anyone is asked, so a failed answer never loses it.
    if (!text || !await change(item => ({ ...item, readAt: item.readAt ?? Date.now(), reply: { text, at: Date.now() } }))) return
    setReplying(false)
    answer(text, undefined)
  }

  const { reply } = mail
  const waiting = letter.writing || teacher.writing
  return <article className={styles.mail} aria-label={`${dayLabel(mail.day)} 엽서`}>
    <h2 className={styles.say}>{friend.placeKo}의 {friend.nameKo}, {dayLabel(mail.day)}</h2>
    <Reading {...shared} writing={mail} fresh={fresh && !picture} source={`${friend.nameKo}의 엽서`}>{body => <div className={styles.card} data-side={picture ? 'picture' : 'text'}>
      <div className={styles.turning}>
        <div className={styles.back} inert={picture}>
          <div className={styles.text} lang={lang}>{body}</div>
          <div className={styles.address}>
            <div className={styles.stamp}><Picture scene={mail.scene} /></div>
            <div className={styles.postmark} aria-hidden="true">{Number(mail.day.slice(5, 7))}.{Number(mail.day.slice(8))}</div>
            <p lang={lang}>{friend.name}</p><p lang={lang}>{friend.place}</p>
          </div>
        </div>
        <div className={styles.front} role="img" aria-label="엽서의 그림 면" aria-hidden={!picture}><Picture scene={mail.scene} /></div>
      </div>
    </div>}</Reading>

    <div className={styles.actions}>
      {!mail.readAt && <button type="button" className={styles.primary} disabled={busy} onClick={() => void change(item => ({ ...item, readAt: Date.now() }))}>다 읽었어요</button>}
      {mail.readAt && !reply && !replying && <button type="button" className={styles.primary} disabled={busy} onClick={() => setReplying(true)}>답장 쓰기</button>}
      {!mail.help && <button type="button" disabled={help.writing || busy} onClick={() => void stuck()}>{help.writing ? '선생님이 읽는 중…' : '막혔어요'}</button>}
      <button type="button" onClick={() => setPicture(!picture)}>{picture ? '글 보기' : '그림 보기'}</button>
      {next && mail.readAt && <button type="button" onClick={next}>오늘 엽서로 가기</button>}
    </div>
    {help.error && <p className={styles.alert} role="alert">{help.error}</p>}
    {mail.readAt && !reply && !replying && mail.day === today && <p>오늘은 여기까지면 충분해요. 답장을 보내면 {friend.nameKo}의 긴 편지가 와요.</p>}

    {mail.help && <section className={styles.panel} aria-label="선생님의 풀이">
      <h3>선생님의 풀이</h3>
      <ol className={styles.help}>{mail.help.map((line, index) => <li key={index}><p className={styles.hand} lang={lang}>{line.original}</p><p>{line.translation}</p>{line.note && <p className={styles.pen}>{line.note}</p>}</li>)}</ol>
    </section>}

    {replying && !reply && <form className={`${styles.panel} ${styles.reply}`} onSubmit={event => { event.preventDefault(); void send() }}>
      <label htmlFor={`reply-${mail.id}`}>{friend.nameKo}에게</label>
      <textarea id={`reply-${mail.id}`} autoFocus lang={lang} rows={6} maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} aria-describedby={`reply-note-${mail.id}`} />
      <p className={styles.quiet} id={`reply-note-${mail.id}`}>한 문장이어도 좋아요. 틀려도 {friend.nameKo}는 알아듣고, 고칠 곳은 선생님이 따로 짚어 줘요.</p>
      <div className={styles.actions}><button className={styles.primary} disabled={busy || !draft.trim()}>보내기</button><button type="button" onClick={() => setReplying(false)}>나중에 쓰기</button></div>
    </form>}

    {reply && <>
      <Corrected {...shared} text={reply.text} correction={reply.correction} lang={lang} />
      {waiting && <p role="status">{letter.writing && teacher.writing ? `${friend.nameKo}가 편지를 쓰고, 선생님이 답장을 읽고 있어요.` : letter.writing ? `${friend.nameKo}가 편지를 쓰고 있어요.` : '선생님이 답장을 읽고 있어요.'} 1분까지 걸릴 수 있어요.</p>}
      {!waiting && !(reply.letter && reply.correction) && <>
        <p className={styles.alert} role="alert">{letter.error || teacher.error || '아직 도착하지 않은 답이 있어요.'}</p>
        <div className={styles.actions}><button type="button" className={styles.primary} onClick={() => answer(reply.text, reply)}>답 다시 받기</button></div>
      </>}
      {reply.letter && <section aria-label={`${friend.nameKo}의 편지`}>
        <h3 className={styles.say}>{friend.nameKo}의 편지</h3>
        <Reading {...shared} writing={reply.letter} fresh={false} source={`${friend.nameKo}의 편지`}>{body => <div className={styles.letter} lang={lang}>{body}<p className={styles.sign}>{friend.name}</p></div>}</Reading>
      </section>}
    </>}
  </article>
}

/** Text whose words can be touched, and the slip of paper that answers. */
function Reading({ writing, fresh, source, workspace, penpal, busy, commit, today, children }: Shared & { writing: Writing; fresh: boolean; source: string; children: (body: ReactNode) => ReactNode }) {
  const [touched, setTouched] = useState('')
  const { language } = penpal.profile
  const parts = writing.text.map(paragraph => segments(paragraph, writing))
  const segment = parts.flat().find((item): item is Segment => item.text === touched && Boolean(item.mine || item.gloss))
  const find = (text: string) => workspace.words.find(word => wordKey(word.language, word.text) === wordKey(language, text))
  const gloss = segment?.gloss
  const word = segment && find(segment.mine?.word ?? gloss!.base)
  const mine = writing.mine.length

  const keep = () => commit(current => ({ ...current, words: [...current.words, {
    id: randomId(), language, text: gloss!.base, meaning: gloss!.meaning, pronunciation: gloss!.reading, notes: '', addedAt: today, source: { place: source },
  }] }))

  const body = parts.map((paragraph, index) => <p key={index}>{paragraph.map((item, at) => item.mine || item.gloss
    ? <button key={at} type="button" className={item.mine ? styles.mine : styles.gloss} data-fresh={fresh || undefined} aria-pressed={touched === item.text} onClick={() => setTouched(touched === item.text ? '' : item.text)}>{item.text}</button>
    : item.text)}</p>)

  return <>
    {children(body)}
    <div className={styles.slip} role="status" data-open={segment ? '' : undefined}>
      {!segment ? <p>{mine ? `내가 담은 말 ${new Set(writing.mine.map(item => item.word)).size}개가 이 글에 있어요. ` : ''}점선이 있는 말을 누르면 뜻이 나와요.</p>
        : segment.mine ? <p><b lang={langOf(language)}>{segment.mine.word}</b> {word ? word.meaning || '뜻을 아직 적지 않았어요' : '지금은 단어장에 없는 말이에요'}
          {word && (word.addedAt || word.source) && <span>{[word.addedAt && dayLabel(word.addedAt), sourceLabel(word.source)].filter(Boolean).join(', ')}{sourceLabel(word.source) ? '에서' : '에'} 담은 말</span>}</p>
          : <><p><b lang={langOf(language)}>{gloss!.base}</b> {gloss!.reading && gloss!.reading !== gloss!.base && <span lang={langOf(language)}>{gloss!.reading}</span>} {gloss!.meaning}</p>
            {word ? <span>담았어요</span> : <button type="button" disabled={busy} onClick={() => void keep()}>담기</button>}</>}
    </div>
  </>
}

/** My reply in my ink, with the teacher's pen over it. */
function Corrected({ text, correction, lang, workspace, penpal, busy, commit, today }: Shared & { text: string; correction?: Correction; lang?: string }) {
  const { language } = penpal.profile
  const has = (right: string) => workspace.words.some(word => wordKey(word.language, word.text) === wordKey(language, right))
  return <section className={styles.panel} aria-label="내 답장">
    <h3>내 답장</h3>
    <p className={styles.sent} lang={lang}>{corrected(text, correction?.fixes ?? []).map((part, index) => part.fix ? <span key={index}><del>{part.text}</del><ins>{part.fix.right}</ins></span> : part.text)}</p>
    {correction && <div className={styles.correction}>
      <p>{correction.comment}</p>
      {correction.fixes.length > 0 && <>
        <ul>{correction.fixes.map(fix => <li key={fix.wrong + fix.right}>
          <p><b lang={lang}>{fix.right}</b> {fix.meaning}</p><p>{fix.why}</p>
          {has(fix.right) ? <span>담았어요</span> : <button type="button" disabled={busy} aria-label={`${fix.right} 담기`} onClick={() => void commit(current => ({ ...current, words: [...current.words, {
            id: randomId(), language, text: fix.right, meaning: fix.meaning, notes: fix.why, addedAt: today, source: { place: '선생님의 첨삭' },
          }] }))}>담기</button>}
        </li>)}</ul>
        <p className={styles.quiet}>담아 두면 다음 엽서에서 다시 만날 수 있어요.</p>
      </>}
    </div>}
  </section>
}
