import { useMemo, useState, type FormEvent } from 'react'
import type { GalpiBackend } from './backend'
import { LEGACY_COUNT, LEGACY_SOURCE_URL, planLegacyImport } from './legacy'
import { FACET_LABEL, KIND_LABEL, LIMITS, type Facet } from './model'
import { useGalpi } from './store'
import styles from './galpi.module.css'

function useAction() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    setMessage('')
    try {
      await work()
      setFailed(false)
      setMessage(done)
      return true
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : '처리하지 못했어요')
      return false
    } finally {
      setBusy(false)
    }
  }
  const note = message ? <p className={failed ? styles.alert : styles.status} role={failed ? 'alert' : 'status'}>{message}</p> : null
  return { busy, run, note }
}

export function CreateSpaceForm({ backend, onCreated }: { backend: GalpiBackend; onCreated: (id: string) => Promise<void> | void }) {
  const [name, setName] = useState('우리 갈피')
  const [myName, setMyName] = useState('')
  const action = useAction()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !myName.trim()) return
    void action.run(async () => { await onCreated(await backend.createSpace(name.trim(), myName.trim())) }, '갈피를 만들었어요')
  }
  return <form className={styles.form} onSubmit={submit}>
    <label>갈피 이름<input value={name} onChange={event => setName(event.target.value)} maxLength={LIMITS.spaceName} required /></label>
    <label>이 갈피에서 쓸 내 이름<input value={myName} onChange={event => setMyName(event.target.value)} maxLength={LIMITS.displayName} placeholder="예: 곰찌" required /></label>
    <button type="submit" className={styles.primary} disabled={action.busy || !name.trim() || !myName.trim()}>갈피 만들기</button>
    {action.note}
  </form>
}

export default function SettingsView() {
  const { backend, spaces, current, data, reload, reloadSpaces, chooseSpace } = useGalpi()
  const owner = current.role === 'owner'
  const me = data.members.find(member => member.userId === backend.userId)

  return <div className={styles.settings}>
    <SpaceSection key={`space:${current.id}:${current.name}`} owner={owner} myName={me?.displayName ?? ''} />
    <section className={styles.settingsBlock} aria-labelledby="galpi-members">
      <h2 id="galpi-members">멤버</h2>
      <MemberList owner={owner} />
      {owner && <InviteForm />}
    </section>
    <TagSection />
    {owner && <ImportSection />}
    <section className={styles.settingsBlock} aria-labelledby="galpi-switch">
      <h2 id="galpi-switch">다른 갈피</h2>
      {spaces.length > 1 && <ul className={styles.spaceList}>
        {spaces.map(space => <li key={space.id}>
          <button type="button" aria-current={space.id === current.id} className={space.id === current.id ? styles.chipOn : styles.chip} onClick={() => chooseSpace(space.id)}>{space.name}</button>
        </li>)}
      </ul>}
      <details className={styles.details}>
        <summary>새 갈피 만들기</summary>
        <CreateSpaceForm backend={backend} onCreated={async id => { await reloadSpaces(); chooseSpace(id); await reload() }} />
      </details>
    </section>
  </div>
}

function SpaceSection({ owner, myName }: { owner: boolean; myName: string }) {
  const { backend, current, reload, reloadSpaces } = useGalpi()
  const [name, setName] = useState(current.name)
  const [mine, setMine] = useState(myName)
  const action = useAction()
  return <section className={styles.settingsBlock} aria-labelledby="galpi-space">
    <h2 id="galpi-space">{current.name}</h2>
    {owner && <form className={styles.inline} onSubmit={event => { event.preventDefault(); if (name.trim()) void action.run(async () => { await backend.renameSpace(current.id, name.trim()); await reloadSpaces() }, '갈피 이름을 바꿨어요') }}>
      <label>갈피 이름<input value={name} onChange={event => setName(event.target.value)} maxLength={LIMITS.spaceName} /></label>
      <button type="submit" className={styles.secondary} disabled={action.busy || !name.trim() || name.trim() === current.name}>바꾸기</button>
    </form>}
    <form className={styles.inline} onSubmit={event => { event.preventDefault(); if (mine.trim()) void action.run(async () => { await backend.renameMe(current.id, mine.trim()); await reload() }, '내 이름을 바꿨어요') }}>
      <label>여기서 쓰는 내 이름<input value={mine} onChange={event => setMine(event.target.value)} maxLength={LIMITS.displayName} /></label>
      <button type="submit" className={styles.secondary} disabled={action.busy || !mine.trim() || mine.trim() === myName}>바꾸기</button>
    </form>
    {action.note}
  </section>
}

function MemberList({ owner }: { owner: boolean }) {
  const { backend, current, data, reload, reloadSpaces } = useGalpi()
  const [armed, setArmed] = useState<string | null>(null)
  const action = useAction()
  const remove = (userId: string) => {
    if (armed !== userId) { setArmed(userId); return }
    const leaving = userId === backend.userId
    void action.run(async () => {
      await backend.removeMember(current.id, userId)
      setArmed(null)
      if (leaving) await reloadSpaces()
      else await reload()
    }, leaving ? '갈피에서 나왔어요' : '멤버를 내보냈어요')
  }
  return <>
    <ul className={styles.members}>
      {data.members.map(member => {
        const self = member.userId === backend.userId
        const removable = member.role === 'member' && (owner || self)
        return <li key={member.userId}>
          <span><strong>{member.displayName}</strong>{self && <small> (나)</small>}</span>
          <span className={styles.muted}>{member.role === 'owner' ? '만든 사람' : '멤버'}</span>
          {removable && <button type="button" className={armed === member.userId ? styles.danger : styles.linkButton} disabled={action.busy} onClick={() => remove(member.userId)}>
            {armed === member.userId ? '한 번 더 누르면 확정' : self ? '나가기' : '내보내기'}</button>}
        </li>
      })}
    </ul>
    {action.note}
  </>
}

function InviteForm() {
  const { backend, current, reload } = useGalpi()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const action = useAction()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!email.trim() || !name.trim()) return
    void action.run(async () => {
      await backend.invite(current.id, email.trim(), name.trim())
      setEmail('')
      setName('')
      await reload()
    }, '초대했어요 · 상대 화면에도 이 갈피가 나타나요')
  }
  return <form className={styles.form} onSubmit={submit} aria-label="멤버 초대">
    <h3>같이 쓸 사람 초대</h3>
    <p className={styles.muted}>상대가 MIG DOT에 가입해 있고, 권한 관리에서 갈피 권한을 받은 상태여야 해요</p>
    <label>상대의 MIG DOT 로그인 이메일<input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="off" required /></label>
    <label>이 갈피에서 부를 이름<input value={name} onChange={event => setName(event.target.value)} maxLength={LIMITS.displayName} placeholder="예: 남자친구" required /></label>
    <button type="submit" className={styles.primary} disabled={action.busy || !email.trim() || !name.trim()}>초대하기</button>
    {action.note}
  </form>
}

function TagSection() {
  const { backend, data, reload } = useGalpi()
  const [armed, setArmed] = useState<string | null>(null)
  const action = useAction()
  const usage = (tagId: string) => data.placeTags.filter(link => link.tagId === tagId).length
  const remove = (tagId: string) => {
    if (armed !== tagId) { setArmed(tagId); return }
    void action.run(async () => { await backend.deleteTag(tagId); setArmed(null); await reload() }, '태그를 지웠어요 · 장소는 그대로 있어요')
  }
  return <section className={styles.settingsBlock} aria-labelledby="galpi-tags">
    <h2 id="galpi-tags">태그</h2>
    <p className={styles.muted}>태그는 갈피 상세에서 만들고 붙여요. 여기서는 정리만 해요.</p>
    {(['category', 'person', 'custom'] as Facet[]).map(facet => {
      const tags = data.tags.filter(tag => tag.facet === facet)
      if (!tags.length) return null
      return <div key={facet} className={styles.tagGroup}>
        <h3>{FACET_LABEL[facet]}</h3>
        <ul className={styles.tagAdmin}>
          {tags.map(tag => <li key={tag.id}>
            <span>{tag.label}{tag.kind && <small> · {KIND_LABEL[tag.kind]}</small>} <small className={styles.muted}>{usage(tag.id)}곳</small></span>
            <button type="button" className={armed === tag.id ? styles.danger : styles.linkButton} disabled={action.busy} onClick={() => remove(tag.id)}>{armed === tag.id ? '한 번 더 누르면 삭제' : '삭제'}</button>
          </li>)}
        </ul>
      </div>
    })}
    {!data.tags.length && <p className={styles.muted}>아직 태그가 없어요</p>}
    {action.note}
  </section>
}

function ImportSection() {
  const { backend, current, data, reload } = useGalpi()
  const plan = useMemo(() => planLegacyImport(data.places, data.tags), [data.places, data.tags])
  const action = useAction()
  return <section className={styles.settingsBlock} aria-labelledby="galpi-import">
    <h2 id="galpi-import">맛집 도장깨기 가져오기</h2>
    <p className={styles.muted}>
      <a href={LEGACY_SOURCE_URL} target="_blank" rel="noreferrer">곰찌의 맛집 도장깨기</a>의 가게 {LEGACY_COUNT}곳을 맛갈피로 넣어요.
      짬뽕·국밥·돈까스는 카테고리 태그가 되고, 소개와 영업시간은 메모로 옮겨요. 방문 기록은 가져오지 않아요.
    </p>
    {plan.add.length
      ? <button type="button" className={styles.primary} disabled={action.busy}
        onClick={() => void action.run(async () => { await backend.importLegacy(current.id, plan, data.tags); await reload() }, `${plan.add.length}곳을 가져왔어요`)}>
        {plan.add.length}곳 가져오기{plan.skipped > 0 && ` (이미 있는 ${plan.skipped}곳은 건너뜀)`}</button>
      : !action.note && <p className={styles.status}>모두 가져왔어요</p>}
    {action.note}
  </section>
}
