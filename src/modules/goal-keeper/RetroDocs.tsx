import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { addDays, formatDay, stanceHints, stanceLabels, type Goal, type Retro } from './model'
import { activeGoals, coverOf, stages } from './rules'
import { bandLabels, formatScore, lowestQuestions, mirrorOf, questionOf, retroParts, retroSections, retrosOf, RETRO_INTERVAL_DAYS, scaleLabels, scoreBand, sectionScore } from './retro'
import { percent } from './format'
import { Folder } from './Folder'
import { RetroSummary, ScoreDots } from './RetroParts'
import { StageBar } from './parts'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

/** A goal's retrospectives as documents in its folder, one index tab per retrospective (#1, #2 …). */
export default function RetroDocs() {
  const { goalId = '', no } = useParams()
  const { ws } = useKeeper()
  const saved = (useLocation().state as { saved?: boolean } | null)?.saved
  const goal = ws.goals.find(g => g.id === goalId)
  if (!goal) return <p className={styles.muted}>Objective를 찾을 수 없어요 · <Link to="/goal-keeper/retros">회고로 이동</Link></p>
  const retros = retrosOf(ws, goalId)
  const color = coverOf(goal, Math.max(0, activeGoals(ws).indexOf(goal)))
  const base = `/goal-keeper/goals/${goalId}/retros`
  if (retros.length && !no) return <Navigate to={`${base}/${retros.length}`} replace />
  const index = Number(no) - 1
  const retro = retros[index]
  const newTab = goal.state === 'active' ? <Link className={styles.folderNew} to={`/goal-keeper/retro/${goalId}`}><Icon name="plus" /> 새 회고</Link> : undefined

  return <div className={styles.stack}>
    <Link className={styles.back} to={`/goal-keeper/goals/${goalId}`}><Icon name="back" /> Objective</Link>
    {saved && retro && <p className={styles.saved} role="status">회고 #{index + 1}을 저장했어요. 다음 한 걸음은 오늘의 일과에서 이어 가세요.</p>}
    <Folder
      color={color}
      label={`${goal.title} 회고 기록`}
      tabs={retros.length ? retros.map((r, i) => ({ key: r.id, label: `#${i + 1}`, color, current: i === index, to: `${base}/${i + 1}` })) : [{ key: 'none', label: '회고', color, current: true }]}
      extraTab={newTab}
    >
      {retro ? <RetroDocument goal={goal} retro={retro} no={index + 1} previous={retros[index - 1] ?? null} color={color} />
        : retros.length ? <p className={styles.muted}>#{no} 회고가 없어요 · <Link to={`${base}/${retros.length}`}>마지막 회고 보기</Link></p>
        : <div className={styles.sheet}>
          <p className={styles.dueTitle}>아직 회고가 없어요</p>
          <p className={styles.muted}>회고는 나의 상태와 Objective를 함께 돌아보는 문진입니다. 10~15분이면 끝나요.</p>
          {goal.state === 'active' && <Link className={styles.primary} to={`/goal-keeper/retro/${goalId}`}>첫 회고 쓰기</Link>}
        </div>}
    </Folder>
  </div>
}

function RetroDocument({ goal, retro, no, previous, color }: { goal: Goal; retro: Retro; no: number; previous: Retro | null; color: Parameters<typeof StageBar>[0]['color'] }) {
  const { ws } = useKeeper()
  const atThatTime = stages(ws, goal.id, retro.at)
  const lowest = lowestQuestions(retro.scores)
  return <article className={styles.retroDoc} aria-labelledby="gk-retro-doc">
    <header className={styles.docHead}>
      <p className={styles.docKicker}>회고 기록 #{no}</p>
      <h2 id="gk-retro-doc" className={styles.docTitle}>{goal.title}</h2>
      <dl className={styles.docMeta}>
        <div><dt>작성일</dt><dd>{formatDay(retro.at)}</dd></div>
        <div><dt>그때 달성도</dt><dd>{percent(atThatTime.items.length ? atThatTime.overall : null)}</dd></div>
        <div><dt>비교</dt><dd>{previous ? `#${no - 1} · ${formatDay(previous.at)}` : '첫 회고'}</dd></div>
        <div><dt>다음 회고</dt><dd>{formatDay(addDays(retro.at, RETRO_INTERVAL_DAYS))} 무렵</dd></div>
      </dl>
      {atThatTime.items.length > 0 && <StageBar stages={atThatTime} color={color} />}
    </header>

    <section className={styles.docConclusion} aria-labelledby="gk-doc-next">
      <h3 id="gk-doc-next">결론 · 다음 한 걸음</h3>
      <dl>
        <div><dt>알게 된 것</dt><dd>{retro.insight}</dd></div>
        <div><dt>다음 4주</dt><dd>{retro.nextStep}</dd></div>
        <div><dt>방향</dt><dd>{stanceLabels[retro.stance]} <span className={styles.muted}>· {stanceHints[retro.stance]}</span></dd></div>
      </dl>
    </section>

    <section aria-labelledby="gk-doc-glance">
      <h3 id="gk-doc-glance" className={styles.docH3}>한눈에</h3>
      <RetroSummary scores={retro.scores} previous={previous?.scores ?? null} />
      {lowest.length > 0 && <p className={styles.docNote}>가장 낮게 답한 문항 · {lowest.map(q => `${q.text}(${q.score})`).join(' / ')}</p>}
    </section>

    {(['self', 'goal'] as const).map(part => <section key={part} className={styles.docPart} aria-label={retroParts[part].title}>
      <h3 className={styles.docPartTitle}>{retroParts[part].title}</h3>
      {retroSections.filter(s => s.part === part).map(s => {
        const score = sectionScore(retro.scores, s.id)
        const n = retroSections.indexOf(s) + 1
        return <section key={s.id} className={styles.docSection} aria-labelledby={`gk-doc-${s.id}`}>
          <div className={styles.docSectionHead}>
            <h4 id={`gk-doc-${s.id}`}>{n}. {s.title}</h4>
            <span><ScoreDots value={score} /> {formatScore(score)} {score !== null && <span className={styles.muted}>{bandLabels[scoreBand(score)]}</span>}</span>
          </div>
          <p className={styles.docMirror}>{mirrorOf(s.id, retro.scores, previous?.scores ?? null)}</p>
          <ol className={styles.docAnswers}>{s.questions.map(q => {
            const v = retro.scores[q.id]
            return <li key={q.id}>
              <span className={styles.docQ}>{questionOf(q.id)?.text ?? q.text}</span>
              <span className={styles.docA}><ScoreDots value={v ?? null} /> {v ? `${v} ${scaleLabels[v - 1]}` : '—'}</span>
              {retro.notes[q.id] && <span className={styles.docMemo}>{retro.notes[q.id]}</span>}
            </li>
          })}</ol>
          {retro.reflections[s.id] && <figure className={styles.docOpen}>
            <figcaption>{s.open}</figcaption>
            <blockquote>{retro.reflections[s.id]}</blockquote>
          </figure>}
        </section>
      })}
    </section>)}
  </article>
}
