import { pasteScreenshot } from './paste'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import type { LensWorkspace } from '../../../supabase/functions/_shared/lens.ts'
import type { Photos, Save } from './Dashboard'
import { daysSince, detailPath, entriesOf, tagsOf, updateRecord, type Entry } from './records'
import { iconSrc } from './sprites'
import { ShareCard } from './ShareCard'
import s from './records.module.css'

function Exhibit({ entry, photos }: { entry: Entry; photos: Photos }) {
  const { mission, project, clear } = entry
  const shot = project.captures.find(c => c.achievement === mission.id)
  const url = shot && photos.url(shot.path)
  return <Link to={detailPath(entry)} className={s.exhibit}>
    <div className={s.art}><img data-photo={!!url} alt="" src={url || iconSrc(mission.icon, mission.type)} />
      <span>{tagsOf(entry).join(' · ')}</span></div>
    <div><small>{project.subject} · {clear.day}</small><h3>{mission.title}</h3>
      {mission.memory?.note && <p>{mission.memory.note}</p>}</div>
  </Link>
}

type Props = { workspace: LensWorkspace; photos: Photos; save: Save; today: string }

export function Gallery({ workspace, photos, save, today }: Props) {
  const { pid, aid } = useParams()
  const [filter, setFilter] = useState('')
  const [view, setView] = useState('recent')
  const entries = workspace.projects.flatMap(entriesOf).sort((a, b) => b.clear.at.localeCompare(a.clear.at))
  if (pid && aid) {
    const entry = entries.find(e => e.project.id === pid && e.mission.id === aid)
    return entry ? <Detail key={detailPath(entry)} entry={entry} save={save} photos={photos} /> : <Navigate replace to="/lens/gallery" />
  }
  const featured = entries.filter(e => e.mission.memory?.featured)
  const visible = entries.filter(e => (!filter || e.project.id === filter)
    && (view !== 'year' || e.clear.day.slice(0, 4) === today.slice(0, 4))
    && (view !== 'best' || e.mission.memory?.best))
  if (view === 'long') visible.sort((a, b) => daysSince(b.project, b.clear.day) - daysSince(a.project, a.clear.day))
  const tile = (entry: Entry) => <Exhibit key={detailPath(entry)} entry={entry} photos={photos} />
  return <section className={s.page}>
    <header><div><small>나만 볼 수 있는 기록</small><h1>나의 전시실</h1></div>
      <nav><Link to="/lens">대시보드</Link><Link to="/lens/library">프로젝트</Link><Link to="/lens/explore">둘러보기</Link></nav>
    </header>
    <section className={s.banner} aria-label="대표 업적">
      <small>전체 업적 {entries.length}개 · 사진 {entries.reduce((n, e) => n + e.project.captures.filter(c => c.achievement === e.mission.id).length, 0)}장</small>
      <h2>대표 업적</h2>
      {featured.length ? <div className={s.grid}>{featured.map(tile)}</div> : <p>완료한 업적을 열고 가장 자랑스러운 순간을 골라 보세요.</p>}
    </section>
    <header><h2>달성한 업적 · {visible.length}</h2>
      <nav><select aria-label="프로젝트 필터" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">모든 프로젝트</option>
        {workspace.projects.map(p => <option key={p.id} value={p.id}>{p.goal}</option>)}
      </select>
      <select aria-label="업적 보기" value={view} onChange={e => setView(e.target.value)}>
        <option value="recent">최근 달성순</option><option value="year">올해의 성취</option>
        <option value="best">개인 최고</option><option value="long">시작부터 달성까지 긴 순</option>
      </select></nav>
    </header>
    {visible.length ? <div className={s.grid}>{visible.map(tile)}</div> : <p>여기에 표시할 업적이 없습니다.</p>}
  </section>
}

function Detail({ entry, photos, save }: { entry: Entry; photos: Photos; save: Save }) {
  const { project, mission, clear } = entry
  const [note, setNote] = useState(mission.memory?.note ?? '')
  const [featured, setFeatured] = useState(!!mission.memory?.featured)
  const [best, setBest] = useState(!!mission.memory?.best)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [showCard, setShowCard] = useState(false)
  const shots = project.captures.filter(c => c.achievement === mission.id)
  const [selected, setSelected] = useState('')
  const active = shots.find(c => c.path === selected) ?? shots[0]
  const photo = active && photos.url(active.path)
  const snap = clear.snapshot
  async function persist(changes: Parameters<typeof updateRecord>[2]) {
    const ok = await updateRecord(save, project, changes)
    setMessage(ok ? '저장했습니다.' : '저장하지 못했습니다. 최신 기록을 확인해 주세요.')
    return ok
  }
  async function storeMemory() {
    setBusy(true)
    await persist({ achievements: project.achievements.map(a => a.id === mission.id ? { ...a, memory: { note: note.trim(), featured, best } } : a) })
    setBusy(false)
  }
  async function addPhoto(file: File) {
    setBusy(true)
    try {
      const path = await photos.upload(file)
      const captures = [...project.captures, { achievement: mission.id, path, at: new Date().toISOString() }]
      if (await persist({ captures })) setSelected(path)
      else photos.remove([path])
    } catch {
      setMessage('사진을 저장하지 못했습니다. 파일과 연결 상태를 확인하세요.')
    } finally { setBusy(false) }
  }
  useEffect(() => {
    if (busy || showCard) return
    const paste = (event: ClipboardEvent) => pasteScreenshot(event, addPhoto)
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  })
  async function changePhoto(remove: boolean) {
    if (!active || (remove && !window.confirm('선택한 사진을 삭제할까요?'))) return
    setBusy(true)
    const rest = project.captures.filter(c => c !== active)
    if (await persist({ captures: remove ? rest : [active, ...rest] }) && remove) {
      photos.remove([active.path])
      setSelected('')
    }
    setBusy(false)
  }
  return <section className={s.page}>
    <header><div><small>{project.goal} · {tagsOf(entry).join(' · ')}</small><h1>{mission.title}</h1></div>
      <nav><Link to={'/lens/p/' + project.id + '/growth'}>성장 기록</Link><Link to="/lens/gallery">전시실</Link></nav>
    </header>
    <div className={s.split}>
      <section className={s.panel}>
        <div className={s.portrait}><img data-photo={!!photo} src={photo || iconSrc(mission.icon, mission.type)} alt={photo ? '선택한 인증사진' : ''} /></div>
        <fieldset disabled={busy}>
          <small>스크린샷 붙여넣기 · ⌘V 또는 Ctrl+V</small>
          <nav>{shots.map((c, i) => <button key={c.path} aria-pressed={c === active} onClick={() => setSelected(c.path)}>
            {i === 0 ? '대표 사진' : '사진 ' + (i + 1)}
          </button>)}</nav>
          <nav><label className={s.upload}>사진 추가<input type="file" accept="image/*" onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void addPhoto(file)
          }} /></label>
          {active && active !== shots[0] && <button onClick={() => changePhoto(false)}>대표 사진으로</button>}
          {active && <button onClick={() => changePhoto(true)}>사진 삭제</button>}</nav>
        </fieldset>
      </section>
      <section className={s.panel}>
        <small>{clear.day} 달성 · 프로젝트 시작 {daysSince(project, clear.day)}일째</small>
        {snap && <p>달성 당시 {snap.tier} · +{snap.points.toLocaleString('ko-KR')}점 · 누적 미션 {snap.missions}개 · 숙제 {snap.chores}회</p>}
        {mission.unlock && <><h2>새롭게 할 수 있게 된 것</h2><p>{mission.unlock}</p></>}
        <fieldset disabled={busy} onChange={() => setMessage('')}>
          <label>달성 소감<textarea rows={4} value={note} maxLength={1000} placeholder="그날 어떤 순간이 가장 기억에 남나요?" onChange={e => setNote(e.target.value)} /></label>
          <label><input type="checkbox" checked={featured} onChange={e => setFeatured(e.target.checked)} /> 대표 업적으로 전시</label>
          <label><input type="checkbox" checked={best} onChange={e => setBest(e.target.checked)} /> 개인 최고 기록</label>
          <nav><button className={s.primary} onClick={storeMemory}>기록 저장</button>
            <button aria-expanded={showCard} onClick={() => setShowCard(!showCard)}>{showCard ? '카드 닫기' : '기념 카드 만들기'}</button></nav>
        </fieldset>
        {message && <p role="status">{message}</p>}
      </section>
    </div>
    {showCard && <ShareCard key={active?.path} entry={entry} photo={photo} />}
  </section>
}
