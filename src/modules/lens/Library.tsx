import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { pointsOf, tierOf, tiersOf, type LensWorkspace, type Project } from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc } from './sprites'

const statusLabel = { active: '진행 중', paused: '보류', closed: '끝냄' } as const

export function Library({ workspace, onDelete }: { workspace: LensWorkspace; onDelete: (p: Project) => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<Project>()
  const [busy, setBusy] = useState(false)
  async function confirmDelete() {
    if (!target || busy) return
    setBusy(true)
    dialog.current?.close()
    try {
      await onDelete(target)
    } finally {
      setBusy(false)
    }
  }
  return <section aria-labelledby="lens-library">
    <div className={s.pageHead}>
      <h1 id="lens-library">프로젝트</h1>
      <Link className={s.secondary} to="/lens/explore">둘러보기</Link>
      <Link className={s.primary} to="/lens/new">새 프로젝트</Link>
    </div>
    {workspace.projects.length === 0
      ? <p className={s.empty}>아직 프로젝트가 없습니다. 새 프로젝트로 대상과 목표를 적어 보세요.</p>
      : <ul className={s.library}>
        {workspace.projects.map(p => {
          const hero = [...p.achievements].sort((a, b) => b.reward - a.reward)[0]
          return <li key={p.id}>
            <Link className={s.libraryCard} to={`/lens/p/${p.id}`}>
              <img src={iconSrc(hero?.icon, hero?.type)} alt="" />
              <span>
                <strong>{p.goal}</strong>
                <span>{p.subject}, {statusLabel[p.status]}{p.showcase?.visible && ' · 공개 중'}</span>
                <span className={s.libraryLevel}>{tierOf(p) >= 0 ? tiersOf(p)[tierOf(p)].name : '입문'} · {pointsOf(p).toLocaleString('ko-KR')}점</span>
              </span>
            </Link>
            <button type="button" className={s.deleteLink} aria-label={p.goal + ' 프로젝트 삭제'} disabled={busy}
              onClick={() => { setTarget(p); dialog.current?.showModal() }}>프로젝트 삭제</button>
          </li>
        })}
      </ul>}
    {busy && <p role="status">프로젝트를 삭제하고 있습니다.</p>}
    <dialog ref={dialog} className={s.deleteDialog} aria-labelledby="delete-title" aria-describedby="delete-info" onClose={() => setTarget(undefined)}>
      <h2 id="delete-title">프로젝트를 삭제할까요?</h2>
      <div id="delete-info">
        <strong>{target?.subject} · {target?.goal}</strong>
        <p>미션, 숙제, 완료 기록, 의뢰서와 회신서, 이 프로젝트에만 쓰인 사진을 함께 삭제합니다. 삭제 후에는 복구할 수 없습니다.</p>
      </div>
      <div className={s.formActions}>
        <button type="button" className={s.secondary} onClick={() => dialog.current?.close()}>취소</button>
        <button type="button" className={s.deleteConfirm} onClick={confirmDelete}>삭제</button>
      </div>
    </dialog>
  </section>
}
