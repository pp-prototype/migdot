import { useState } from 'react'
import { modeLabels, weekdayNames, type Mode } from './model'
import { ruleTemplates } from './log'
import { completeSetup } from './records'
import { useHangjeok } from './store'
import styles from './hangjeok.module.css'

type Draft = { title: string; modes: Mode[]; on: boolean }

/** 출항 준비: one rule and a review day are enough. Health details are all optional. */
export default function Onboarding() {
  const { ws, today, save, busy } = useHangjeok()
  const [purpose, setPurpose] = useState('')
  const [rules, setRules] = useState<Draft[]>(() => ruleTemplates.map(r => ({ ...r, on: true })))
  const [custom, setCustom] = useState('')
  const [reviewDay, setReviewDay] = useState(7)
  const [firstPort, setFirstPort] = useState('생활의 정착')
  const [constraints, setConstraints] = useState('')
  const [weightVisible, setWeightVisible] = useState(true)
  const [error, setError] = useState('')

  async function submit() {
    setError('')
    try {
      const picked = rules.filter(r => r.on).map(({ title, modes }) => ({ title, modes }))
      if (custom.trim()) picked.push({ title: custom, modes: ['cruise', 'anchor', 'port'] })
      await save(completeSetup(ws, { purpose, rules: picked, reviewDay, firstPort, constraints, weightVisible }, today))
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다.')
    }
  }

  const ruleCount = rules.filter(r => r.on).length + (custom.trim() ? 1 : 0)

  return <form className={styles.stack} aria-label="출항 준비" onSubmit={event => { event.preventDefault(); void submit() }}>
    <section className={styles.section} id="prep-rules" aria-labelledby="prep-rules-title">
      <div className={styles.sectionHead}><h2 id="prep-rules-title"><span className={styles.stepNo}>1</span>작은 약속 고르기</h2><span className={styles.meta}>필수 · 하나 이상 · 언제든 고칠 수 있어요</span></div>
      <p className={styles.muted}>매일 오늘 일지에서 지킴 · 일부 · 못 함으로 체크할 약속입니다. 예시를 그대로 써도 됩니다.</p>
      <ul className={styles.entries}>
        {rules.map((rule, i) => <li key={rule.title} className={styles.entry} style={{ gridTemplateColumns: '28px minmax(0, 1fr)' }}>
          <input type="checkbox" aria-label={rule.title} checked={rule.on} onChange={event => setRules(rules.map((r, j) => (j === i ? { ...r, on: event.target.checked } : r)))} style={{ width: 18, height: 18 }} />
          <div>
            <p className={styles.entryTitle}>{rule.title}</p>
            <p className={styles.meta}>{rule.modes.map(m => modeLabels[m]).join(' · ')}일에 적용</p>
          </div>
        </li>)}
      </ul>
      <label className={styles.field}><span>직접 적는 약속 (선택)</span><input value={custom} onChange={event => setCustom(event.target.value)} placeholder="예: 저녁 9시 이후에는 따뜻한 차" /></label>
    </section>

    <section className={styles.section} id="prep-review" aria-labelledby="prep-review-title">
      <div className={styles.sectionHead}><h2 id="prep-review-title"><span className={styles.stepNo}>2</span>항해 회의 요일 정하기</h2><span className={styles.meta}>필수 · 기본은 일요일</span></div>
      <label className={styles.field}><span>요일</span>
        <select value={reviewDay} onChange={event => setReviewDay(Number(event.target.value))}>
          {[1, 2, 3, 4, 5, 6, 7].map(d => <option key={d} value={d}>{weekdayNames[d]}</option>)}
        </select>
      </label>
      <p className={styles.meta}>체중 추세는 이 날에만 봅니다. 그 사이에는 다시 재지 않아도 됩니다.</p>
    </section>

    <section className={styles.section} id="prep-more" aria-labelledby="prep-more-title">
      <div className={styles.sectionHead}><h2 id="prep-more-title"><span className={styles.stepNo}>3</span>나침반과 첫 기항지</h2><span className={styles.meta}>선택 · 비워 두고 출항해도 돼요</span></div>
      <label className={styles.field}><span>나침반 · 이 항해를 하는 이유</span><textarea value={purpose} onChange={event => setPurpose(event.target.value)} placeholder="예: 가벼운 몸, 활력 있는 일상, 식사의 즐거움" /></label>
      <label className={styles.field}><span>첫 기항지 (14일 항해 후 도착 확인)</span><input value={firstPort} onChange={event => setFirstPort(event.target.value)} /></label>
      <label className={styles.field}><span>의료진과 정한 제한 (선택)</span><textarea value={constraints} onChange={event => setConstraints(event.target.value)} placeholder="예: 단백질은 진료 때 받은 기준을 따름" /></label>
      <p className={styles.meta}>항적은 의료 기준을 만들거나 추천하지 않습니다. 적은 내용은 내가 보는 메모로만 씁니다.</p>
      <label className={styles.check}><input type="checkbox" checked={!weightVisible} onChange={event => setWeightVisible(!event.target.checked)} />체중 수치 숨기기 (흐름만 보기)</label>
    </section>

    <div className={styles.launchBar} role="group" aria-label="출항 준비 상태">
      <ul>
        <li data-done={ruleCount > 0}><span aria-hidden="true">{ruleCount > 0 ? '✓' : '1'}</span>{ruleCount > 0 ? `약속 ${ruleCount}개` : '약속을 하나 이상 골라 주세요'}</li>
        <li data-done="true"><span aria-hidden="true">✓</span>항해 회의 {weekdayNames[reviewDay]}</li>
      </ul>
      {error && <p className={styles.alert} role="alert">{error}</p>}
      <button type="submit" className={styles.primary} disabled={busy || ruleCount === 0}>출항하고 대시보드 열기</button>
    </div>
  </form>
}
