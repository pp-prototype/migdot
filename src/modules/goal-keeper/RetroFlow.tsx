import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { formatDay, stanceHints, stanceLabels, type RetroStance } from './model'
import { activeGoals, coverOf } from './rules'
import { addRetro, bandLabels, bridgeText, formatScore, lowestQuestions, mirrorOf, retroParts, retroSections, retrosOf, retroSuggestion, scaleLabels, scoreBand, sectionScore, type RetroSection } from './retro'
import { Folder } from './Folder'
import { RetroSummary } from './RetroParts'
import { useKeeper } from './store'
import styles from './goal-keeper.module.css'

const stances: RetroStance[] = ['keep', 'slow', 'revise', 'pivot', 'rest']
const FINAL = retroSections.length

/** The retrospective, one area per step. Each step ends with a mirror of the answers before moving on. */
export default function RetroFlow() {
  const { goalId = '' } = useParams()
  const { ws, today, busy, save } = useKeeper()
  const navigate = useNavigate()
  const top = useRef<HTMLDivElement>(null)
  const goal = ws.goals.find(g => g.id === goalId)
  const past = retrosOf(ws, goalId)
  const previous = past.at(-1)?.scores ?? null
  const [step, setStep] = useState(0)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [reflections, setReflections] = useState<Record<string, string>>({})
  const [insight, setInsight] = useState('')
  const [nextStep, setNextStep] = useState('')
  const [stance, setStance] = useState<RetroStance | null>(null)
  const [error, setError] = useState('')

  if (!goal) return <p className={styles.muted}>Objective를 찾을 수 없어요 · <Link to="/goal-keeper/retros">회고로 이동</Link></p>

  const color = coverOf(goal, Math.max(0, activeGoals(ws).indexOf(goal)))
  const number = past.length + 1
  const unanswered = (s: RetroSection) => s.questions.filter(q => !scores[q.id]).length
  const reachable = (i: number) => retroSections.slice(0, i).every(s => unanswered(s) === 0)
  const suggestion = retroSuggestion(scores)
  const chosen = stance ?? suggestion.stance

  const go = (i: number) => {
    setStep(i)
    top.current?.scrollIntoView({ block: 'start' })
  }

  async function finish(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      const next = addRetro(ws, goalId, { scores, notes, reflections, insight, nextStep, stance: chosen }, today)
      if (await save(next)) navigate(`/goal-keeper/goals/${goalId}/retros/${number}`, { state: { saved: true } })
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요.')
    }
  }

  const section = retroSections[step]
  const missingFinal = [!insight.trim() && '알게 된 것', !nextStep.trim() && '다음 한 걸음'].filter(Boolean)

  return <div className={styles.stack} ref={top}>
    <Link className={styles.back} to={`/goal-keeper/goals/${goalId}`}><Icon name="back" /> Objective</Link>
    <Folder color={color} label="회고 중인 서류철" tabs={[{ key: goalId, label: `회고 #${number} · ${goal.title}`, color, current: true }]}>
      <form className={styles.retro} onSubmit={finish} aria-labelledby="gk-retro">
        <header className={styles.goalTop}>
          <div>
            <p className={styles.meta}>회고 #{number} · {formatDay(today)}{past.length ? ` · 지난 회고 ${formatDay(past.at(-1)!.at)}` : ' · 첫 회고'}</p>
            <h2 id="gk-retro" className={styles.goalHeading}>{goal.title}</h2>
          </div>
        </header>

        <nav aria-label="회고 단계">
          <ol className={styles.retroRail}>
            {retroSections.map((s, i) => {
              const score = unanswered(s) === 0 ? sectionScore(scores, s.id) : null
              return <li key={s.id} data-part={s.part}>
                <button type="button" className={styles.railBtn} onClick={() => go(i)} disabled={!reachable(i)} aria-current={step === i ? 'step' : undefined} data-band={score === null ? undefined : scoreBand(score)}>
                  <span className={styles.railNo}>{i + 1}</span>
                  <span className={styles.railName}>{s.title}</span>
                  <span className={styles.railScore}>{score === null ? '' : formatScore(score)}</span>
                </button>
              </li>
            })}
            <li data-part="next">
              <button type="button" className={styles.railBtn} onClick={() => go(FINAL)} disabled={!reachable(FINAL)} aria-current={step === FINAL ? 'step' : undefined}>
                <span className={styles.railNo}>{FINAL + 1}</span>
                <span className={styles.railName}>다음 한 걸음</span>
                <span className={styles.railScore} />
              </button>
            </li>
          </ol>
        </nav>

        {section ? <SectionStep
          key={section.id}
          section={section}
          index={step}
          scores={scores} notes={notes} reflection={reflections[section.id] ?? ''}
          previous={previous}
          onScore={(id, v) => setScores({ ...scores, [id]: v })}
          onNote={(id, v) => setNotes({ ...notes, [id]: v })}
          onReflection={v => setReflections({ ...reflections, [section.id]: v })}
          onBack={step > 0 ? () => go(step - 1) : undefined}
          onNext={() => go(step + 1)}
        /> : <section className={styles.retroStep} aria-labelledby="gk-retro-next">
          <p className={styles.partTitle}>Ⅲ. 다음 한 걸음</p>
          <h3 id="gk-retro-next" className={styles.retroTitle}>지금의 나와 이 Objective를 함께 봅니다</h3>
          <p className={styles.retroIntro}>앞의 답을 모아 보면 이렇게 보여요. 결론은 직접 적어야 내 것이 됩니다. 제안은 참고만 하세요.</p>

          <RetroSummary scores={scores} previous={previous} />

          <div className={styles.retroLowest}>
            <p className={styles.eyebrow}>가장 낮게 답한 문항</p>
            <ol>{lowestQuestions(scores).map(q => <li key={q.id}><span>{q.text}</span><span className={styles.muted}>{q.section.title} · {q.score}점</span></li>)}</ol>
          </div>

          <div className={styles.mirror} role="note" aria-label="제안">
            <p className={styles.mirrorHead}>제안 · {stanceLabels[suggestion.stance]}</p>
            <ul>{suggestion.reasons.map(r => <li key={r}>{r}</li>)}</ul>
          </div>

          <label className={styles.field}><span>이번 회고에서 알게 된 것</span>
            <textarea rows={3} value={insight} onChange={e => setInsight(e.target.value)} placeholder="예: 의지 문제가 아니라 저녁 시간이 없어서 멈췄다" />
          </label>
          <label className={styles.field}><span>다음 4주 동안의 한 걸음</span>
            <input value={nextStep} onChange={e => setNextStep(e.target.value)} placeholder="작고 구체적으로. 언제, 무엇을: 예) 화·목 아침 30분 베타 인터뷰" />
          </label>
          <fieldset className={styles.group}>
            <legend>앞으로의 방향</legend>
            <div className={styles.segmented} role="radiogroup" aria-label="앞으로의 방향">
              {stances.map(s => <label key={s} title={stanceHints[s]}>
                <input type="radio" name="stance" checked={chosen === s} onChange={() => setStance(s)} /> {stanceLabels[s]}{s === suggestion.stance ? ' · 제안' : ''}
              </label>)}
            </div>
            <p className={styles.muted}>{stanceHints[chosen]}{chosen === 'revise' || chosen === 'pivot' ? '. 회고는 Objective를 바꾸지 않아요. 결정은 점심 점검에서 합니다.' : ''}</p>
          </fieldset>

          {error && <p className={styles.alert} role="alert">{error}</p>}
          <div className={styles.inlineActions}>
            <button type="button" className={styles.ghost} onClick={() => go(FINAL - 1)}>이전</button>
            <button type="submit" className={styles.primary} disabled={busy || missingFinal.length > 0}>회고 저장</button>
            {missingFinal.length > 0 && <span className={styles.muted} role="status">저장하려면 적어 주세요: {missingFinal.join(', ')}</span>}
          </div>
        </section>}
      </form>
    </Folder>
  </div>
}

function SectionStep({ section, index, scores, notes, reflection, previous, onScore, onNote, onReflection, onBack, onNext }: {
  section: RetroSection; index: number
  scores: Record<string, number>; notes: Record<string, string>; reflection: string
  previous: Record<string, number> | null
  onScore: (id: string, v: number) => void; onNote: (id: string, v: string) => void; onReflection: (v: string) => void
  onBack?: () => void; onNext: () => void
}) {
  const left = section.questions.filter(q => !scores[q.id]).length
  const firstOfPart = retroSections.findIndex(s => s.part === section.part) === index
  const score = left === 0 ? sectionScore(scores, section.id) : null
  return <section className={styles.retroStep} aria-labelledby={`gk-sec-${section.id}`}>
    {firstOfPart && <div className={styles.partHead}>
      <p className={styles.partTitle}>{retroParts[section.part].title}</p>
      <p className={styles.retroIntro}>{retroParts[section.part].lede}</p>
      {section.part === 'goal' && <p className={styles.bridge}>{bridgeText(scores)}</p>}
    </div>}
    <h3 id={`gk-sec-${section.id}`} className={styles.retroTitle}>{index + 1}. {section.title}</h3>
    <p className={styles.retroIntro}>{section.intro}</p>

    <ol className={styles.questions}>
      {section.questions.map(q => <li key={q.id}>
        <fieldset>
          <legend>{q.text}</legend>
          <div className={styles.scale} role="radiogroup" aria-label={q.text}>
            {scaleLabels.map((label, i) => <label key={label} title={label}>
              <input type="radio" name={q.id} checked={scores[q.id] === i + 1} onChange={() => onScore(q.id, i + 1)} aria-label={`${i + 1} ${label}`} />
              <span aria-hidden="true">{i + 1}</span>
            </label>)}
          </div>
          <div className={styles.scaleEnds} aria-hidden="true"><span>{scaleLabels[0]}</span><span>{scaleLabels[4]}</span></div>
          <input className={styles.noteInput} value={notes[q.id] ?? ''} onChange={e => onNote(q.id, e.target.value)} aria-label={`${q.text} 메모`} placeholder="메모 (선택)" />
        </fieldset>
      </li>)}
    </ol>

    <label className={styles.field}><span>{section.open}</span>
      <textarea rows={2} value={reflection} onChange={e => onReflection(e.target.value)} />
    </label>

    {score !== null && <div className={styles.mirror} role="note" aria-label={`${section.title} 거울`} data-band={scoreBand(score)}>
      <p className={styles.mirrorHead}>지금 이렇게 보여요 · {section.title} {formatScore(score)} <span className={styles.muted}>{bandLabels[scoreBand(score)]}</span></p>
      <p>{mirrorOf(section.id, scores, previous)}</p>
    </div>}

    <div className={styles.inlineActions}>
      {onBack && <button type="button" className={styles.ghost} onClick={onBack}>이전</button>}
      <button type="button" className={styles.primary} disabled={left > 0} onClick={onNext}>다음</button>
      {left > 0 && <span className={styles.muted} role="status">남은 문항 {left}개</span>}
    </div>
  </section>
}
