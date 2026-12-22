import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { defaultPacks, packsFor } from './bank'
import { kindLabel, type TargetKind } from './model'
import { addTarget, nextCard, progressOf } from './research'
import { workProgressOf } from './works'
import { useDiver } from './store'
import { DepthGauge, ProgressLine } from './parts'
import { base } from './paths'
import styles from './diver.module.css'

const kinds: TargetKind[] = ['game', 'web', 'app']

export default function TargetsView() {
  const { ws } = useDiver()
  return <div className={styles.split}>
    <section className={styles.stack} aria-labelledby="targets-title">
      <div className={styles.heading}>
        <h2 id="targets-title">탐사 대상</h2>
        <p className={styles.muted}>질문은 시스템이 냅니다. 제품을 써 보면서 본 것만 답하세요.</p>
      </div>
      {ws.targets.length
        ? <ul className={styles.targets} aria-label="탐사 대상 목록">{ws.targets.map(target => {
          const progress = progressOf(ws, target)
          const next = nextCard(ws, target)
          return <li key={target.id} className={styles.targetCard}>
            <p className={styles.kicker}>{kindLabel[target.kind]}{target.mine && ' · 내 제품'}{target.version && ` · ${target.version}`}</p>
            <h3>{target.name}</h3>
            <ProgressLine progress={progress} works={workProgressOf(ws, target)} />
            <DepthGauge progress={progress} label={`${target.name} 진행`} />
            <p className={styles.nextAsk}>{next ? (next.kind === 'work' ? <>다음 작업 · {next.def.title}</> : <>다음 질문 · {next.q.ask}</>) : '지금 열린 질문과 작업을 모두 끝냈습니다.'}</p>
            <div className={styles.row}>
              <Link className={styles.primary} to={`${base}/t/${target.id}`}>{next ? '질문 받기' : '질문 보기'}</Link>
              <Link className={styles.button} to={`${base}/t/${target.id}/paper`}>연구서</Link>
            </div>
          </li>
        })}</ul>
        : <p className={styles.empty}>아직 탐사 대상이 없습니다. 오른쪽에서 연구할 제품을 하나 만들어 보세요.</p>}
    </section>
    <NewTarget />
  </div>
}

function NewTarget() {
  const { ws, today, save, busy } = useDiver()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<TargetKind>('game')
  const [version, setVersion] = useState('')
  const [mine, setMine] = useState(false)
  const [packs, setPacks] = useState<string[]>(defaultPacks('game'))
  const [problem, setProblem] = useState('')
  const offered = packsFor(kind)

  function pickKind(next: TargetKind) {
    setKind(next)
    setPacks(defaultPacks(next))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      const made = addTarget(ws, { name, kind, version, mine, packs }, today)
      setProblem('')
      if (await save(made.ws)) navigate(`${base}/t/${made.id}`)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : '만들지 못했습니다.')
    }
  }

  return <form className={styles.panel} onSubmit={submit} aria-labelledby="new-target-title">
    <h2 id="new-target-title">새 탐사 대상</h2>
    <label className={styles.field}>
      <span>제품 이름</span>
      <input value={name} onChange={e => setName(e.target.value)} placeholder="예: 쿠키런: 오븐브레이크" />
    </label>
    <fieldset className={styles.field}>
      <legend>종류</legend>
      <div className={styles.segmented}>{kinds.map(k => <label key={k}>
        <input type="radio" name="kind" checked={kind === k} onChange={() => pickKind(k)} />
        <span>{kindLabel[k]}</span>
      </label>)}</div>
    </fieldset>
    <label className={styles.field}>
      <span>써 본 버전 (선택)</span>
      <input value={version} onChange={e => setVersion(e.target.value)} placeholder="예: 2026-12 스토어 버전" />
    </label>
    <label className={styles.check}>
      <input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />
      <span>내가 만든 제품 (고칠 점을 찾는 관찰)</span>
    </label>
    <fieldset className={styles.field}>
      <legend>질문 묶음</legend>
      {offered.map(pack => <label key={pack.id} className={styles.check}>
        <input type="checkbox" checked={packs.includes(pack.id)} onChange={e => setPacks(e.target.checked ? [...packs, pack.id] : packs.filter(id => id !== pack.id))} />
        <span><b>{pack.title}</b> · 질문 {pack.questions.length}개<br /><small className={styles.muted}>{pack.about}</small></span>
      </label>)}
    </fieldset>
    {problem && <p className={styles.problem} role="alert">{problem}</p>}
    <button type="submit" className={styles.primary} disabled={busy}>탐사 시작</button>
  </form>
}
