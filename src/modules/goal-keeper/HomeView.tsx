import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { decisionLabels, formatDay, stateLabels, weekdayNames, type Goal } from './model'
import { activeGoals, coverOf, daysSinceReview, isReviewDue, lastScheduledDay, nextReview, OVERDUE_DAYS, stages, todayReviews } from './rules'
import { Achievement, DailyPrinciples, ProjectRoutine, StageBar, StageList } from './parts'
import { Folder } from './Folder'
import { areaName } from './format'
import { useKeeper } from './store'
import type { SavedReview } from './ReviewFlow'
import RecordGrass from './RecordGrass'
import { retroDue, retroDueLabels } from './retro'
import styles from './goal-keeper.module.css'

export default function HomeView() {
  const { ws, today } = useKeeper()
  const saved = (useLocation().state as { saved?: SavedReview } | null)?.saved
  const due = todayReviews(ws, today)
  const active = activeGoals(ws).sort((a, b) => (a.reviewDay ?? 9) - (b.reviewDay ?? 9))
  const waiting = ws.goals.filter(g => g.state === 'waiting')
  const closed = ws.goals.filter(g => g.state === 'achieved' || g.state === 'stopped')
  const next = due.length ? null : nextReview(ws, today)
  const nextGoal = next && ws.goals.find(g => g.id === next.goalId)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = active.find(g => g.id === openId) ?? due.find(g => g.state === 'active') ?? active[0]

  const label = (goal: Goal) => {
    if (daysSinceReview(ws, goal, today) >= OVERDUE_DAYS) return '2주 넘게 점검하지 않았어요'
    const scheduled = lastScheduledDay(goal, today)
    return scheduled && scheduled < today ? `${weekdayNames[goal.reviewDay!]} 점검을 건너뛰었어요` : `오늘 차례 · ${weekdayNames[goal.reviewDay!]}`
  }

  return <div className={styles.stack}>
    {saved && <div className={styles.saved} role="status">
      <p><strong>{saved.title}</strong> 점검을 기록했어요 · {decisionLabels[saved.decision]}</p>
      {saved.promote && <p className={styles.muted}>대기 중인 Objective를 진행으로 올릴 수 있어요. 아래 '대기'를 열어 보세요.</p>}
    </div>}

    <section className={styles.today} aria-labelledby="gk-today">
      <h2 id="gk-today" className={styles.eyebrow}>{saved && due.length ? '다음 점검' : '오늘 점검'}</h2>
      {due.length ? <div className={styles.todayRow}>
        <div>
          <p className={styles.dueLabel}>{label(due[0])}</p>
          <p className={styles.dueTitle}>{due[0].title}</p>
        </div>
        <Link className={styles.primary} to={`/goal-keeper/review/${due[0].id}`}>점검 시작 <Icon name="arrow" /></Link>
        {due.length > 1 && <ul className={styles.plainList} aria-label="함께 점검할 Objective">
          {due.slice(1).map(goal => <li key={goal.id}><Link to={`/goal-keeper/review/${goal.id}`}>{goal.title}</Link> <span className={styles.muted}>{label(goal)}</span></li>)}
        </ul>}
      </div> : active.length ? <>
        <p className={styles.dueTitle}>{saved ? '오늘 점검을 모두 마쳤어요' : '오늘은 점검이 없는 날이에요'}</p>
        {next && nextGoal && <p className={styles.muted}>다음 점검 · {formatDay(next.day)} {weekdayNames[nextGoal.reviewDay!]}, {nextGoal.title}</p>}
      </> : <>
        <p className={styles.dueTitle}>진행 중인 Objective가 없어요</p>
        <p className={styles.muted}>Objective를 설정하면 점검 요일을 함께 잡아 드려요.</p>
      </>}
    </section>

    <section aria-labelledby="gk-active">
      <div className={styles.sectionHead}>
        <h2 id="gk-active">진행 중인 Objective <span className={styles.count}>{active.length} / {ws.settings.activeLimit}</span></h2>
      </div>
      {open ? <Folder
        color={coverOf(open, active.indexOf(open))}
        label="Objective 서류철"
        panelId="gk-folder"
        tabs={active.map((g, i) => ({ key: g.id, label: g.title, color: coverOf(g, i), current: g.id === open.id, onSelect: () => setOpenId(g.id), panelId: 'gk-folder' }))}
        extraTab={<Link className={styles.folderNew} to="/goal-keeper/goals/new"><Icon name="plus" /> 새 Objective</Link>}
      >
        <FolderSheet goal={open} index={active.indexOf(open)} />
      </Folder> : <div className={styles.emptyCabinet}>
        <p className={styles.muted}>아직 없어요.</p>
        <Link className={styles.primary} to="/goal-keeper/goals/new"><Icon name="plus" /> Objective 설정</Link>
      </div>}
    </section>

    {active.length > 0 && <RecordGrass name="active" goalIds={active.map(g => g.id)} colorPicker />}

    {waiting.length > 0 && <details className={styles.fold} open={saved?.promote || undefined}>
      <summary>대기 {waiting.length}개</summary>
      <ul className={styles.plainList}>{waiting.map(goal => <li key={goal.id}><Link to={`/goal-keeper/goals/${goal.id}`}>{goal.title}</Link></li>)}</ul>
    </details>}
    {closed.length > 0 && <details className={styles.fold}>
      <summary>끝난 Objective {closed.length}개</summary>
      <ul className={styles.plainList}>{closed.map(goal => <li key={goal.id}><Link to={`/goal-keeper/goals/${goal.id}`}>{goal.title}</Link> <span className={styles.muted}>{stateLabels[goal.state]}</span></li>)}</ul>
    </details>}
  </div>
}

/** The sheet inside an open folder: the objective, its KR stages and today's routine. */
function FolderSheet({ goal, index }: { goal: Goal; index: number }) {
  const { ws, today } = useKeeper()
  const stage = stages(ws, goal.id)
  const area = areaName(ws.areas, goal.areaId)
  const due = retroDue(ws, goal, today)
  return <article className={styles.sheet} aria-labelledby="gk-sheet-title">
    <header className={styles.goalTop}>
      <div>
        <p className={styles.meta}>{['Objective', area, goal.reviewDay ? `${weekdayNames[goal.reviewDay]} 점검` : ''].filter(Boolean).join(' · ')}</p>
        <h3 id="gk-sheet-title" className={styles.sheetTitle}><Link to={`/goal-keeper/goals/${goal.id}`}>{goal.title}</Link></h3>
      </div>
      <Achievement value={stage.overall} />
    </header>
    <StageBar stages={stage} color={coverOf(goal, index)} />
    <StageList stages={stage} />
    {due && <p className={styles.retroNudge}>회고할 때예요 · {retroDueLabels[due]} <Link className={styles.textLink} to={`/goal-keeper/retro/${goal.id}`}>회고 쓰기</Link></p>}
    <section className={styles.sheetSection} aria-labelledby="gk-routine">
      <div className={styles.sectionHead}>
        <h4 id="gk-routine" className={styles.eyebrow}>프로젝트 · 오늘의 일과</h4>
        {isReviewDue(ws, goal, today) && <Link className={styles.textLink} to={`/goal-keeper/review/${goal.id}`}>점검 시작</Link>}
      </div>
      <DailyPrinciples />
      <ProjectRoutine key={goal.id} projects={ws.projects.filter(p => p.goalId === goal.id && p.state === 'active')} />
    </section>
  </article>
}
