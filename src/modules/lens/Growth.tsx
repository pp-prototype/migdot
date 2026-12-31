import { useState } from 'react'
import { Link } from 'react-router-dom'
import { pointsOf, tierOf, TIER_NAMES, type GrowthMetric, type Project } from '../../../supabase/functions/_shared/lens.ts'
import type { Save } from './Dashboard'
import { daysSince, detailPath, entriesOf, updateRecord } from './records'
import s from './records.module.css'

export function Growth({ project, today, save }: { project: Project; today: string; save: Save }) {
  const [draft, setDraft] = useState<GrowthMetric[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const entries = entriesOf(project).sort((a, b) => b.clear.at.localeCompare(a.clear.at))
  const metrics = project.metrics ?? []
  const gates = new Set(project.tiers?.map(t => t.gate))
  const empty = { label: '', start: '', current: '' }
  async function submit() {
    if (!draft || busy) return
    setBusy(true)
    const ok = await updateRecord(save, project, { metrics: draft })
    setBusy(false)
    setFailed(!ok)
    if (ok) setDraft(null)
  }
  return <section className={s.page}>
    <header><div><small>{project.goal}</small><h1>성장 기록</h1></div>
      <nav><Link to={'/lens/p/' + project.id}>대시보드</Link><Link to="/lens/gallery">전시실</Link></nav>
    </header>
    <div className={s.banner}>
      <small>시작한 지 {daysSince(project, today)}일 · 현재 {TIER_NAMES[tierOf(project)] ?? '입문'}</small>
      <h2>{entries.length ? entries[0].mission.title : '첫 미션을 완료해 보세요'}</h2>
      <div className={s.stats}>
        <span>완료 미션 <b>{entries.length}개</b></span><span>누적 숙제 <b>{project.presses.length}회</b></span>
        <span>관문 돌파 <b>{entries.filter(e => gates.has(e.mission.id)).length}개</b></span>
        <span>획득 점수 <b>{pointsOf(project).toLocaleString('ko-KR')}점</b></span>
      </div>
    </div>
    <div className={s.split}>
      <section className={s.panel}>
        <header><h2>시작과 지금</h2>
          {!draft && <button onClick={() => setDraft(metrics.length ? metrics : [empty])}>비교 항목 편집</button>}
        </header>
        {draft ? <fieldset disabled={busy}>
          {draft.map((m, i) => <div key={i} className={s.metricEdit}>
            {(['label', 'start', 'current'] as const).map((key, j) => <label key={key}>
              {['항목', '시작', '현재'][j]}<input value={m[key]} placeholder={['예: 연주 속도', '60 BPM', '95 BPM'][j]}
                onChange={e => setDraft(draft.map((row, k) => k === i ? { ...row, [key]: e.target.value } : row))} />
            </label>)}
            <button aria-label={(m.label || '항목') + ' 삭제'} onClick={() => setDraft(draft.filter((_, k) => k !== i))}>×</button>
          </div>)}
          <nav><button onClick={() => setDraft([...draft, empty])}>항목 추가</button>
            <button onClick={() => { setDraft(null); setFailed(false) }}>취소</button>
            <button className={s.primary} disabled={draft.some(m => !m.label.trim())} onClick={submit}>저장</button></nav>
          {failed && <p role="alert">저장되지 않았습니다. 최신 값을 확인해 주세요.</p>}
        </fieldset> : metrics.length ? <table>
          <thead><tr><th>비교 항목</th><th>시작</th><th>현재</th></tr></thead>
          <tbody>{metrics.map((m, i) => <tr key={i}><th>{m.label}</th><td>{m.start || '미기록'}</td><td>{m.current || '미기록'}</td></tr>)}</tbody>
        </table> : <p>레벨이나 연주 속도처럼 직접 비교하고 싶은 항목을 추가하세요.</p>}
      </section>
      <section className={s.panel}>
        <h2>새롭게 할 수 있게 된 것</h2>
        {!entries.some(e => e.mission.unlock) && <p>완료한 미션에 적어 둔 변화가 여기에 쌓입니다.</p>}
        {entries.filter(e => e.mission.unlock).map(e => <Link className={s.event} key={e.mission.id} to={detailPath(e)}>
          <small>{e.clear.day} · {e.mission.title}</small><strong>{e.mission.unlock}</strong>
        </Link>)}
      </section>
    </div>
    <section className={s.panel}><h2>달성 기록</h2>
      {entries.map(e => <Link className={s.event} key={e.mission.id} to={detailPath(e)}>
        <small>{e.clear.day} · 시작 후 {daysSince(project, e.clear.day)}일째 {e.clear.snapshot && ' · ' + e.clear.snapshot.tier}</small>
        <strong>{e.mission.title}</strong>
      </Link>)}
    </section>
  </section>
}
