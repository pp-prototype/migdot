import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import { Icon } from '../../shared/Icon'
import { days, records, routines as examples, sampleDay, validDay } from '../execution-tracker/data'
import { effortLabels, FIRST_LEVEL_DAYS, routineProgress, type Routine, type RoutineCheck, type Workspace } from '../execution-tracker/workspace'
import { useWorkspace } from '../execution-tracker/useWorkspace'
import ReminderSettingsPage from '../execution-tracker/ReminderSettingsPage'
import Dialog from '../execution-tracker/WorkspaceDialog'
import base from '../execution-tracker/workspace.module.css'
import RoutinePanel, { RoutineCheckDetails } from './RoutinePanel'
import styles from './habit.module.css'

/** Drop a pixel sprite path here once the ninja art exists (see the executioner sprite pipeline). */
const NINJA_SPRITE: string | null = null

type Editor = { kind: 'routine'; routine?: Routine } | { kind: 'check'; routine: Routine; check?: RoutineCheck }
type Change = ReturnType<typeof useWorkspace>['change']

function createPreview(): Workspace {
  const routines = examples.map(example => ({
    id: example.id, title: example.title, minimum_action: example.detail, created_on: example.createdOn,
    archived: false, goal: '', expected_outcome: '', practice_cue: '', plan_since: example.createdOn, plan_revision: 0,
  }))
  return {
    today: sampleDay, revision: 0, active_id: null, tasks: [], events: [], days: [], routines,
    checks: routines.flatMap(routine => days.filter(day => records[`${routine.id}:${day}`]).map(day => ({
      routine_id: routine.id, day, practice_note: '', effort: null, plan_revision: 0,
    }))),
  }
}

function Preview({ editor, setEditor }: EditorProps) {
  const [workspace, setWorkspace] = useState(createPreview)
  const [notice, setNotice] = useState('')
  const change: Change = async (command, payload, message) => {
    const id = String(payload.id ?? crypto.randomUUID())
    const revision = workspace.revision + 1
    const plan = {
      title: String(payload.title ?? ''), minimum_action: String(payload.minimum_action ?? ''),
      goal: String(payload.goal ?? ''), expected_outcome: String(payload.expected_outcome ?? ''), practice_cue: String(payload.practice_cue ?? ''),
    }
    setWorkspace(current => {
      if (command === 'create_routine') return { ...current, revision, routines: [...current.routines, {
        ...plan, id, created_on: current.today, archived: false, plan_since: current.today, plan_revision: revision,
      }] }
      if (command === 'archive_routine') return { ...current, revision, routines: current.routines.map(r => r.id === id ? { ...r, archived: true } : r) }
      if (command === 'edit_routine') return { ...current, revision, routines: current.routines.map(r => r.id === id ? {
        ...r, ...plan, ...(r.minimum_action !== plan.minimum_action || r.practice_cue !== plan.practice_cue
          ? { plan_since: current.today, plan_revision: revision } : {}),
      } : r) }
      const existing = current.checks.find(c => c.routine_id === id && c.day === current.today)
      const checks = current.checks.filter(c => c !== existing)
      if (payload.checked) checks.push({
        routine_id: id, day: current.today, practice_note: String(payload.practice_note ?? existing?.practice_note ?? ''),
        effort: (payload.effort || null) as RoutineCheck['effort'],
        plan_revision: existing?.plan_revision ?? current.routines.find(r => r.id === id)!.plan_revision,
      })
      return { ...current, revision, checks }
    })
    setNotice(message)
    return true
  }
  return <><p className={styles.notice}><Icon name="documentations" />예시 데이터로 체험 중 · 체험 기록은 새로고침하면 초기화됩니다</p><Practice workspace={workspace} change={change} notice={notice} editor={editor} setEditor={setEditor} /></>
}

type EditorProps = { editor: Editor | null; setEditor: (editor: Editor | null) => void }

function CloudPractice(props: EditorProps) {
  const { workspace, busy, error, notice, reloadRequired, online, load, change } = useWorkspace(!!props.editor)
  const feedback = <>
    {!online && <p role="alert">오프라인입니다. 연결이 돌아오면 기록할 수 있어요.</p>}
    {error && <div role="alert"><p>{error}</p><button disabled={busy} onClick={() => void load()}>최신 기록 불러오기</button></div>}
  </>
  if (!workspace) return <>{feedback}{!error && <p role="status">실천 기록을 불러오는 중입니다…</p>}</>
  return <>{!props.editor && feedback}<Practice {...props} workspace={workspace} change={change} notice={notice} busy={busy}
    locked={busy || !online || reloadRequired} feedback={feedback} /></>
}

function Practice({ workspace, change, notice, editor, setEditor, busy = false, locked = false, feedback }: EditorProps & {
  workspace: Workspace; change: Change; notice: string; busy?: boolean; locked?: boolean; feedback?: ReactNode
}) {
  const { '*': subpath } = useParams()
  const [date, setDate] = useState('')
  const [run, setRun] = useState(0)
  const [landed, setLanded] = useState<string | null>(null)
  const { today } = workspace
  const selectedDay = validDay(date) && date <= today ? date : today
  const routines = routineProgress(workspace)
  const historicalChecks = workspace.checks.filter(check => check.day === selectedDay)
  const checked = routines.filter(entry => entry.checked).length

  const record: Change = async (command, payload, message) => {
    const newPractice = command === 'check_routine' && payload.checked && !workspace.checks.some(check =>
      check.routine_id === payload.id && check.day === payload.day)
    const routine = newPractice ? routines.find(entry => entry.routine.id === payload.id) : undefined
    const feedback = routine?.count === FIRST_LEVEL_DAYS - 1 ? `${routine.routine.title} · 레벨 2 달성 · 첫 7일을 채웠어요` : message
    const saved = await change(command, payload, feedback)
    if (saved && newPractice) { setRun(value => value + 1); setLanded(String(payload.id)) }
    return saved
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || locked) return
    const data = new FormData(event.currentTarget)
    const fields = Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()]))
    const saved = editor.kind === 'routine'
      ? await record(editor.routine ? 'edit_routine' : 'create_routine', { ...fields, id: editor.routine?.id }, '루틴을 저장했어요')
      : await record('check_routine', { ...fields, id: editor.routine.id, day: today, checked: true }, '오늘의 실천을 기록했어요')
    if (saved) setEditor(null)
  }

  if (subpath === 'reminders') return <ReminderSettingsPage habit />
  if (subpath && subpath !== 'records') return <p className={styles.notice}>페이지를 찾을 수 없습니다 · <Link to="/habit-ninja">오늘로 이동</Link></p>
  return <>
    {subpath !== 'records' && <section className={styles.stage} data-dashes={run} aria-label="오늘 실천">
      <div className={styles.stageCopy}>
        <span><time dateTime={today}>{today}</time> · 오늘 실천</span>
        <strong>{checked}<small>/ {routines.length}</small></strong>
        <p className={styles.status} role="status">{busy ? '저장 중…' : notice || (routines.length ? (checked === routines.length ? '오늘의 루틴을 모두 실천했어요' : `남은 루틴 ${routines.length - checked}개`) : '작은 실천 하나로 출발해요')}</p>
      </div>
      {routines.length > 0 && <ul className={styles.marks} aria-hidden="true">{routines.map(({ routine, checked: lit }) => <li key={routine.id} data-lit={lit || undefined} data-new={(lit && landed === routine.id) || undefined}>
        <i key={lit && landed === routine.id ? run : 0} className={styles.star} />{routine.title}
      </li>)}</ul>}
      {NINJA_SPRITE && <img className={styles.sprite} src={NINJA_SPRITE} width={108} height={126} alt="" />}
    </section>}
    {subpath === 'records' ? <section className={styles.history} aria-labelledby="history-title">
      <div className={styles.historyHead}>
        <div><h2 id="history-title">실천 기록</h2><p>{selectedDay} · 실천 {historicalChecks.length}개</p></div>
        <label>조회 날짜<input type="date" value={selectedDay} max={today} onChange={event => setDate(event.target.value)} /></label>
      </div>
      {historicalChecks.length ? <ul>{historicalChecks.map(check => <li key={check.routine_id}>
          <i className={styles.star} />
          <strong>{workspace.routines.find(routine => routine.id === check.routine_id)?.title}</strong>
          <RoutineCheckDetails check={check} />
        </li>)}</ul> : <p className={styles.historyEmpty}>이 날짜에 남긴 실천 기록이 없어요</p>}
    </section> : <RoutinePanel routines={routines} readOnly={locked} today={today} change={record}
      edit={routine => setEditor({ kind: 'routine', routine })} editCheck={(routine, check) => setEditor({ kind: 'check', routine, check })} />}
    {editor && <Dialog title={editor.kind === 'check' ? '실천 기록' : editor.routine ? '루틴 수정' : '작은 루틴 등록'} busy={busy} close={() => setEditor(null)}>
      <form onSubmit={save}>
        <fieldset className={base.form} disabled={busy}>
          {editor.kind === 'routine' ? <>
            <label>루틴 이름<input required pattern=".*\S.*" name="title" maxLength={100} defaultValue={editor.routine?.title} placeholder="예: 점심 먹고 걷기" /></label>
            <label>가장 작은 실천<input name="minimum_action" maxLength={120} defaultValue={editor.routine?.minimum_action} placeholder="예: 운동화 신고 2분 걷기" /></label>
            <details><summary>목표와 시작 신호 · 선택</summary>
              <label>목표<input name="goal" maxLength={160} defaultValue={editor.routine?.goal} /></label>
              <label>기대 결과<input name="expected_outcome" maxLength={160} defaultValue={editor.routine?.expected_outcome} /></label>
              <label>시작 신호<input name="practice_cue" maxLength={120} defaultValue={editor.routine?.practice_cue} /></label>
            </details>
          </> : <>
            <p>{editor.routine.title} · {today}</p>
            <label>실천 내용 · 선택<textarea name="practice_note" maxLength={600} defaultValue={editor.check?.practice_note} /></label>
            <label>난이도 · 선택<select name="effort" defaultValue={editor.check?.effort ?? ''}><option value="">선택 안 함</option>{Object.entries(effortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          </>}
          {feedback}
          <button className={styles.save} disabled={locked}>저장</button>
        </fieldset>
      </form>
    </Dialog>}
  </>
}

export default function HabitNinjaPage() {
  const auth = useAuth()
  const { '*': subpath } = useParams()
  const [editor, setEditor] = useState<Editor | null>(null)
  return <section className={styles.page}>
    <header className={styles.header}><div><h1>Habit Ninja</h1><p>작은 실천이 쌓이면 습관이 돼요</p></div>
      <nav className={styles.tabs} aria-label="Habit Ninja 메뉴">
        <Link to="/habit-ninja" aria-current={!subpath ? 'page' : undefined}>오늘</Link>
        <Link to="/habit-ninja/records" aria-current={subpath === 'records' ? 'page' : undefined}>실천 기록</Link>
        <Link to="/habit-ninja/reminders" aria-current={subpath === 'reminders' ? 'page' : undefined}>알림 설정</Link>
      </nav>
    </header>
    {auth.status === 'preview' ? <Preview editor={editor} setEditor={setEditor} /> : <CloudPractice editor={editor} setEditor={setEditor} />}
  </section>
}
