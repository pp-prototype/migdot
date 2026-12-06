import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, decisionLabels, decisionMarks, formatDay, stateLabels, type Decision } from './model'
import { weeklyOverview, type WeekCell } from './overview'
import { percent } from './format'
import { useKeeper } from './store'
import { coverOf } from './rules'
import { coverHex } from './calendar'
import styles from './goal-keeper.module.css'

const WEEKS = 8
const weekLabel = (week: string) => { const [, m, d] = week.split('-').map(Number); return `${m}/${d}` }
const stateText: Record<WeekCell['state'], string> = { reviewed: '점검함', missed: '점검 없음', due: '오늘 차례', upcoming: '예정', inactive: '진행 전후' }

/** '+4%p', '−2%p' or '±0%p' for a week-on-week achievement change. */
function changeText(change: number) {
  const points = Math.round(change * 100)
  return points === 0 ? '±0%p' : `${points > 0 ? '+' : '−'}${Math.abs(points)}%p`
}

function describe(goalTitle: string, cell: WeekCell) {
  const parts = [`${goalTitle}, ${formatDay(cell.week)} 주`, stateText[cell.state]]
  if (cell.progress !== null) parts.push(`달성도 ${percent(cell.progress)}`)
  if (cell.review) parts.push(decisionLabels[cell.review.decision])
  if (cell.change !== null) parts.push(`지난주보다 ${changeText(cell.change)}`)
  if (cell.acted.total) parts.push(`실행 ${cell.acted.done}/${cell.acted.total}`)
  return parts.join(', ')
}

export default function WeeksView() {
  const { ws, today } = useKeeper()
  const overview = weeklyOverview(ws, today, WEEKS)
  const [selected, setSelected] = useState<{ goalId: string; week: string } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // Narrow screens open on the latest weeks; older ones are a scroll to the left.
  useEffect(() => { scroller.current?.scrollTo({ left: scroller.current.scrollWidth }) }, [])
  // On a narrow screen the detail opens below the table, out of sight; bring it into view.
  const detail = useRef<HTMLDivElement>(null)
  useEffect(() => { if (selected) detail.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [selected])
  const current = overview.weeks[overview.weeks.length - 1]
  const row = selected && overview.rows.find(r => r.goal.id === selected.goalId)
  const cell = row?.cells.find(c => c.week === selected?.week)

  if (!overview.rows.length) return <section className={styles.stack}>
    <h2>주간 기록</h2>
    <p className={styles.muted}>진행 중인 Objective가 생기면 주마다 어떻게 진행했는지 여기에 쌓여요. <Link to="/goal-keeper/goals/new">Objective 설정</Link></p>
  </section>

  return <section className={styles.stack} aria-labelledby="gk-weeks">
    <div className={styles.sectionHead}>
      <h2 id="gk-weeks">주간 기록</h2>
      <p className={styles.muted}>최근 {WEEKS}주 점검 {overview.reviewed} / {overview.expected}회</p>
    </div>
    <ul className={styles.legend} aria-label="표시 방법">
      {(Object.keys(decisionMarks) as Decision[]).map(d => <li key={d}><span className={styles.mark} aria-hidden="true">{decisionMarks[d]}</span>{decisionLabels[d]}</li>)}
      <li><span className={styles.legendMissed} aria-hidden="true" />점검 없음</li>
    </ul>

    <div className={styles.gridScroll} ref={scroller}>
      <table className={styles.weeks}>
        <caption className={styles.srOnly}>Objective별 주간 점검. 칸을 누르면 그 주의 점검 내용을 볼 수 있습니다.</caption>
        <thead><tr>
          <th scope="col" className={styles.goalCol}>Objective</th>
          {overview.weeks.map(week => <th key={week} scope="col" title={`${formatDay(week)} ~ ${formatDay(addDays(week, 6))}`}>{week === current ? '이번 주' : weekLabel(week)}</th>)}
        </tr></thead>
        <tbody>{overview.rows.map(({ goal, cells }) => <tr key={goal.id}>
          <th scope="row" className={styles.goalCol}>
            <span className={styles.rowCover} style={{ background: coverHex(coverOf(goal, overview.rows.findIndex(r => r.goal.id === goal.id))) }} aria-hidden="true" />
            <Link to={`/goal-keeper/goals/${goal.id}`}>{goal.title}</Link>
            {goal.state !== 'active' && <span className={styles.muted}> {stateLabels[goal.state]}</span>}
          </th>
          {cells.map(c => {
            const picked = selected?.goalId === goal.id && selected.week === c.week
            return <td key={c.week} data-state={c.state}>
              {c.state === 'inactive' ? <span className={styles.srOnly}>{describe(goal.title, c)}</span> : <button
                type="button"
                className={styles.cell}
                aria-pressed={picked}
                aria-label={describe(goal.title, c)}
                onClick={() => setSelected(picked ? null : { goalId: goal.id, week: c.week })}
              >
                <span className={styles.cellValue}>{c.state === 'missed' ? '점검 없음' : c.state === 'due' ? '오늘 차례' : c.state === 'upcoming' ? '예정' : percent(c.progress)}
                  {c.change !== null && c.state === 'reviewed' && <span className={styles.cellChange} data-dir={Math.sign(Math.round(c.change * 100))}> {changeText(c.change)}</span>}
                </span>
                {(c.review || c.acted.total > 0) && <span className={styles.cellMeta}>{c.review && <span className={styles.mark}>{decisionMarks[c.review.decision]}</span>}{c.acted.total ? `실행 ${c.acted.done}/${c.acted.total}` : ''}</span>}
              </button>}
            </td>
          })}
        </tr>)}</tbody>
      </table>
    </div>

    {row && cell && <div ref={detail}><WeekDetail goalTitle={row.goal.title} cell={cell} /></div>}
  </section>
}

function WeekDetail({ goalTitle, cell }: { goalTitle: string; cell: WeekCell }) {
  const review = cell.review
  return <section className={styles.panel} aria-labelledby="gk-week-detail" aria-live="polite">
    <p className={styles.meta}>{formatDay(cell.week)} 주{review ? ` · ${formatDay(review.at)} 점검` : ''}</p>
    <h3 id="gk-week-detail">{goalTitle}</h3>
    {!review ? <p className={styles.muted}>{cell.state === 'missed' ? '이 주에는 점검하지 않았어요.' : stateText[cell.state]}{cell.progress !== null ? ` 주말 기준 달성도 ${percent(cell.progress)}.` : ''}</p> : <dl className={styles.detail}>
      <div><dt>달성도</dt><dd>{percent(cell.progress)}</dd></div>
      <div><dt>실행한 프로젝트</dt><dd>{cell.acted.total} 중 {cell.acted.done}개</dd></div>
      {cell.change !== null && <div><dt>지난주 대비</dt><dd>{changeText(cell.change)}</dd></div>}
      {review.facts.length > 0 && <div><dt>신호</dt><dd><ul className={styles.facts}>{review.facts.map(f => <li key={f}>{f}</li>)}</ul></dd></div>}
      {review.moved && <div><dt>움직인 것</dt><dd>{review.moved}</dd></div>}
      {review.stillValid && <div><dt>기준이 맞나</dt><dd>{review.stillValid}</dd></div>}
      <div><dt>결정</dt><dd><span className={styles.mark} aria-hidden="true">{decisionMarks[review.decision]}</span>{decisionLabels[review.decision]}{review.reason ? ` · ${review.reason}` : ''}</dd></div>
    </dl>}
  </section>
}
