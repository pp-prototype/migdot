import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { sampleDay, shiftDay, taskProgress } from './data'
import type { Journal, Mission } from './model'
import ExecutionStage from './ExecutionStage'
import TaskDraft from './TaskDraft'
import { TaskReview, TaskSessionDetails } from './TaskSessionDetails'
import { stopSession, type ExecutionStep } from './taskSession'
import ActionButton from './ActionButton'
import { useWatchWindow } from './useWatchWindow'
import { useWatchPresence } from './presence'
import PresenceNote from './PresenceNote'
import { WatchWindow } from './WatchWindow'
import styles from './experience.module.css'

type Editor = { kind: 'task'; task?: Mission } | { kind: 'move'; task: Mission } | { kind: 'close' } | { kind: 'step'; task: Mission; step?: ExecutionStep } | { kind: 'review'; task: Mission }
function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const node = ref.current
    node?.showModal()
    ref.current?.querySelector<HTMLElement>('input, textarea, select')?.focus()
    return () => {
      node?.close()
      queueMicrotask(() => {
        if (before?.isConnected && !before.hasAttribute('disabled')) before.focus()
        else document.getElementById('day-end-title')?.focus()
      })
    }
  }, [])
  return <dialog className={styles.dialog} ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}><div className={styles.dialogHeading}><h2>{title}</h2><ActionButton icon="close" label="닫기" type="button" onClick={close} /></div>{children}</dialog>
}
export default function Experience({ journal, setJournal }: { journal: Journal; setJournal: (value: Journal) => void }) {
  const [strike, setStrike] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [undo, setUndo] = useState<{ previous: Journal; message: string } | null>(null)
  const todayTasks = journal.tasks.filter(task => task.date === sampleDay && !task.closedAs)
  const postponed = journal.tasks.filter(task => task.originalDate === sampleDay && task.date && task.date !== sampleDay && !task.closedAs)
  const progress = taskProgress(todayTasks)
  const current = todayTasks.find(task => task.id === journal.activeId && !task.done)
  /** Keeps the just-completed task in the watch window while its stamp plays. */
  const [sealing, setSealing] = useState<Mission | null>(null)
  const watched = current ?? sealing
  const watch = useWatchWindow(!!watched, () => setSealing(null))
  const closeWatch = watch.close
  /** Presence changes only the clock: no undo entry, no speech. */
  function clock(id: string, update: (task: Mission, now: number) => Mission) {
    // eslint-disable-next-line react-hooks/purity -- runs from the presence effect, not during render
    const now = Date.now()
    setJournal({ ...journal, tasks: journal.tasks.map(task => task.id === id ? update(task, now) : task) })
    return true
  }
  const watchPresence = useWatchPresence({
    task: current ?? null, watched: !!watched, win: watch.win, supported: watch.supported,
    hold: (id, at) => clock(id, (task, now) => task.running_since
      ? { ...stopSession(task, Math.min(now, Math.max(Date.parse(task.running_since), at))), held_step_id: task.active_step_id ?? null } : task),
    resume: id => clock(id, (task, now) => {
      if (task.running_since) return { ...task, last_seen_at: new Date(now).toISOString() }
      const time = new Date(now).toISOString()
      const held = task.steps?.some(step => step.id === task.held_step_id && !step.completed) ? task.held_step_id! : null
      return { ...task, running_since: time, last_seen_at: time, checked_at: null, active_step_id: held, step_started_at: held ? time : null, held_step_id: null }
    }),
    touch: id => clock(id, (task, now) => task.running_since ? { ...task, last_seen_at: new Date(now).toISOString() } : task),
  })
  const watchWin = watch.win ?? (watchPresence.inline ? window : null)
  const [line, setLine] = useState(current ? `다시 돌아왔군. ‘${current.title}’부터 이어가자.` : '오늘의 집행 목록을 확인하겠다. 첫 과업부터 시작하지.')
  function change(next: Journal, message: string, speech: string) {
    const active = next.activeId
    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    const now = Date.now()
    const tasks = next.tasks.map(task => {
      // Only a newly chosen task starts its clock: the active task may be held on purpose (watch closed, user away).
      if (task.id === active && active !== journal.activeId && !task.running_since) {
        const started = new Date(now).toISOString()
        return { ...task, first_started_at: task.first_started_at ?? started, running_since: started, checked_at: null }
      }
      return task.running_since && task.id !== active ? stopSession(task, now) : task
    })
    setUndo({ previous: journal, message }); setJournal({ ...next, tasks }); setLine(speech)
  }
  function complete(task: Mission) {
    if (!task.done) setStrike(value => value + 1)
    change({ ...journal, activeId: journal.activeId === task.id ? null : journal.activeId, tasks: journal.tasks.map(item => item.id === task.id ? { ...item, done: !task.done } : item) }, task.done ? '완료를 취소했습니다.' : '과업을 완료했습니다.', task.done ? '다시 목록에 올렸다. 첫 행동부터 확인하자.' : '집행 완료. 작은 일도 중요한 임무였다.')
  }
  function confirmRunning(task: Mission) {
    const checked = new Date().toISOString()
    change({ ...journal, tasks: journal.tasks.map(item => item.id === task.id ? { ...item, checked_at: checked } : item) }, '계속 집행을 확인했습니다.', '좋다. 계속 집행하자.')
  }
  function changeStep(command: 'start_step' | 'complete_step', task: Mission, step: ExecutionStep) {
    if (command === 'start_step') { setSealing(null); if (watch.supported && !watch.win) void watch.open() }
    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    const now = Date.now()
    const time = new Date(now).toISOString()
    const base = task.active_step_id === step.id || command === 'start_step' ? stopSession(task, now) : task
    const next = command === 'start_step'
      ? { ...base, active_step_id: step.id, step_started_at: time, running_since: time, first_started_at: task.first_started_at ?? time, checked_at: time }
      : { ...base, running_since: task.running_since && base !== task ? time : task.running_since,
          steps: base.steps?.map(item => item.id === step.id ? { ...item, completed: true } : item) }
    change({ ...journal, activeId: command === 'start_step' ? task.id : journal.activeId,
      tasks: journal.tasks.map(item => item.id === task.id ? next : item) }, '실행 단위를 기록했습니다.', '지금 할 일에 집중하자.')
  }
  return <div className={styles.experience}>
    <section className={styles.scene} aria-label="집행관과 오늘의 계획"><div className={styles.sceneCopy}><span className={styles.chapter}><i />작은 실행의 집행록</span><h2>{journal.closed ? <>오늘의 집행은 여기까지<br /><em>잘 쉬는 것도 임무다</em></> : current ? <>하나의 과업에<br /><em>지금의 나를 모으자</em></> : <>거창하지 않아도 좋다<br /><em>오늘의 한 가지를 끝내자</em></>}</h2><p>완벽한 하루보다 내가 고른 일을 실행하는 하루</p><div className={styles.sceneMeta}><span><time dateTime={sampleDay}>{sampleDay}</time> · 예시 하루</span><span>{journal.closed ? '하루 마감' : current ? '실행 중' : '임무 대기'}</span></div></div><div className={styles.characterArea} role="img" aria-label={journal.closed ? '쉬는 중인 익스큐셔너' : current ? '함께 실행 중인 익스큐셔너' : '픽셀 익스큐셔너'}><ExecutionStage run={strike} resting={journal.closed} /></div></section>
    <div className={styles.speech}><p aria-live="polite">{journal.closed ? '수고했다. 남은 일은 없어지지 않는다. 내일의 나에게 잘 넘기자.' : line}</p><span className={styles.speechFrom}>집행관의 한마디</span></div>
    {!journal.closed && <TaskDraft initialOpen={!todayTasks.length} disabled={false} save={async titles => {
      change({ ...journal, tasks: [...journal.tasks, ...titles.map(title => ({
        id: crypto.randomUUID(), title, nextAction: '', date: sampleDay, originalDate: sampleDay, done: false,
      }))] }, `오늘 과업 ${titles.length}개를 추가했습니다.`, '오늘 목록에 추가했다.')
      return true
    }} />}
    <div className={styles.layout}><div className={styles.primaryColumn}>
      {journal.closed ? <section className={styles.dayEnd}><span className={styles.overline}>하루 마감</span><h2 id="day-end-title" tabIndex={-1}>오늘을 정리했습니다</h2><p>완료 {progress.done}개 · 남은 과업 {progress.remaining}개 · 일정 조정 {postponed.length}개</p><dl><dt>오늘 알게 된 것</dt><dd>{journal.reflection || '회고를 남기지 않았습니다.'}</dd><dt>내일의 첫 행동</dt><dd>{journal.tomorrow || '쉬고 나서 정해도 괜찮습니다.'}</dd></dl><p className={styles.small}>체험 중인 내용입니다. 서버에 저장되지 않습니다.</p><ActionButton icon="unlock" label="마감 다시 열기" onClick={() => change({ ...journal, closed: false }, '하루 마감을 다시 열었습니다.', '계획을 다시 살펴보자. 필요한 만큼 조정하면 된다.')} /></section> : <>
      <section className={styles.missionPanel} aria-labelledby="task-title"><div className={styles.panelHeading}><div><h2 id="task-title">오늘의 과업</h2><p>끝낼 수 있는 크기로, 한 번에 하나씩</p></div><ActionButton icon="plus" label="과업 등록" visibleLabel="과업 등록" tone="primary" onClick={() => setEditor({ kind: 'task' })} /></div><div className={styles.progressRow}><span>필수 과업 완료 <b>{progress.done} / {progress.total}</b></span><div className={styles.progress} role="progressbar" aria-label="필수 과업 완료" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total || 1}><span style={{ transform: `scaleX(${progress.percent / 100})` }} /></div></div>
      <ul className={styles.missions}>{todayTasks.map(task => <li key={task.id} className={`${task.done ? styles.done : ''} ${current?.id === task.id ? styles.activeMission : ''}`}><ActionButton icon={task.done ? 'undo' : 'check'} label={`${task.title} ${task.done ? '완료 취소' : '완료'}`} aria-pressed={task.done} onClick={() => complete(task)} /><div className={styles.missionCopy}><span className={styles.missionLabel}>{task.done ? '집행 완료' : current?.id === task.id ? '지금 실행하는 일' : '필수 과업'}</span><h3>{task.title}</h3>{!task.done && task.nextAction && <p><span>첫 행동</span> {task.nextAction}</p>}<TaskSessionDetails task={task} available confirmRunning={current?.id === task.id ? () => confirmRunning(task) : undefined} editStep={!task.done ? step => setEditor({ kind: 'step', task, step }) : undefined}
        changeStep={!task.done ? (command, step) => changeStep(command, task, step) : undefined} />{current?.id === task.id && <PresenceNote className={styles.small} held={!task.running_since} away={watchPresence.away} supported={watch.supported} askable={watchPresence.idle.askable && watch.supported} ask={watchPresence.idle.request} />}<TaskReview task={task} />
        <div className={styles.missionActions}>{task.done && <ActionButton icon="edit" label="과업 회고" visibleLabel="과업 회고" onClick={() => setEditor({ kind: 'review', task })} />}{!task.done && <><ActionButton icon={current?.id === task.id ? 'pause' : 'play'} label={current?.id === task.id ? '잠시 멈추기' : '시작하기'} onClick={() => { if (current?.id !== task.id) { setSealing(null); if (watch.supported && !watch.win) void watch.open() } change({ ...journal, activeId: current?.id === task.id ? null : task.id }, current?.id === task.id ? '실행을 잠시 멈췄습니다.' : '실행할 과업을 선택했습니다.', current?.id === task.id ? '잠깐의 쉼도 계획이다.' : `좋다. ${task.nextAction || '첫 행동 하나에만 집중하자.'}`) }} />{current?.id === task.id && watch.supported && !watch.win && <ActionButton icon="play" label="집행 창 열기" visibleLabel="집행 창 열기" onClick={() => void watch.open()} />}<ActionButton icon="calendar" label="일정 조정" onClick={() => setEditor({ kind: 'move', task })} /></>}<ActionButton icon="edit" label="수정" onClick={() => setEditor({ kind: 'task', task })} /></div></div>{task.done && <span className={styles.stamp}>집행 완료</span>}</li>)}</ul>{todayTasks.length === 0 && <p className={styles.empty}>아직 등록한 과업이 없습니다. 작은 일 하나부터 골라보세요.</p>}
      {postponed.length > 0 && <div className={styles.postponed}><h3>다시 배치한 과업 <span>{postponed.length}</span></h3>{postponed.map(task => <p key={task.id}><span>{task.title}<small>{task.date} · {task.reason}</small></span><ActionButton icon="undo" label="오늘로" onClick={() => change({ ...journal, tasks: journal.tasks.map(item => item.id === task.id ? { ...item, date: sampleDay, reason: undefined } : item) }, '과업을 오늘로 되돌렸습니다.', '오늘 목록에 다시 올렸다.')} /></p>)}</div>}
      <div className={styles.panelFoot}>진행률에는 필수 과업만 포함됩니다. 일정 변경은 완료로 계산하지 않습니다.</div></section>
      </>}
    </div><aside className={styles.sideColumn}>
      <section className={styles.observation}><span className={styles.overline}>오늘의 관찰</span><h2>오늘의 나를 읽는 법</h2><div className={styles.metrics}><div><strong>{progress.done}</strong><span>끝낸 과업</span></div><div><strong>{progress.remaining}</strong><span>남은 과업</span></div><div><strong>{postponed.length}</strong><span>일정 조정</span></div></div><p>{current ? `지금은 ‘${current.title}’에 집중하고 있습니다.` : progress.remaining ? '남은 과업이 크다면, 완료 기준보다 첫 행동을 작게 적어보세요.' : '남은 과업이 없습니다. 오늘 무엇이 도움이 됐는지 돌아보세요.'}</p><span className={styles.observationNote}>이 화면에서 확인한 사실만 보여줍니다.</span></section>
      <section className={styles.closePanel}><span className={styles.overline}>하루 마감</span><h2>잘 끝내는 연습도<br />필요하니까</h2><p>일이 남아 있어도 하루를 마칠 수 있습니다. 남은 일과 내일의 첫 행동을 정리해 보세요.</p><ActionButton icon="moon" label={journal.closed ? '오늘의 마감 완료' : '하루 마감하기'} disabled={journal.closed} onClick={() => setEditor({ kind: 'close' })} /><small>전체 완료와 하루 마감은 서로 다릅니다.</small></section>
    </aside></div>
    {watched && watchWin && <WatchWindow key={watched.id} win={watchWin} inline={!watch.win} away={watchPresence.away} title={watched.title} stepTitle={watched.steps?.find(step => step.id === watched.active_step_id)?.title} session={watched} busy={false}
      onPause={() => { change({ ...journal, activeId: null }, '실행을 잠시 멈췄습니다.', '잠깐의 쉼도 계획이다.'); return true }}
      onComplete={() => { setSealing(watched); complete(watched); return true }}
      onDone={() => { setSealing(null); closeWatch() }}
      onContinue={() => { confirmRunning(watched); return true }} />}
    {undo && <div className={styles.undo} role="status"><span>{undo.message}</span><ActionButton icon="undo" label="되돌리기" onClick={() => { setJournal(undo.previous); setLine('직전 기록을 되돌렸다. 다시 선택해도 좋다.'); setUndo(null) }} /><ActionButton icon="close" label="알림 닫기" onClick={() => setUndo(null)} /></div>}
    {editor && <Dialog title={editor.kind === 'task' ? editor.task ? '과업 수정' : '작은 과업 하나 등록' : editor.kind === 'move' ? '과업을 다시 배치하기' : editor.kind === 'step' ? editor.step ? '실행 단위 수정' : '실행 단위 추가' : editor.kind === 'review' ? '과업 회고' : '오늘의 집행은 여기까지'} close={() => setEditor(null)}>
      {editor.kind === 'task' ? <form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const title = String(form.get('title') ?? '').trim(); if (!title) return; const nextAction = String(form.get('nextAction') ?? '').trim(); const task = editor.task; const completion_goal = String(form.get('completion_goal') ?? '').trim(); const target_minutes = Number(form.get('target_minutes')) || null; change({ ...journal, tasks: task ? journal.tasks.map(item => item.id === task.id ? { ...item, title, nextAction, completion_goal, target_minutes } : item) : [...journal.tasks, { id: crypto.randomUUID(), title, nextAction, completion_goal, target_minutes, date: sampleDay, originalDate: sampleDay, done: false }] }, task ? '과업을 수정했습니다.' : '새 과업을 등록했습니다.', '목록에 반영했다. 첫 행동이 보이면 시작하기 쉽지.'); setEditor(null) }}><p>할 일은 짧게, 첫 행동은 더 작게 적어보세요.</p><label>과업 이름<input name="title" required pattern=".*\S.*" maxLength={100} defaultValue={editor.task?.title} placeholder="예: 기획안 초안 작성" /></label><label>첫 행동 <span>선택</span><input name="nextAction" maxLength={160} defaultValue={editor.task?.nextAction} placeholder="예: 문서를 열고 목차 세 가지 적기" /></label><label>완료 기준 · 선택<input name="completion_goal" maxLength={240} defaultValue={editor.task?.completion_goal} /></label><label>목표 시간(분) · 선택<input name="target_minutes" type="number" min={1} max={1440} defaultValue={editor.task?.target_minutes ?? undefined} /></label><div className={styles.formActions}>{editor.task && <ActionButton icon="trash" label="과업 삭제" tone="danger" onClick={() => { const task = editor.task!; change({ ...journal, activeId: journal.activeId === task.id ? null : journal.activeId, tasks: journal.tasks.filter(item => item.id !== task.id) }, '과업을 삭제했습니다.', '목록을 정리했다. 중요한 일에 자리를 내주자.'); setEditor(null) }} />}<ActionButton icon="check" label={editor.task ? '수정 반영' : '과업 등록'} visibleLabel={editor.task ? '수정 반영' : '과업 등록'} tone="primary" type="submit" /></div></form> : editor.kind === 'move' ? <form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const date = String(form.get('date')); const task = editor.task; change({ ...journal, activeId: journal.activeId === task.id ? null : journal.activeId, tasks: journal.tasks.map(item => item.id === task.id ? { ...item, date, reason: String(form.get('reason')) } : item) }, '과업의 일정을 조정했습니다.', '계획이 바뀌었군. 다음 실행 날짜를 표시해 두었다.'); setEditor(null) }}><p>‘{editor.task.title}’의 원래 날짜는 유지합니다. 일정 변경은 실패나 완료로 계산하지 않습니다.</p><label>다시 실행할 날짜<input type="date" name="date" min={shiftDay(sampleDay, 1)} defaultValue={shiftDay(sampleDay, 1)} required /></label><label>일정 변경 이유<select name="reason"><option>시간이 부족했음</option><option>과업을 더 나눌 필요가 있음</option><option>우선순위가 달라짐</option><option>쉬어갈 필요가 있음</option></select></label><ActionButton icon="calendar" label="일정 조정" visibleLabel="일정 조정" type="submit" /></form> : editor.kind === 'step' || editor.kind === 'review' ? <form onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const text = (key: string) => String(data.get(key) ?? '').trim()
        const task = editor.task
        let next: Mission
        if (editor.kind === 'step') {
          const title = text('title')
          if (!title) return
          const steps = task.steps ?? []
          next = { ...task, steps: editor.step ? steps.map(step => step.id === editor.step?.id ? { ...step, title } : step)
            : [...steps, { id: crypto.randomUUID(), title, completed: false, elapsed_ms: 0 }] }
        } else next = { ...task, result_note: text('result_note'), review_note: text('review_note') }
        change({ ...journal, tasks: journal.tasks.map(item => item.id === task.id ? next : item) }, '기록을 저장했습니다.', '집행록에 남겼다.')
        setEditor(null)
      }}>{editor.kind === 'step'
        ? <label>실행 단위 이름<input name="title" required pattern=".*\S.*" maxLength={120} defaultValue={editor.step?.title} /></label>
        : <><label>무엇을 끝냈나요?<textarea name="result_note" maxLength={600} defaultValue={editor.task.result_note} /></label>
          <label>다음에는 어떻게 할까요?<textarea name="review_note" maxLength={600} defaultValue={editor.task.review_note} /></label></>}
        <ActionButton icon="check" label="저장" visibleLabel="저장" tone="primary" type="submit" />
      </form> : <form onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); change({ ...journal, activeId: null, closed: true, reflection: String(form.get('reflection')).trim(), tomorrow: String(form.get('tomorrow')).trim() }, '하루를 마감했습니다.', '오늘의 집행은 여기까지. 잘 쉬는 것도 임무다.'); setEditor(null) }}><p>완료 {progress.done}개, 남은 과업 {progress.remaining}개. 미완료 과업은 그대로 남겨 두고 오늘을 정리합니다.</p><label>오늘 알게 된 것 <span>선택</span><textarea name="reflection" rows={3} maxLength={500} defaultValue={journal.reflection} placeholder="무엇이 도움이 됐고, 어디에서 막혔나요?" /></label><label>내일의 첫 행동 <span>선택</span><input name="tomorrow" maxLength={160} defaultValue={journal.tomorrow} placeholder="예: 아침에 목차부터 다시 보기" /></label><p className={styles.small}>체험 모드입니다. 회고는 서버에 저장되지 않습니다.</p><ActionButton icon="check" label="하루 마감 완료" visibleLabel="하루 마감 완료" tone="primary" type="submit" /></form>}
    </Dialog>}
  </div>
}
