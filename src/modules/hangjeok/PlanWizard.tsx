import { useState } from 'react'
import { kg, phaseLabels, type Answer, type Phase, type QuestionKey } from './model'
import { answerLabels, applyPlan, arrivalSentence, chapters, criteriaOf, healthySteps, healthyWeeks, latestCheck, openChapters, plannedFrom, questions, readCheck, spreadTargets, type Chapter, type PlannedPort } from './plan'
import { trendOf } from './trend'
import { rangeLabel } from './voyage'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

export type PlanStep = 0 | 1 | 2 | 3
const steps = ['목적지', '기항지', '지속 가능성', '확인'] as const
const purposeIdeas = ['가벼운 몸', '활력 있는 일상', '식사의 즐거움', '건강 보호', '원하는 옷을 입는 만족감']

/** Text drafts per chapter, so a half-typed "95." never turns into a number too early. */
type Draft = { on: boolean; min: string; max: string; days: string; weeks: string }
const num = (v: string) => (v.trim() === '' ? null : Number(v))
const text = (v: number | null) => (v === null ? '' : String(v))
const draftOf = (p: PlannedPort, on: boolean): Draft => ({ on, min: text(p.avgMin), max: text(p.avgMax), days: text(p.minDays), weeks: text(p.holdWeeks) })
const portOf = (c: Chapter, d: Draft): PlannedPort => ({ ...plannedFrom(c), minDays: num(d.days), avgMin: num(d.min), avgMax: num(d.max), holdWeeks: num(d.weeks) })

/**
 * 항로 설계: four short steps from the destination to the ports and a light check on whether the plan can last.
 * Every field but the destination's name is optional, and nothing is saved until the last step.
 */
export default function PlanWizard({ start = 0, onDone }: { start?: PlanStep; onDone: () => void }) {
  const { ws, today, save, busy } = useHangjeok()
  const open = openChapters(ws)
  const avg = trendOf(ws, today).current.avg
  const [step, setStep] = useState<PlanStep>(start)
  const [title, setTitle] = useState(ws.settings.destination?.title ?? '')
  const [target, setTarget] = useState(text(ws.settings.destination?.targetKg ?? null))
  const [note, setNote] = useState(ws.settings.destination?.note ?? '')
  const [purpose, setPurpose] = useState(ws.purpose.content)
  const [phase, setPhase] = useState<Phase>(ws.settings.phase)
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(open.map(c => [c.key, draftOf(plannedFrom(c), !ws.ports.length && c.kind === 'settle')])))
  const [answers, setAnswers] = useState<Partial<Record<QuestionKey, Answer>>>(() => ({ ...latestCheck(ws)?.answers }))
  const [error, setError] = useState('')

  const [manualBase, setManualBase] = useState('')
  const showKg = ws.settings.weightVisible
  const targetKg = num(target)
  const typedBase = num(manualBase)
  const basis = avg ?? (typedBase !== null && Number.isFinite(typedBase) ? typedBase : null)
  const picked = open.filter(c => drafts[c.key]?.on).map(c => portOf(c, drafts[c.key]))
  const reading = readCheck({ day: today, answers })
  const canSpread = avg !== null && targetKg !== null && Number.isFinite(targetKg) && picked.some(p => p.kind !== 'settle')

  const patch = (key: string, change: Partial<Draft>) => { setError(''); setDrafts(d => ({ ...d, [key]: { ...d[key], ...change } })) }
  function spread() {
    setError('')
    const next = spreadTargets(avg!, targetKg!, picked)
    setDrafts(d => ({ ...d, ...Object.fromEntries(next.map(p => [p.key, draftOf(p, true)])) }))
  }
  function fillHealthy() {
    if (basis === null) return
    setError('')
    const next = healthySteps(basis, targetKg !== null && Number.isFinite(targetKg) ? targetKg : null, picked)
    setDrafts(d => ({ ...d, ...Object.fromEntries(next.map(p => [p.key, draftOf(p, true)])) }))
  }
  /** The weight a port starts from: the nearest picked weighted port above it, or today's basis. */
  function previousOf(key: string): number | null {
    const before = picked.slice(0, Math.max(0, picked.findIndex(p => p.key === key)))
    for (const p of before.reverse()) {
      if (p.kind === 'below' && p.avgMax !== null) return p.avgMax
      if (p.avgMin !== null && p.avgMax !== null) return (p.avgMin + p.avgMax) / 2
    }
    return basis
  }
  function go(to: PlanStep) {
    setError('')
    if (to > 0 && !title.trim()) { setStep(0); setError('목적지 이름을 적어 주세요.'); return }
    const empty = picked.find(p => p.kind !== 'settle' && p.avgMin === null && p.avgMax === null)
    if (to > 1 && empty) { setStep(1); setError(`'${empty.title}'의 평균 체중 조건을 적거나 이 기항지를 빼 주세요.`); return }
    setStep(to)
  }
  async function submit() {
    setError('')
    try {
      const next = applyPlan(ws, { destination: { title, targetKg, note }, purpose, phase, ports: picked, answers }, today)
      if (await save(next)) onDone()
    } catch (e) { setError(e instanceof Error ? e.message : '저장하지 못했습니다.') }
  }

  return <form className={styles.planner} aria-label="항로 설계" onSubmit={event => { event.preventDefault(); if (step === 3) void submit(); else go((step + 1) as PlanStep) }}>
    <div className={styles.spread}>
      <ol className={styles.steps}>
        {steps.map((name, i) => <li key={name} aria-current={i === step ? 'step' : undefined} data-done={i < step}>
          <button type="button" onClick={() => go(i as PlanStep)}><b>{i + 1}</b>{name}</button>
        </li>)}
      </ol>
      <button type="button" className={styles.quiet} onClick={onDone}>닫기</button>
    </div>

    {step === 0 && <fieldset className={styles.planStep}>
      <legend>어디로 향하나요</legend>
      <p className={styles.muted}>체중 목표가 없어도 됩니다. 원하는 생활을 목적지로 적어 보세요.</p>
      <div className={styles.fields}>
        <label className={styles.field}><span>목적지</span><input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 가벼워진 일상" autoFocus /></label>
        <label className={styles.field}><span>목표 체중 kg (선택)</span><input inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)} placeholder="예: 90" /></label>
        <label className={styles.field}><span>목적지에서 하고 싶은 일 (선택)</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="예: 숨차지 않게 계단 오르기" /></label>
      </div>
      <label className={styles.field}><span>나침반 · 이 항해를 하는 이유 (선택)</span><textarea value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="예: 가벼운 몸으로 아이와 오래 뛰어놀기" /></label>
      <div className={styles.row} aria-label="이유 예시">
        {purposeIdeas.map(idea => <button key={idea} type="button" className={styles.chip} onClick={() => setPurpose(p => (p.includes(idea) ? p : [p.trim(), idea].filter(Boolean).join(', ')))}>+ {idea}</button>)}
      </div>
      <div className={styles.segments} role="radiogroup" aria-label="항해 방식">
        {(['cut', 'keep'] as Phase[]).map(p => <label key={p}><input type="radio" name="plan-phase" checked={phase === p} onChange={() => setPhase(p)} />{phaseLabels[p]}</label>)}
      </div>
      <p className={styles.meta}>목표 체중은 내가 정한 계획입니다. 건강상 제약이 있으면 의료진과 정한 범위를 따르세요.</p>
    </fieldset>}

    {step === 1 && <fieldset className={styles.planStep}>
      <legend>어느 기항지를 거쳐 갈까요</legend>
      <p className={styles.muted}>먼 목적지는 단계로 나누면 가까워집니다. 필요한 기항지만 고르세요. 기한은 없고 나중에 고치거나 보류할 수 있어요.</p>
      {ws.ports.length > 0 && <p className={styles.meta}>이미 항로에 있는 기항지 · {ws.ports.map(p => p.title).join(' → ')}</p>}
      {open.length === 0 && <p className={styles.notice}>제안된 기항지를 모두 항로에 올렸어요. 새 기항지는 항로 탭에서 직접 더할 수 있어요.</p>}
      <PaceGuide basis={basis} showKg={showKg} hasWeighted={picked.some(p => p.kind !== 'settle')} filled={picked.some(p => p.avgMin !== null || p.avgMax !== null)}
        manual={manualBase} onManual={setManualBase} onFill={fillHealthy} />
      <ul className={styles.chapters}>
        {open.map(c => {
          const d = drafts[c.key]
          const n = chapters.indexOf(c) + 1
          const planned = portOf(c, d)
          const from = previousOf(c.key)
          const to = planned.kind === 'below' ? planned.avgMax : planned.avgMin !== null && planned.avgMax !== null ? (planned.avgMin + planned.avgMax) / 2 : planned.avgMax ?? planned.avgMin
          const weeks = from !== null && to !== null && planned.kind !== 'keep' ? healthyWeeks(from, to) : null
          return <li key={c.key} data-on={d.on}>
            <label className={styles.chapterHead}>
              <input type="checkbox" checked={d.on} onChange={e => patch(c.key, { on: e.target.checked })} />
              <span><b>{String(n).padStart(2, '0')} {c.title}</b><small>{c.note}</small></span>
            </label>
            {d.on && <div className={styles.chapterBody}>
              <div className={styles.chapterFields}>
                {c.kind === 'settle' && <Num label="겪어 볼 기간" unit="일" aria={`${c.title} 겪어 볼 기간`} value={d.days} onChange={v => patch(c.key, { days: v })} />}
                {c.kind === 'below' && <Num label="도착 기준 체중 · 7일 평균이 이 값 이하" unit="kg" aria={`${c.title} 도착 기준 체중`} value={d.max} onChange={v => patch(c.key, { max: v })} />}
                {(c.kind === 'hold' || c.kind === 'keep') && <>
                  <Num label="머물 범위 · 가벼운 쪽" unit="kg" aria={`${c.title} 머물 범위 가벼운 쪽`} value={d.min} onChange={v => patch(c.key, { min: v })} />
                  <Num label="머물 범위 · 무거운 쪽" unit="kg" aria={`${c.title} 머물 범위 무거운 쪽`} value={d.max} onChange={v => patch(c.key, { max: v })} />
                  <Num label="범위 안에 머물 기간" unit="주" aria={`${c.title} 머물 기간`} value={d.weeks} onChange={v => patch(c.key, { weeks: v })} />
                </>}
              </div>
              <p className={styles.arrival}>{arrivalSentence(planned, showKg)}</p>
              {weeks && <p className={styles.meta}>{from === basis ? '지금' : '앞 기항지'}{showKg && to !== null ? `보다 ${(from! - to).toFixed(1)}kg 가벼운 곳` : '에서'} · 건강한 속도(주 0.5~1kg)로 약 {weeks.min === weeks.max ? weeks.min : `${weeks.min}~${weeks.max}`}주 거리</p>}
              {from !== null && to !== null && planned.kind !== 'keep' && to >= from && <p className={styles.meta}>{from === basis ? '지금 평균' : '앞 기항지'}보다 가볍지 않아요. 유지하려는 단계라면 괜찮아요.</p>}
            </div>}
          </li>
        })}
      </ul>
      {canSpread && <div className={styles.row}>
        <button type="button" className={styles.button} onClick={spread}>지금 평균에서 목적지까지 똑같이 나눠 채우기</button>
        <span className={styles.meta}>{showKg ? `지금 7일 평균 ${kg(avg!)} → 목표 ${kg(targetKg!)} · ` : ''}채운 뒤 고칠 수 있어요</span>
      </div>}
    </fieldset>}

    {step === 2 && <fieldset className={styles.planStep}>
      <legend>이 항로, 오래 갈 수 있을까요</legend>
      <p className={styles.muted}>점수는 없습니다. 답에 따라 계획을 가볍게 고칠 곳만 알려 드려요. 건너뛰어도 됩니다.</p>
      <ol className={styles.questions}>
        {questions.map(q => <li key={q.key}>
          <p id={`q-${q.key}`}>{q.text}</p>
          <div className={styles.segments} role="radiogroup" aria-labelledby={`q-${q.key}`}>
            {(['yes', 'unsure', 'no'] as Answer[]).map(a => <label key={a}><input type="radio" name={`q-${q.key}`} checked={answers[q.key] === a} onChange={() => setAnswers(s => ({ ...s, [q.key]: a }))} />{answerLabels[a]}</label>)}
          </div>
        </li>)}
      </ol>
      <Reading reading={reading} />
    </fieldset>}

    {step === 3 && <fieldset className={styles.planStep}>
      <legend>이렇게 항로를 그릴까요</legend>
      <dl className={styles.summary}>
        <div><dt>목적지</dt><dd>{title.trim()}{targetKg !== null ? ` · 목표 ${kg(targetKg)}` : ''}{note.trim() ? ` · ${note.trim()}` : ''}</dd></div>
        <div><dt>항해 방식</dt><dd>{phaseLabels[phase]}</dd></div>
        {purpose.trim() && <div><dt>나침반</dt><dd>{purpose.trim()}</dd></div>}
        <div><dt>새 기항지</dt><dd>{picked.length
          ? <ol>{picked.map(p => <li key={p.key}>{p.title}{describe(p)}</li>)}</ol>
          : '더하지 않음'}</dd></div>
        <div><dt>지속 가능성</dt><dd>{reading.state === 'unanswered' ? '건너뜀' : `${reading.title} · ${reading.answered}문항 답함`}</dd></div>
      </dl>
    </fieldset>}

    {error && <p className={styles.alert} role="alert">{error}</p>}
    <div className={styles.row}>
      {step > 0 && <button type="button" className={styles.button} onClick={() => go((step - 1) as PlanStep)}>이전</button>}
      <button type="submit" className={styles.primary} disabled={busy}>{step === 3 ? '항로 저장' : step === 2 && reading.state === 'unanswered' ? '건너뛰기' : '다음'}</button>
    </div>
  </form>
}

function describe(p: PlannedPort) {
  const c = criteriaOf(p)
  const parts = [c.minDays !== null ? `${c.minDays}일 항해` : '', rangeLabel(c) ? `7일 평균 ${rangeLabel(c)}` : '', c.holdWeeks !== null && rangeLabel(c) ? `${c.holdWeeks}주 유지` : '']
  const s = parts.filter(Boolean).join(' · ')
  return s ? ` — ${s}` : ''
}

export function Reading({ reading }: { reading: ReturnType<typeof readCheck> }) {
  if (reading.state === 'unanswered') return null
  return <div className={styles.reading} data-state={reading.state} aria-live="polite">
    <p><b>{reading.title}</b></p>
    {reading.tips.length > 0 && <ul>{reading.tips.map(t => <li key={t}>{t}</li>)}</ul>}
  </div>
}

function Num({ label, unit, aria, value, onChange }: { label: string; unit: string; aria: string; value: string; onChange: (v: string) => void }) {
  return <label className={styles.field}><span>{label}</span>
    <span className={styles.unitInput}><input inputMode="decimal" aria-label={aria} value={value} onChange={e => onChange(e.target.value)} /><i aria-hidden="true">{unit}</i></span>
  </label>
}

/** For someone who does not know what to write: what the numbers mean and what a healthy pace is. General guidance, not a prescription. */
function PaceGuide({ basis, showKg, hasWeighted, filled, manual, onManual, onFill }: {
  basis: number | null; showKg: boolean; hasWeighted: boolean; filled: boolean; manual: string; onManual: (v: string) => void; onFill: () => void
}) {
  const [startOpen] = useState(!filled)
  if (!hasWeighted) return null
  const pct = (share: number) => (basis !== null && showKg ? ` (지금 ${kg(basis)}이면 약 ${(basis * share).toFixed(1)}kg)` : '')
  return <details className={styles.guideBox} open={startOpen}>
    <summary>숫자를 무엇으로 적을지 모르겠다면</summary>
    <ul>
      <li><b>왜 7일 평균인가요?</b> 하루 체중은 물, 소금, 식사, 화장실에 따라 하루에도 1~2kg씩 오르내립니다. 그래서 항적은 하루 값이 아니라 최근 7일(그중 3일 이상 잰 날)의 평균으로 도착을 판단해요. 하루 늘어도 도착이 취소되지 않습니다.</li>
      <li><b>건강한 속도</b> 일반적으로 권하는 감량 속도는 일주일에 0.5~1kg, 지금 체중의 0.5~1% 정도입니다. 더 빠르면 근육이 줄고 다시 늘기 쉽다고 알려져 있어요.</li>
      <li><b>첫 목표의 크기</b> 처음에는 지금 체중의 5~10%를 3~6개월에 걸쳐 줄이는 것만으로도 혈압, 혈당 같은 건강 지표가 좋아진다고 알려져 있어요{basis !== null && showKg ? ` (지금 ${kg(basis)}이면 ${(basis * 0.05).toFixed(1)}~${(basis * 0.1).toFixed(1)}kg)` : ''}.</li>
      <li><b>기항지 사이 간격</b> 기항지 하나를 지금 체중의 약 3%{pct(0.03)}로 잡으면 건강한 속도로 한두 달 거리입니다.</li>
      <li><b>머물 범위</b> 가벼운 쪽과 무거운 쪽은 2kg 정도 폭이면 충분해요. 몸이 새 체중에 익숙해지도록 몇 주 머무는 단계입니다.</li>
    </ul>
    <p className={styles.meta}>위 내용은 일반적인 안내이며 처방이 아닙니다. 질환이 있거나 약을 먹고 있거나 임신·수유 중이면 의료진과 정한 기준을 먼저 따르세요.</p>
    <div className={styles.row}>
      {basis === null && <label className={styles.field}><span>지금 체중 (측정이 3일 쌓이기 전이라면)</span>
        <span className={styles.unitInput}><input inputMode="decimal" aria-label="지금 체중" value={manual} onChange={e => onManual(e.target.value)} /><i aria-hidden="true">kg</i></span>
      </label>}
      <button type="button" className={styles.button} disabled={basis === null} onClick={onFill}>건강한 속도로 채우기</button>
      <span className={styles.meta}>기항지마다 약 3%씩 · 목표 체중보다 가볍게는 채우지 않아요 · 채운 뒤 고칠 수 있어요</span>
    </div>
  </details>
}
