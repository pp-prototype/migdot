import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { formatDay, stanceLabels, stateLabels } from './model'
import { activeGoals, coverOf } from './rules'
import { retroDue, retroDueLabels, retroParts, retroSections, retrosOf } from './retro'
import { coverHex } from './calendar'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

/** The retrospective hub: what a retrospective asks, and each objective's retrospectives. */
export default function RetrosView() {
  const { ws, today } = useKeeper()
  const active = activeGoals(ws)
  const others = ws.goals.filter(g => g.state !== 'active' && retrosOf(ws, g.id).length)
  const rows = [...active, ...others]
  return <div className={styles.stack}>
    <section className={styles.retroIntroBox} aria-labelledby="gk-retros">
      <h2 id="gk-retros" className={styles.eyebrow}>회고</h2>
      <p className={styles.dueTitle}>점검이 5분짜리 결정이라면, 회고는 한 달에 한 번 멈춰 서서 나와 목표를 함께 보는 시간입니다.</p>
      <ol className={styles.retroOutline}>
        <li><strong>{retroParts.self.title}</strong> {retroSections.filter(s => s.part === 'self').map(s => s.title).join(', ')}</li>
        <li><strong>{retroParts.goal.title}</strong> {retroSections.filter(s => s.part === 'goal').map(s => s.title).join(', ')}</li>
        <li><strong>Ⅲ. 다음 한 걸음</strong> 알게 된 것, 다음 4주의 한 걸음, 앞으로의 방향</li>
      </ol>
      <p className={styles.muted}>문항마다 1~5로 답하고, 영역을 마칠 때마다 답을 비춰 보는 문장이 나옵니다. 4주가 지나거나 KR 단계를 달성하면 회고할 때라고 알려 드려요.</p>
    </section>

    <section aria-labelledby="gk-retro-goals">
      <h2 id="gk-retro-goals" className={styles.eyebrow}>Objective별 회고</h2>
      {rows.length ? <ul className={styles.retroGoals}>{rows.map((g, i) => {
        const list = retrosOf(ws, g.id)
        const last = list.at(-1)
        const due = retroDue(ws, g, today)
        return <li key={g.id} style={{ '--cover': coverHex(coverOf(g, i)) } as CSSProperties}>
          <div>
            <p className={styles.goalTitle}>{g.title}</p>
            <p className={styles.muted}>{g.state === 'active' ? '' : `${stateLabels[g.state]} · `}회고 {list.length}개{last ? ` · 마지막 ${formatDay(last.at)}, ${stanceLabels[last.stance]}` : ''}</p>
            {due && <p className={styles.dueLabel}>회고할 때예요 · {retroDueLabels[due]}</p>}
          </div>
          <div className={styles.inlineActions}>
            {list.length > 0 && <Link className={styles.ghost} to={`/goal-keeper/goals/${g.id}/retros/${list.length}`}>회고 기록</Link>}
            {g.state === 'active' && <Link className={due ? styles.primary : styles.ghost} to={`/goal-keeper/retro/${g.id}`}>회고 쓰기</Link>}
          </div>
        </li>
      })}</ul> : <p className={styles.muted}>진행 중인 Objective가 없어요.</p>}
    </section>
  </div>
}
