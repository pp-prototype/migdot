import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { shiftDay, validDay } from './data'
import { dayRows, elapsedDays, seoulDay, type CloudTask } from './workspace'
import ExecutionStage from './ExecutionStage'
import TaskDraft from './TaskDraft'
import { TaskReview, TaskSessionDetails } from './TaskSessionDetails'
import { sessionAt, type ExecutionStep } from './taskSession'
import ActionButton from './ActionButton'
import { Icon } from '../../shared/Icon'
import TrackerHeader from './TrackerHeader'
import TrackerDisclosure from './TrackerDisclosure'
import Dialog from './WorkspaceDialog'
import { useWorkspace } from './useWorkspace'
import { useWatchWindow } from './useWatchWindow'
import { useWatchPresence } from './presence'
import PresenceNote from './PresenceNote'
import { WatchWindow } from './WatchWindow'
import AutoStopNotice from './AutoStopNotice'
import base from './tracker.module.css'
import scene from './experience.module.css'
import styles from './workspace.module.css'

type Editor = { kind: 'task'; task?: CloudTask } | { kind: 'schedule'; task: CloudTask } | { kind: 'journal'; day: string } | { kind: 'step'; task: CloudTask; step?: ExecutionStep } | { kind: 'review'; task: CloudTask }
export default function CloudTracker() {
  const [strike, setStrike] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const { '*': subpath = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { workspace, busy, error, notice, reloadRequired, online, load, change, presence } = useWorkspace(!!editor)
  /** Keeps the just-completed task in the watch window while its stamp plays. */
  const [sealing, setSealing] = useState<CloudTask | null>(null)
  const activeTask = workspace?.tasks.find(t => t.id === workspace.active_id && t.status === 'open' && t.scheduled_date <= workspace.today)
  const watched = activeTask ?? sealing
  const watch = useWatchWindow(!!watched, () => setSealing(null))
  const closeWatch = watch.close
  const present = useCallback((id: string) => presence(id, true), [presence])
  const hold = useCallback((id: string, at: number) => presence(id, false, at), [presence])
  const watchPresence = useWatchPresence({ task: activeTask ?? null, watched: !!watched, win: watch.win, supported: watch.supported, hold, resume: present, touch: present })
  const watchWin = watch.win ?? (watchPresence.inline ? window : null)
  const errorPanel = <div className={styles.feedback}>{!online && <p role="alert">오프라인입니다. 연결이 돌아온 후 저장할 수 있습니다.</p>}{error && <div role="alert"><p>{error}</p><p>연결·모듈 권한·Supabase 마이그레이션 적용 상태를 확인하세요.</p><ActionButton icon="refresh" label="최신 기록 불러오기" visibleLabel="최신 기록 불러오기" disabled={busy} onClick={() => void load()} /></div>}<p role="status">{notice}</p>{busy && <p role="status">서버에 저장하는 중입니다…</p>}</div>
  if (!workspace) return <section className={`${base.tracker} ${styles.workspace}`}><TrackerHeader />{errorPanel}{!error && <p role="status">나의 집행록을 불러오는 중입니다…</p>}</section>
  const w = workspace
  const today = w.today
  const isRecords = subpath === 'records'
  const rawDate = params.get('date') ?? today
  const date = validDay(rawDate) && rawDate <= today && rawDate >= '2000-01-01' ? rawDate : today
  const displayedDay = isRecords ? date : today
  const dayJournal = w.days.find(d => d.day === displayedDay)
  const closed = w.days.find(d => d.day === today)?.closed ?? false
  const saveLabel = busy ? '저장 중…' : editor?.kind === 'journal' ? '하루 마감 완료' : '저장'
  const locked = busy || !online || reloadRequired
  const readOnly = locked || closed
  const current = w.tasks.find(t => t.id === w.active_id && t.status === 'open' && t.scheduled_date <= today)
  const open = w.tasks.filter(t => t.status === 'open' && t.scheduled_date <= today)
  const carried = open.filter(t => t.scheduled_date < today)
  const fresh = open.filter(t => t.scheduled_date === today)
  const remainingFresh = fresh.filter(task => task.id !== current?.id)
  const remainingCarried = carried.filter(task => task.id !== current?.id)
  const completed = w.tasks.filter(t => t.status === 'completed' && t.completed_at && seoulDay(t.completed_at) === today)
  const future = w.tasks.filter(t => t.status === 'open' && t.scheduled_date > today)
  const paused = w.tasks.filter(t => t.status === 'paused')
  const rows = dayRows(w, displayedDay)
  async function finish(task: CloudTask) {
    const done = await change('complete_task', { id: task.id }, '집행 완료. 과업을 마쳤습니다.')
    if (done) setStrike(value => value + 1)
    return done
  }
  /** Opens the watch window inside the click (before any await), then saves; a failed save closes it again. */
  async function startWatched(command: string, payload: Record<string, unknown>, message: string) {
    setSealing(null)
    const opening = watch.supported && !watch.win ? watch.open() : null
    if (!await change(command, payload, message)) void opening?.then(opened => opened?.close())
  }

  function taskCard(task: CloudTask) {
    const changes = w.events.filter(e => e.task_id === task.id && e.action === 'schedule_task').length
    const active = task.id === current?.id
    const startLabel = active ? '잠시 멈추기' : '시작하기'
    const canPlan = task.status === 'open'
    const openToday = task.status === 'open' && task.scheduled_date <= today

    return <li key={task.id} className={styles.task} data-active={active || undefined}>
      <div>
        <span className={styles.tag}>{task.status === 'completed' ? '집행 완료' : active ? '지금 실행하는 일' : task.status === 'paused' ? '보류' : task.scheduled_date > today ? '예정' : task.scheduled_date < today ? '이어온 과업' : '오늘 계획'}</span>
        <h3>{task.title}</h3>
        {task.next_action && <p>첫 행동 · {task.next_action}</p>}
        <TaskSessionDetails task={task} readOnly={readOnly} available={openToday}
          confirmRunning={active ? () => void change('confirm_running', { id: task.id }, '계속 집행을 확인했습니다.') : undefined}
          editStep={canPlan ? step => setEditor({ kind: 'step', task, step }) : undefined}
          changeStep={canPlan ? (command, step) => void (command === 'start_step' ? startWatched : change)(command, { id: task.id, step_id: step.id },
            command === 'start_step' ? '실행 단위를 시작했습니다.' : '실행 단위를 마쳤습니다.') : undefined} />
        <TaskReview task={task} />
        {active && <PresenceNote className={styles.note} held={!task.running_since} away={watchPresence.away} supported={watch.supported}
          askable={watchPresence.idle.askable && watch.supported} ask={watchPresence.idle.request} />}
      </div>
      <div className={styles.actions}>
        {openToday && <>
          <ActionButton icon={active ? 'pause' : 'play'} label={startLabel} visibleLabel={startLabel} tone={active ? 'default' : 'primary'} disabled={readOnly} onClick={() => void (active ? change : startWatched)('start_task', { id: task.id }, active ? '집중 대상을 해제했습니다.' : '집중할 과업을 선택했습니다.')} />
          {active && watch.supported && !watch.win && !readOnly && <ActionButton icon="play" label="집행 창 열기" visibleLabel="집행 창 열기" onClick={() => void watch.open()} />}
          <ActionButton icon="check" label="과업 완료" visibleLabel="과업 완료" tone={active ? 'primary' : 'default'} disabled={readOnly} onClick={() => void finish(task)} />
        </>}
        {task.status === 'completed' && <ActionButton icon="edit" label="과업 회고" visibleLabel="과업 회고" disabled={locked} onClick={() => setEditor({ kind: 'review', task })} />}
        {task.status === 'completed' && <ActionButton icon="undo" label="완료 취소" visibleLabel="완료 취소" disabled={readOnly} onClick={() => void change('reopen_task', { id: task.id }, '완료를 취소했습니다. 변경 이력은 보존합니다.')} />}
        {task.status === 'paused' && <ActionButton icon="undo" label="오늘로 복귀" visibleLabel="오늘로 복귀" disabled={readOnly} onClick={() => void change('resume_task', { id: task.id }, '오늘 목록으로 복귀했습니다.')} />}
        {canPlan && <ActionButton icon="edit" label="계획 수정" visibleLabel="계획 수정" disabled={readOnly} onClick={() => setEditor({ kind: 'task', task })} />}
        <TrackerDisclosure label="과업 관리" compact>
          <p className={styles.meta}>최초 계획 {task.original_date} · 현재 일정 {task.scheduled_date}<br />최초 계획 후 {elapsedDays(task.original_date, today)}일 · 현재 일정 경과 {elapsedDays(task.scheduled_date, today)}일 · 직접 일정 변경 {changes}회</p>
          <div className={styles.actions}>
            {task.status !== 'completed' && <ActionButton icon="calendar" label="일정 조정" visibleLabel="일정 조정" disabled={readOnly} onClick={() => setEditor({ kind: 'schedule', task })} />}
            {!canPlan && <ActionButton icon="edit" label="수정" visibleLabel="수정" disabled={readOnly} onClick={() => setEditor({ kind: 'task', task })} />}
            {task.status === 'open' && <ActionButton icon="archive" label="보류" visibleLabel="보류" disabled={readOnly} onClick={() => void change('pause_task', { id: task.id }, '과업을 보류했습니다. 자동 이월 대상에서 제외합니다.')} />}
            <ActionButton icon="trash" label="과업 취소" visibleLabel="과업 취소" tone="danger" disabled={readOnly} onClick={() => {
              if (window.confirm('과업을 취소할까요? 완료로 계산하지 않으며 과거 계획과 변경 이력은 남습니다.')) void change('cancel_task', { id: task.id }, '과업을 취소했습니다. 과거 기록에는 취소로 남습니다.')
            }} />
          </div>
        </TrackerDisclosure>
      </div>
    </li>
  }

  function taskGroup(title: string, tasks: CloudTask[], empty: string, surface?: 'carry' | 'done') {
    return <section key={title} className={styles.panel} data-surface={surface}><div className={styles.panelHeading}><h2>{title} <span>{tasks.length}</span></h2></div>{tasks.length ? <ul className={styles.taskList}>{tasks.map(taskCard)}</ul> : <p className={styles.empty}>{empty}</p>}</section>
  }
  return <div className={`${base.tracker} ${styles.workspace}`}>
    <TrackerHeader day={today} />
    {errorPanel}
    {subpath !== '' && !isRecords ? <p className={styles.note}>페이지를 찾을 수 없습니다 · <Link to="/execution-tracker">오늘로 이동</Link></p> : <>
      {!isRecords ? <>
        <AutoStopNotice tasks={w.tasks} disabled={locked} dismiss={id => void change('dismiss_auto_stop', { id }, '안내를 닫았습니다.')} />
        <div className={styles.toolbar} role="group" aria-label="오늘의 작업">
          <ActionButton icon="plus" label="과업 등록" visibleLabel="과업 등록" tone="primary" disabled={readOnly} onClick={() => setEditor({ kind: 'task' })} />
          {closed
            ? <ActionButton icon="unlock" label="마감 다시 열기" visibleLabel="마감 다시 열기" disabled={locked} onClick={() => void change('reopen_day', { day: today }, '오늘의 마감을 다시 열었습니다.')} />
            : <ActionButton icon="moon" label="하루 마감하기" visibleLabel="하루 마감" disabled={locked} onClick={() => setEditor({ kind: 'journal', day: today })} />}
          <ActionButton icon="refresh" label="기록 새로고침" disabled={locked} onClick={() => void load()} />
        </div>
        <section className={`${scene.scene} ${styles.scene} ${styles.executionScene}`}>
          <div className={scene.sceneCopy}>
            <h2>{closed ? '오늘의 집행은 여기까지' : current ? '하나의 과업에 집중하자' : carried.length ? '이어온 일부터 하나씩' : '작은 과업 하나로 시작하자'}</h2>
            {current && <p>지금 집중 · {current.title}</p>}
            <ul className={styles.daySummary}>
              <li>오늘 과업 <strong>{open.length + completed.length}</strong></li>
              <li>남은 과업 <strong>{open.length}</strong></li>
              <li>오늘 완료 <strong>{completed.length}</strong></li>
            </ul>
          </div>
          <ExecutionStage run={strike} resting={closed} />
        </section>
        {!closed && <TaskDraft initialOpen={open.length + completed.length === 0} disabled={locked}
          save={titles => change('create_tasks', { titles }, `오늘 과업 ${titles.length}개를 추가했습니다.`)} />}
        {closed && <div className={styles.closed}><h2>오늘을 정리했습니다</h2><p>남은 일은 완료로 바뀌지 않습니다. 다음 날 자동으로 이어집니다.</p><p>오늘 알게 된 것 · {dayJournal?.reflection || '남긴 회고가 없습니다.'}</p><p>내일의 첫 행동 · {dayJournal?.tomorrow || '아직 정하지 않았습니다.'}</p></div>}
        <div className={styles.todayLayout}>
          <div>
            {current && taskGroup('집중 중인 과업', [current], '')}
            {remainingFresh.length > 0 && taskGroup('오늘 계획한 과업', remainingFresh, '')}
            {remainingCarried.length > 0 && <>
              {taskGroup('이전부터 이어온 과업', remainingCarried, '', 'carry')}
              <p className={styles.note}>경과 일수는 미완료 상태로 지난 기간입니다. 직접 미룬 횟수나 성향을 뜻하지 않습니다.</p>
            </>}
            {open.length === 0 && taskGroup('오늘 계획한 과업', [], '아직 오늘 계획한 과업이 없습니다. 작은 일 하나부터 등록하세요.')}
            {taskGroup('오늘 완료한 과업', completed, '오늘 완료한 과업이 아직 없습니다.', 'done')}
            {(future.length > 0 || paused.length > 0) && <div className={styles.panel} data-surface="carry">
              <TrackerDisclosure label={`예정·보류한 과업 ${future.length + paused.length}개`}>
                <ul className={styles.taskList}>{[...future, ...paused].map(taskCard)}</ul>
              </TrackerDisclosure>
            </div>}
          </div>
        </div>
      </> : <>
        <section className={styles.panel}><div className={base.dateBrowser}><button disabled={date <= '2000-01-01'} aria-label="이전 날짜" onClick={() => setParams({ date: shiftDay(date, -1) })}><Icon name="chevronLeft" /></button><label>조회 날짜<input type="date" min="2000-01-01" max={today} value={date} onChange={e => { if (validDay(e.target.value)) setParams({ date: e.target.value }) }} /></label><button disabled={date >= today} aria-label="다음 날짜" onClick={() => setParams({ date: shiftDay(date, 1) })}><Icon name="chevronRight" /></button><button onClick={() => setParams({ date: today })}>오늘</button></div><div className={styles.panelHeading}><div><h2>{date} 계획과 결과</h2><p>당일 완료 {rows.filter(r => r.completed).length} / 당시 대상 {rows.length} · 이어짐 {rows.filter(r => r.carried).length} · 일정 조정 {rows.filter(r => r.moved).length}</p><p className={styles.note}>과업 수는 작업량이 아닙니다. 이후 완료는 과거 당일 완료율을 바꾸지 않습니다.</p></div></div><ul className={styles.taskList}>{rows.map(row => <li key={row.task.id} className={styles.task}><div><h3>{row.task.title}</h3><p>{row.completed ? '당일 완료' : row.moved ? `일정 조정 → ${row.task.scheduled_date}` : row.task.status === 'paused' ? '보류' : row.task.status === 'cancelled' ? '취소' : '미완료 · 다음 날로 이어짐'}</p>{!row.completed && row.current.status === 'completed' && row.current.completed_at && seoulDay(row.current.completed_at) > date && <p>이후 {seoulDay(row.current.completed_at)} 완료</p>}<TaskSessionDetails task={sessionAt(row.task, date)} /><TaskReview task={row.completed && row.current.completed_at === row.task.completed_at ? row.current : row.task} />{row.completed && row.current.status === 'completed' && row.current.completed_at === row.task.completed_at && <ActionButton icon="edit" label="과업 회고" visibleLabel="과업 회고" disabled={locked} onClick={() => setEditor({ kind: 'review', task: row.current })} />}</div></li>)}</ul>{!rows.length && <p className={styles.empty}>이 날짜의 과업 기록이 없습니다.</p>}</section>
        <section className={styles.closed}><h2>하루의 회고 · {dayJournal?.closed ? '마감됨' : '열려 있음'}</h2><p>오늘 알게 된 것 · {dayJournal?.reflection || '남긴 회고가 없습니다.'}</p><p>내일의 첫 행동 · {dayJournal?.tomorrow || '남긴 내용이 없습니다.'}</p>{dayJournal?.closed ? <ActionButton icon="unlock" label="마감 다시 열기" visibleLabel="마감 다시 열기" disabled={locked} onClick={() => void change('reopen_day', { day: date }, '선택한 날짜의 마감을 다시 열었습니다.')} /> : <ActionButton icon="edit" label="회고 수정·마감" visibleLabel="회고 수정·마감" disabled={locked} onClick={() => setEditor({ kind: 'journal', day: date })} />}<p className={styles.note}>과거 회고를 수정해도 과업 완료 시각을 과거로 바꾸지 않습니다.</p></section>
      </>}
    </>}
    <div className={base.bottom}><Link to="/documentations?doc=%2Fdocs%2Fdocumentations%2Fexecution-tracker%2Foverview.md">사용 안내<Icon name="arrow" /></Link></div>
    {editor && <Dialog title={editor.kind === 'task' ? editor.task ? '과업 수정' : '과업 등록' : editor.kind === 'schedule' ? '일정 조정' : editor.kind === 'step' ? editor.step ? '실행 단위 수정' : '실행 단위 추가' : editor.kind === 'review' ? '과업 회고' : `${editor.day} 하루 마감`} busy={busy} close={() => setEditor(null)}>
      <form onSubmit={async e => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const text = (key: string) => String(form.get(key) ?? '').trim()
        let command: string; let payload: Record<string, unknown>
        if (editor.kind === 'task') { command = editor.task ? 'edit_task' : 'create_task'; payload = { id: editor.task?.id, title: text('title'), next_action: text('next_action'), completion_goal: text('completion_goal'), target_minutes: text('target_minutes') || null, day: text('day') || today } }
        else if (editor.kind === 'schedule') { command = 'schedule_task'; payload = { id: editor.task.id, day: text('day') } }
        else if (editor.kind === 'step') { command = editor.step ? 'edit_step' : 'add_step'; payload = { id: editor.task.id, step_id: editor.step?.id, title: text('title') } }
        else if (editor.kind === 'review') { command = 'reflect_task'; payload = { id: editor.task.id, result_note: text('result_note'), review_note: text('review_note') } }
        else { command = 'close_day'; payload = { day: editor.day, reflection: text('reflection'), tomorrow: text('tomorrow') } }
        if (await change(command, payload, editor.kind === 'journal' ? '하루의 회고를 저장했습니다.' : '기록을 저장했습니다.')) setEditor(null)
      }}><fieldset className={styles.form} disabled={busy}>
        {editor.kind === 'task' ? <><label>과업 이름<input required maxLength={100} name="title" pattern=".*\S.*" defaultValue={editor.task?.title} /></label><label>첫 행동 · 선택<input maxLength={160} name="next_action" defaultValue={editor.task?.next_action} placeholder="예: 문서를 열고 목차 세 가지 적기" /></label><label>완료 기준 · 선택<input name="completion_goal" maxLength={240} defaultValue={editor.task?.completion_goal} placeholder="예: 검토를 부탁할 수 있는 초안 한 장" /></label><label>목표 시간(분) · 선택<input name="target_minutes" type="number" min={1} max={1440} defaultValue={editor.task?.target_minutes ?? undefined} /></label>{!editor.task && <label>계획 날짜<input type="date" name="day" min={today} max={shiftDay(today, 3660)} defaultValue={today} required /></label>}</> : editor.kind === 'schedule' ? <><p>최초 계획일과 기존 이력은 유지합니다. 예정일까지 자동 이월하지 않습니다.</p><label>다시 실행할 날짜<input type="date" name="day" min={today} max={shiftDay(today, 3660)} defaultValue={shiftDay(today, 1)} required /></label></> : editor.kind === 'step' ? <>
          <label>실행 단위 이름<input name="title" required pattern=".*\S.*" maxLength={120} defaultValue={editor.step?.title} placeholder="예: 목차 세 줄 쓰기" /></label>
        </> : editor.kind === 'review' ? <>
          <p>{editor.task.title}</p>
          <label>무엇을 끝냈나요?<textarea name="result_note" rows={3} maxLength={600} defaultValue={editor.task.result_note} /></label>
          <label>다음에는 어떻게 할까요?<textarea name="review_note" rows={3} maxLength={600} defaultValue={editor.task.review_note} /></label>
        </> : <><p>미완료가 있어도 마감할 수 있습니다. 다음 날 이어지며 언제든 다시 열 수 있습니다.</p><label>오늘 알게 된 것 · 선택<textarea name="reflection" rows={4} maxLength={1000} defaultValue={w.days.find(d => d.day === editor.day)?.reflection} /></label><label>내일의 첫 행동 · 선택<input name="tomorrow" maxLength={160} defaultValue={w.days.find(d => d.day === editor.day)?.tomorrow} /></label><p className={styles.note}>회고의 첫 행동을 적어도 새 과업을 자동 생성하지 않습니다.</p></>}
        {error && <div role="alert"><p>{error}</p><ActionButton icon="refresh" label="최신 기록 불러오기" visibleLabel="최신 기록 불러오기" disabled={busy} onClick={() => void load()} /></div>}
        {!online && <p role="alert">오프라인입니다. 입력을 유지하고 있습니다. 연결이 돌아오면 저장하세요.</p>}
        <ActionButton icon="check" label={saveLabel} visibleLabel={saveLabel} tone="primary" type="submit" disabled={locked} />{busy && <p role="status">저장 중…</p>}<p className={styles.note}>서버 저장을 확인한 뒤 화면에 반영합니다.</p></fieldset>
      </form>
    </Dialog>}
    {watched && watchWin && <WatchWindow key={watched.id} win={watchWin} inline={!watch.win} away={watchPresence.away} title={watched.title} stepTitle={watched.steps?.find(step => step.id === watched.active_step_id)?.title} session={watched} busy={busy}
      onPause={() => change('start_task', { id: watched.id }, '집중 대상을 해제했습니다.')}
      onComplete={async () => { setSealing(watched); const done = await finish(watched); if (!done) setSealing(null); return done }}
      onDone={() => { setSealing(null); closeWatch() }}
      onContinue={() => change('confirm_running', { id: watched.id }, '계속 집행을 확인했습니다.')} />}
  </div>
}
