import { Link } from 'react-router-dom'
import { pointsOf, tierOf, tiersOf, type LensWorkspace } from '../../../supabase/functions/_shared/lens.ts'
import s from './lens.module.css'
import { iconSrc } from './sprites'

const statusLabel = { active: '진행 중', paused: '보류', closed: '끝냄' } as const

export function Library({ workspace }: { workspace: LensWorkspace }) {
  return <section aria-labelledby="lens-library">
    <div className={s.pageHead}>
      <h1 id="lens-library">프로젝트</h1>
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
                <span>{p.subject}, {statusLabel[p.status]}</span>
                <span className={s.libraryLevel}>{tierOf(p) >= 0 ? tiersOf(p)[tierOf(p)].name : '입문'} · {pointsOf(p).toLocaleString('ko-KR')}점</span>
              </span>
            </Link>
          </li>
        })}
      </ul>}
  </section>
}
