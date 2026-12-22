import { Link, NavLink } from 'react-router-dom'
import { kindLabel, statusLabel, type Status, type Target } from './model'
import { progressOf, type Progress } from './research'
import { inProgress, workProgressOf, type WorkProgress } from './works'
import { useDiver } from './store'
import { base } from './paths'
import styles from './diver.module.css'


/** Shape and word carry the status; colour only confirms it. */
export function StatusMark({ status }: { status: Status }) {
  return <span className={styles.status} data-status={status}><i aria-hidden="true" />{statusLabel[status]}</span>
}

export function ProgressLine({ progress, works }: { progress: Progress; works?: WorkProgress }) {
  const { answered, waiting, counts } = progress
  return <span className={styles.progressLine}>
    답 {answered}개 · 남은 질문 {waiting}개{works && ` · 작업 ${works.done}/${works.done + works.waiting + works.locked}`}
    <span className={styles.counts}> · 확인 {counts.confirmed} · 추론 {counts.inferred} · 미확인 {counts.unknown}</span>
  </span>
}

/** How far down the open questions go: answered over answered plus waiting. */
export function DepthGauge({ progress, label }: { progress: Progress; label: string }) {
  const total = progress.answered + progress.waiting
  const share = total ? progress.answered / total : 0
  return <div className={styles.gauge} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={progress.answered}>
    <span style={{ width: `${Math.round(share * 100)}%` }} />
  </div>
}

/** The target's name and the switch between its question card and its paper. */
export function TargetHeader({ target }: { target: Target }) {
  const { ws } = useDiver()
  const progress = progressOf(ws, target)
  const drafts = inProgress(ws, target)
  return <section className={styles.targetHead} aria-label="탐사 대상">
    <div>
      <p className={styles.kicker}>{kindLabel[target.kind]}{target.mine && ' · 내 제품'}{target.version && ` · ${target.version}`}</p>
      <h2>{target.name}</h2>
      <ProgressLine progress={progress} works={workProgressOf(ws, target)} />
      <DepthGauge progress={progress} label={`${target.name} 진행`} />
      {drafts.length > 0 && <p className={styles.drafts}>하던 작업 · {drafts.map((d, i) => <span key={d.id}>{i > 0 && ', '}<Link className={styles.textLink} to={`${base}/t/${target.id}?w=${d.id}`}>{d.title}</Link></span>)}</p>}
    </div>
    <nav className={styles.subTabs} aria-label={`${target.name} 화면`}>
      <NavLink to={`${base}/t/${target.id}`} end>오늘의 질문</NavLink>
      <NavLink to={`${base}/t/${target.id}/paper`}>연구서</NavLink>
    </nav>
  </section>
}

export function MissingTarget() {
  return <section className={styles.panel}>
    <p>이 탐사 대상을 찾을 수 없습니다. 지워졌거나 주소가 바뀌었습니다.</p>
    <Link className={styles.textLink} to={base}>탐사 대상 목록으로</Link>
  </section>
}
