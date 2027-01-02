import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { tierOf, TIER_NAMES, type LensWorkspace, type Project } from '../../../supabase/functions/_shared/lens.ts'
import type { Photos, Save } from './Dashboard'
import { detailPath, entriesOf, type Entry } from './records'
import { iconSrc } from './sprites'
import s from './profile.module.css'

type Props = { workspace: LensWorkspace; save: Save; photos: Photos; project?: Project }

function Portrait({ src }: { src?: string }) {
  return src ? <img className={s.avatar} src={src} alt="내 프로필 사진" /> :
    <svg className={s.avatar} viewBox="0 0 64 64" role="img" aria-label="기본 사용자 아이콘" shapeRendering="crispEdges">
      <path fill="#172746" d="M12 18h5v-6h9V7h16v5h6v6h5v24H12z"/>
      <path fill="#ffdaa6" d="M18 25h9v-6h5v6h14v14h-6v5H24v-5h-6z"/>
      <path fill="#172746" d="M24 29h4v6h-4zm13 0h4v6h-4z"/>
      <path fill="#62dfd1" d="M8 64V53h7v-6h34v6h7v11z"/>
      <path fill="#ffd05f" d="M20 43h24v7H33v6h-7v-6h-6z"/>
    </svg>
}

function ProfileEditor({ workspace, save, photos }: Props) {
  const { profile } = workspace
  const [name, setName] = useState('')
  const [file, setFile] = useState<File>()
  const [remove, setRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const photo = profile?.photo && photos.url(profile.photo)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    let uploaded: string | undefined
    try {
      if (file) uploaded = await photos.upload(file)
      const path = remove ? undefined : uploaded ?? profile?.photo
      let applied = false
      const saved = await save(w => {
        if (w.profile !== profile) return w
        applied = true
        return { ...w, profile: { name: name.trim(), photo: path } }
      })
      if (!saved || !applied) {
        if (uploaded) photos.remove([uploaded])
        setError('저장하지 못했습니다. 창을 닫고 최신 프로필을 확인해 주세요.')
        return
      }
      if (profile?.photo && profile.photo !== path) photos.remove([profile.photo])
      dialog.current?.close()
    } catch {
      setError('사진을 올리지 못했습니다. 파일과 연결 상태를 확인해 주세요.')
    } finally { setBusy(false) }
  }

  return <>
    <button className={s.edit} type="button" aria-label="프로필 편집" onClick={() => {
      setName(profile?.name ?? '')
      setError('')
      setRemove(false)
      dialog.current?.showModal()
    }}>
      <Portrait src={photo} />
      <span><strong>{profile?.name || '내 프로필'}</strong><small>{profile?.photo ? '프로필 편집' : '사진 올리기'}</small></span>
    </button>
    <dialog className={s.dialog} ref={dialog} aria-labelledby="profile-heading"
      onCancel={e => { if (busy) e.preventDefault() }} onClose={() => { setFile(undefined); setPreview('') }}>
      <form onSubmit={e => { e.preventDefault(); void submit() }}>
        <h2 id="profile-heading">프로필 편집</h2>
        <p>모든 렌즈 프로젝트에서 함께 사용합니다. 공유 카드에는 자동으로 들어가지 않습니다.</p>
        <fieldset disabled={busy}>
          <Portrait src={remove ? undefined : file ? preview : photo} />
          <label className={s.picker}>프로필 사진 올리기<input type="file" accept="image/*" onChange={e => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) { setRemove(false); setFile(picked); setPreview(URL.createObjectURL(picked)) }
          }} /></label>
          {!remove && (profile?.photo || file) && <button type="button" onClick={() => { setRemove(true); setFile(undefined) }}>사진 지우기</button>}
          <label className={s.name}>닉네임<input value={name} onChange={e => setName(e.target.value)} maxLength={24} placeholder="내 프로필" /></label>
          {error && <p role="alert">{error}</p>}
          <footer><button type="button" onClick={() => dialog.current?.close()}>취소</button>
            <button type="submit">{busy ? '저장 중' : '저장'}</button></footer>
        </fieldset>
      </form>
    </dialog>
  </>
}

function Highlight({ entry, photos, label }: { entry: Entry; photos: Photos; label: string }) {
  const { mission, project, clear } = entry
  const shot = project.captures.find(c => c.achievement === mission.id)
  const src = shot && photos.url(shot.path)
  return <Link className={s.highlight} to={detailPath(entry)}>
    <img alt="" src={src || iconSrc(mission.icon, mission.type)} data-photo={!!src} />
    <span><small>{label} · {project.subject}</small><strong>{mission.title}</strong><time>{clear.day}</time></span>
  </Link>
}

export function Profile(props: Props) {
  const { workspace, photos, project } = props
  const entries = workspace.projects.flatMap(entriesOf).sort((a, b) => b.clear.at.localeCompare(a.clear.at))
  const recent = entries.find(e => e.project === project) ?? entries[0]
  const featured = entries.find(e => e !== recent && e.mission.memory?.featured) ?? entries.find(e => e !== recent)
  return <section aria-label="내 성취" className={s.profile}>
    <div className={s.identity}>
      <ProfileEditor {...props} />
      <Link to="/lens/gallery" aria-label="전시실">전시실 ↗</Link>
    </div>
    <div className={s.stats}>
      <span>전체 업적 <b>{entries.length}개</b></span>
      <span>개인 최고 <b>{entries.filter(e => e.mission.memory?.best).length}개</b></span>
      <span>대표 업적 <b>{entries.filter(e => e.mission.memory?.featured).length}개</b></span>
    </div>
    {recent ? <Highlight label="최근 달성" entry={recent} photos={photos} /> : <p>미션을 완료하면 여기에 첫 업적이 표시됩니다.</p>}
    {featured && <Highlight label={featured.mission.memory?.featured ? '대표 업적' : '달성 기록'} entry={featured} photos={photos} />}
  </section>
}

export function ProjectShelf({ workspace, project, photos }: Required<Pick<Props, 'workspace' | 'project' | 'photos'>>) {
  const navigate = useNavigate()
  const projects = workspace.projects.filter(p => p.status !== 'closed' || p === project)
  return <section className={s.shelf}>
    <header><h2>내 게임과 프로젝트 <small>{projects.length}</small></h2>
      <nav className={s.links}>
        <Link to="/lens/explore">둘러보기</Link>
        <Link to="/lens/library" aria-label="프로젝트">전체 목록 · 관리 →</Link>
      </nav>
    </header>
    <div className={s.games} role="tablist" aria-label="프로젝트">
      {projects.map(p => {
        const mission = p.achievements.find(a => a.memory?.featured) ?? p.achievements[0]
        const src = p.photo && photos.url(p.photo)
        return <button key={p.id} role="tab" type="button" aria-selected={p === project} title={p.subject + ' · ' + p.goal}
          onClick={() => navigate('/lens/p/' + p.id)}>
          <img alt="" src={src || iconSrc(mission?.icon, mission?.type)} data-photo={!!src} />
          <span><strong>{p.subject}</strong><small>{p.goal}</small>
            <em>{p.showcase?.visible && '공개 중 · '}{p.status === 'paused' ? '보류 · ' : p.status === 'closed' ? '끝냄 · ' : ''}{TIER_NAMES[tierOf(p)] ?? '입문'} · {entriesOf(p).length}/{p.achievements.length} 완료</em>
          </span>
        </button>
      })}
    </div>
  </section>
}
