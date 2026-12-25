import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { monthPlan, type Plan, type Source } from '../../../supabase/functions/_shared/penpal.ts'
import { Icon } from '../../shared/Icon'
import { randomId } from '../../shared/lib/uuid'
import Flashcards from './Flashcards'
import type { Commit } from './StillaPage'
import { classifyWords, dayLabel, emptyWordCells, gapPositions, latestReviews, ratings, removeWord, sourceLabel, studyCards, wordColumns, wordKey, type Word, type WordCells, type Workspace } from './workspace'
import styles from './stilla.module.css'

export type Section = 'list' | 'capture' | 'review'
const sections: { id: Section; label: string }[] = [{ id: 'list', label: '단어' }, { id: 'capture', label: '단어 담기' }, { id: 'review', label: '복습' }]

export default function Words({ workspace, section, open, busy, commit, now, today }: {
  workspace: Workspace; section: Section; open: (section: Section) => void; busy: boolean; commit: Commit; now: number; today: string
}) {
  const [selected, setSelected] = useState('')
  const word = workspace.words.find(item => item.id === selected)
  const latest = latestReviews(workspace), cards = studyCards(workspace)
  const due = cards.filter(card => (latest.get(card.id)?.due ?? 0) <= now)
  return <>
    {workspace.penpal?.friend && <Teacher workspace={workspace} busy={busy} commit={commit} today={today} />}
    <div className={styles.sections} role="group" aria-label="단어장 메뉴">{sections.map(item => <button key={item.id} type="button" disabled={busy} aria-pressed={section === item.id} onClick={() => open(item.id)}>
      {item.label}{item.id === 'review' && due.length > 0 && ` ${due.length}`}</button>)}</div>
    {section === 'review' && <Flashcards workspace={workspace} cards={cards} due={due} busy={busy} commit={commit} onCapture={() => open(workspace.words.some(item => !item.meaning) ? 'list' : 'capture')} />}
    <div hidden={section !== 'capture'}><Capture workspace={workspace} busy={busy} commit={commit} today={today} onSaved={id => { setSelected(id); open('list') }} /></div>
    {section === 'list' && <div className={styles.library}>
      <WordList workspace={workspace} selected={selected} select={setSelected} busy={busy} onAdd={() => open('capture')} />
      {word && <WordDetail key={word.id} word={word} workspace={workspace} busy={busy} commit={commit} onDeleted={() => setSelected('')} />}
    </div>}
  </>
}

/** Once a month, how far to go. Arithmetic, not AI: what is left, shared over the months that are left. */
function Teacher({ workspace, busy, commit, today }: { workspace: Workspace; busy: boolean; commit: Commit; today: string }) {
  const penpal = workspace.penpal!
  const [draft, setDraft] = useState<{ exam: string; date: string; lessons: string } | null>(null)
  const month = monthPlan(workspace.words, penpal.plan, today)
  const lessons = Number(draft?.lessons)
  const valid = draft && draft.exam.trim() && draft.date > today && Number.isInteger(lessons) && lessons > 0 && lessons <= 300

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    const plan: Plan = { exam: draft.exam.trim(), date: draft.date, lessons }
    if (await commit(current => ({ ...current, penpal: { ...current.penpal!, plan } }))) setDraft(null)
  }

  if (draft) return <form className={`${styles.teacher} ${styles.form}`} onSubmit={save}>
    <h2>어떤 시험을 준비하나요?</h2>
    <div className={styles.fields}>
      <label>시험<input value={draft.exam} onChange={event => setDraft({ ...draft, exam: event.target.value })} placeholder="JLPT N2" maxLength={40} required disabled={busy} /></label>
      <label>시험 날짜<input type="date" min={today} value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} required disabled={busy} /></label>
      <label>자습서는 모두 몇 과인가요<input inputMode="numeric" value={draft.lessons} onChange={event => setDraft({ ...draft, lessons: event.target.value.replace(/\D/g, '') })} required disabled={busy} /></label>
    </div>
    <div className={styles.actions}><button className={styles.primary} disabled={busy || !valid}>한 달 범위 받기</button><button type="button" disabled={busy} onClick={() => setDraft(null)}>취소</button></div>
  </form>
  const edit = () => setDraft({ exam: penpal.plan?.exam ?? '', date: penpal.plan?.date ?? '', lessons: penpal.plan ? String(penpal.plan.lessons) : '' })
  return <section className={styles.teacher} aria-label="선생님의 한 달">
    {month ? <>
      <p>{month.from >= month.lessons ? `${month.exam}까지 ${month.monthsLeft}달. 책은 다 담았어요. 이제 엽서에서 자주 만나 봐요.`
        : month.reached >= month.upTo ? `이번 달에 담자고 한 ${month.upTo}과까지 왔어요. 더 담아도 되고, 쉬어도 돼요.`
          : `${month.exam}까지 ${month.monthsLeft}달 남았어요. 이번 달엔 ${month.upTo}과까지 담아 볼까요?`}</p>
      <p className={styles.quiet}>{month.reached ? `지금 ${month.reached}과까지 담았어요. 모두 ${month.lessons}과예요.` : '담을 때 과를 적으면 여기에 이어져요.'}</p>
    </> : <p>{penpal.plan ? '시험 날이 지났어요. 다음 시험을 정하면 한 달 범위를 다시 나눠 드릴게요.' : '시험 날과 책의 과 수를 알려 주면, 한 달에 어디까지 담을지 나눠 드릴게요.'}</p>}
    <button type="button" disabled={busy} onClick={edit}>{month ? '시험 바꾸기' : '시험 정하기'}</button>
  </section>
}

const positive = (value: string) => Number(value) || undefined

function Capture({ workspace, busy, commit, today, onSaved }: { workspace: Workspace; busy: boolean; commit: Commit; today: string; onSaved: (id: string) => void }) {
  const [cells, setCells] = useState<WordCells[]>(() => [emptyWordCells()])
  const [pasteError, setPasteError] = useState('')
  const [language, setLanguage] = useState(() => workspace.penpal?.profile.language ?? workspace.words.at(-1)?.language ?? '일본어')
  // One page of a textbook at a time: the source is written once for the whole table.
  const [source, setSource] = useState({ lesson: '', page: '', place: '' })
  const rows = classifyWords(cells, language, workspace.words)
  const fresh = rows.filter(row => row.state === 'new')
  const duplicates = rows.filter(row => row.state === 'duplicate').length
  const invalid = rows.some(row => row.state === 'invalid')

  function updateCells(rowIndex: number, column: number, values: string[][]) {
    setPasteError('')
    setCells(previous => {
      const next: WordCells[] = previous.slice()
      values.forEach((row, offset) => {
        const index = rowIndex + offset
        const entry: WordCells = next[index] ? [...next[index]] : emptyWordCells()
        for (const [cell, value] of row.entries()) entry[column + cell] = value
        next[index] = entry
      })
      if (next.at(-1)?.some(value => value.trim())) next.push(emptyWordCells())
      return next
    })
  }

  function paste(event: ClipboardEvent<HTMLInputElement>, row: number, column: number) {
    const text = event.clipboardData.getData('text/plain')
    if (!/[\t\r\n]/.test(text)) return
    event.preventDefault()
    const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n')
    const values = lines.map(line => line.split('\t'))
    if (values.some(value => value.length > wordColumns.length - column)) {
      setPasteError('붙여넣을 열이 표의 범위를 벗어나요. 시작 셀과 복사한 열 수를 확인해 주세요.')
      return
    }
    const wordAndMeaning = column === 0 && values.every(value => value.length <= 2)
    const pasted = wordAndMeaning ? values.map((value, offset) => value.length === 2
      ? [value[0], cells[row + offset]?.[1] ?? '', value[1]]
      : value) : values
    updateCells(row, column, pasted)
  }

  // Enter in a field never saves: in the table it moves down a row like a spreadsheet, and only the button saves.
  // While an IME is composing (Japanese, Korean), Enter belongs to the IME.
  function enter(event: KeyboardEvent<HTMLFormElement>) {
    const field = event.target
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !(field instanceof HTMLInputElement)) return
    event.preventDefault()
    const cell = field.closest('td')
    const below = cell?.parentElement?.nextElementSibling?.children[cell.cellIndex]?.querySelector('input')
    below?.focus()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!language.trim() || !fresh.length || invalid) return
    const from: Source = { lesson: positive(source.lesson), page: positive(source.page), place: source.place.trim() || undefined }
    const words: Word[] = fresh.map(({ text, pronunciation, meaning, notes }) => ({
      id: randomId(), language: language.trim(), text, pronunciation, meaning, notes, addedAt: today, ...sourceLabel(from) ? { source: from } : {},
    }))
    if (await commit({ ...workspace, words: [...workspace.words, ...words] })) {
      setCells([emptyWordCells()])
      setPasteError('')
      onSaved(words[0].id)
    }
  }

  return <section className={styles.panel}>
    <h2>단어 담기</h2>
    <form className={styles.form} onSubmit={save} onKeyDown={enter}>
      <div className={styles.fields}>
        <label>학습 언어<input value={language} onChange={event => setLanguage(event.target.value)} required maxLength={40} disabled={busy} /></label>
        <label>자습서 과<input inputMode="numeric" value={source.lesson} onChange={event => setSource({ ...source, lesson: event.target.value.replace(/\D/g, '').slice(0, 3) })} disabled={busy} /></label>
        <label>쪽<input inputMode="numeric" value={source.page} onChange={event => setSource({ ...source, page: event.target.value.replace(/\D/g, '').slice(0, 4) })} disabled={busy} /></label>
        <label>그 밖에 만난 곳<input value={source.place} onChange={event => setSource({ ...source, place: event.target.value })} maxLength={60} placeholder="애니메이션, 노래" disabled={busy} /></label>
      </div>
      <p className={styles.quiet} id="stilla-capture-help">원어만 입력해도 담을 수 있어요. Tab은 옆 칸, Enter는 아래 칸으로 이동해요. 저장은 아래 버튼으로만 돼요. 스프레드시트에서 복사한 행은 원어 칸에 붙여넣으세요.</p>
      <div className={styles.captureScroll}><table className={styles.captureTable} aria-label="담을 단어" aria-describedby="stilla-capture-help">
        <thead><tr><th scope="col"><span aria-label="행 번호">#</span></th>{wordColumns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{cells.map((row, index) => <tr key={index}>
          <th scope="row">{index + 1}</th>
          {wordColumns.map((label, column) => <td key={column}><input
            aria-label={`${index + 1}행 ${label}`}
            aria-invalid={column === 0 && rows[index].state === 'invalid' ? true : undefined}
            value={row[column]} disabled={busy}
            onChange={event => updateCells(index, column, [[event.target.value]])}
            onPaste={event => paste(event, index, column)}
          /></td>)}
        </tr>)}</tbody>
      </table></div>
      {pasteError && <p className={styles.error} role="alert">{pasteError}</p>}
      {invalid && <p className={styles.error}>발음, 뜻 또는 비고를 입력한 행에 원어를 적어 주세요.</p>}
      {rows.some(row => row.state !== 'empty') && <p className={styles.quiet} role="status">새 단어 {fresh.length}개 · 중복 {duplicates}개</p>}
      <button className={styles.primary} disabled={busy || !language.trim() || !fresh.length || invalid}>{fresh.length ? `${fresh.length}개 담기` : '저장하기'}</button>
    </form>
  </section>
}

function WordList({ workspace, selected, select, busy, onAdd }: { workspace: Workspace; selected: string; select: (id: string) => void; busy: boolean; onAdd: () => void }) {
  const [query, setQuery] = useState('')
  const found = workspace.words.filter(word => `${word.text} ${word.meaning} ${word.language} ${word.pronunciation ?? ''} ${word.notes ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())).reverse()
  return <section className={styles.panel} aria-label="단어 목록">
    <h2>담은 단어 {workspace.words.length}개</h2>
    {workspace.words.length ? <>
      <label className={styles.search}><Icon name="search" /><input type="search" aria-label="단어 검색" placeholder="원어, 발음, 뜻, 비고 검색" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {found.map(word => <button className={styles.wordRow} aria-pressed={word.id === selected} type="button" key={word.id} disabled={busy} onClick={() => select(word.id)}><strong>{word.text}</strong><span>{word.meaning || '뜻 미정리'}</span><Icon name="arrow" /></button>)}
      {!found.length && <p role="status">일치하는 단어가 없어요.</p>}
    </> : <><p>아직 담은 단어가 없어요.</p><button className={styles.primary} onClick={onAdd}>첫 단어 담기</button></>}
  </section>
}

function WordDetail({ word, workspace, busy, commit, onDeleted }: { word: Word; workspace: Workspace; busy: boolean; commit: Commit; onDeleted: () => void }) {
  const [draft, setDraft] = useState<Word | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [exampleId, setExampleId] = useState('')
  const [text, setText] = useState('')
  const [translation, setTranslation] = useState('')
  const [gap, setGap] = useState('')
  const [occurrence, setOccurrence] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const linked = workspace.connections.filter(item => item.wordId === word.id)
  const available = workspace.examples.filter(example => linked.every(item => item.exampleId !== example.id))
  const existing = available.find(example => example.id === exampleId)
  const sentence = existing?.text ?? text.trim()
  const positions = gapPositions(sentence, gap.trim())
  const gapStart = positions[occurrence] ?? positions[0] ?? -1
  const invalid = Boolean(gap.trim() && gapStart === -1)
  const last = latestReviews(workspace).get(word.id)
  const met = workspace.penpal?.mail.filter(mail => [...mail.mine, ...mail.reply?.letter?.mine ?? []].some(mine => mine.word === word.text)) ?? []

  const edited = draft && {
    ...draft, text: draft.text.trim(), language: draft.language.trim(), meaning: draft.meaning.trim(),
    pronunciation: draft.pronunciation?.trim(), notes: draft.notes?.trim(),
  }
  const duplicate = edited && workspace.words.some(other => other.id !== word.id
    && wordKey(other.language, other.text) === wordKey(edited.language, edited.text))

  async function saveWord(event: FormEvent) {
    event.preventDefault()
    if (!edited?.text || !edited.language || duplicate) return
    if (await commit({ ...workspace, words: workspace.words.map(item => item.id === word.id ? edited : item) })) {
      setDraft(null)
      heading.current?.focus()
    }
  }

  async function deleteWord() {
    if (await commit(removeWord(workspace, word.id))) onDeleted()
  }

  async function saveExample(event: FormEvent) {
    event.preventDefault()
    if (!sentence || invalid) return
    const example = existing ?? { id: randomId(), text: sentence, translation: translation.trim() }
    const connection = { id: randomId(), wordId: word.id, exampleId: example.id, gap: gap.trim(), gapStart }
    if (await commit({ ...workspace, examples: existing ? workspace.examples : [...workspace.examples, example], connections: [...workspace.connections, connection] })) {
      setText(''); setTranslation(''); setGap(''); setExampleId(''); setOccurrence(0)
    }
  }

  return <section className={styles.panel}>
    <h2 className={styles.expression} ref={heading} tabIndex={-1}>{word.text}</h2>
    <p className={styles.quiet}>예문 {linked.length}개{last && ` · 지난 뜻 복습: ${ratings[last.grade].label}`}</p>
    {!draft && <dl className={styles.wordFields}>
      {word.pronunciation && <><dt>발음</dt><dd>{word.pronunciation}</dd></>}
      <dt>뜻</dt><dd>{word.meaning || '뜻 미정리'}</dd>
      {word.notes && <><dt>비고</dt><dd>{word.notes}</dd></>}
      <dt>언어</dt><dd>{word.language}</dd>
      {(word.addedAt || word.source) && <><dt>담은 곳</dt><dd>{[word.addedAt && dayLabel(word.addedAt), sourceLabel(word.source)].filter(Boolean).join(', ')}</dd></>}
    </dl>}
    {met.length > 0 && <p>친구의 글에서 {met.length}번 만났어요. 마지막은 {dayLabel(met.at(-1)!.day)} 엽서예요.</p>}
    {draft ? <form className={styles.form} onSubmit={saveWord}>
      <label>원어<input autoFocus value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} required disabled={busy} /></label>
      <label>학습 언어<input value={draft.language} onChange={event => setDraft({ ...draft, language: event.target.value })} required maxLength={40} disabled={busy} /></label>
      <label>발음 (선택)<input value={draft.pronunciation ?? ''} onChange={event => setDraft({ ...draft, pronunciation: event.target.value })} disabled={busy} /></label>
      <label>뜻 (선택)<input value={draft.meaning} onChange={event => setDraft({ ...draft, meaning: event.target.value })} disabled={busy} /></label>
      <label>비고 (선택)<textarea rows={3} value={draft.notes ?? ''} onChange={event => setDraft({ ...draft, notes: event.target.value })} disabled={busy} /></label>
      {duplicate && <p className={styles.error} role="status">같은 언어에 이미 등록된 단어예요.</p>}
      <div className={styles.actions}>
        <button className={styles.primary} disabled={busy || !edited?.text || !edited.language || Boolean(duplicate)}>변경 저장</button>
        <button type="button" disabled={busy} onClick={() => { setDraft(null); heading.current?.focus() }}>취소</button>
      </div>
    </form> : confirmDelete ? <div className={styles.form}>
      <p role="status">‘{word.text}’의 예문 연결과 복습 기록도 삭제됩니다. 예문 원문은 다시 연결할 수 있어요.</p>
      <div className={styles.actions}>
        <button className={styles.danger} disabled={busy} onClick={() => void deleteWord()}>단어 삭제 확인</button>
        <button disabled={busy} onClick={() => { setConfirmDelete(false); heading.current?.focus() }}>취소</button>
      </div>
    </div> : <div className={styles.actions}>
      <button disabled={busy} onClick={() => setDraft(word)}><Icon name="edit" /> 단어 수정</button>
      <button className={styles.danger} disabled={busy} onClick={() => setConfirmDelete(true)}><Icon name="trash" /> 단어 삭제</button>
    </div>}
    <div className={styles.examples}>
      <h3>연결된 예문</h3>
      {linked.length === 0 && <p className={styles.quiet}>이 표현을 만난 문장을 담아보세요.</p>}
      {linked.map(link => {
        const example = workspace.examples.find(item => item.id === link.exampleId)
        return example && <blockquote key={link.id}><p>{example.text}</p>{example.translation && <p className={styles.quiet}>{example.translation}</p>}{link.gap && <small>복습에서 가릴 표현 · {link.gap}</small>}</blockquote>
      })}
      <details>
        <summary>예문 연결</summary>
        <form className={styles.form} onSubmit={saveExample}>
          {available.length > 0 && <label>예문 선택<select value={exampleId} onChange={event => { setExampleId(event.target.value); setGap(''); setOccurrence(0) }} disabled={busy}>
            <option value="">새 예문 쓰기</option>{available.map(example => <option key={example.id} value={example.id}>{example.text}</option>)}
          </select></label>}
          {!existing && <><label>문장<textarea rows={3} value={text} onChange={event => { setText(event.target.value); setOccurrence(0) }} required disabled={busy} /></label>
            <label>해석 (선택)<input value={translation} onChange={event => setTranslation(event.target.value)} disabled={busy} /></label></>}
          <label>복습에서 가릴 표현 (선택)<input value={gap} onChange={event => { setGap(event.target.value); setOccurrence(0) }} placeholder={word.text} disabled={busy} /></label>
          {positions.length > 1 && <label>가릴 위치<select value={occurrence} onChange={event => setOccurrence(Number(event.target.value))} disabled={busy}>
            {positions.map((position, index) => <option key={position} value={index}>{index + 1}번째 표현</option>)}
          </select></label>}
          {invalid && <p className={styles.error}>문장에 있는 그대로 입력해 주세요.</p>}
          <button className={styles.primary} disabled={busy || !sentence || invalid}>예문 연결하기</button>
        </form>
      </details>
    </div>
  </section>
}
