import { useState, type FormEvent } from 'react'
import { levels, type Friend, type Level, type Profile } from '../../../supabase/functions/_shared/penpal.ts'
import { useAsking } from './asking'
import type { Ask, Commit } from './StillaPage'
import { langOf, type Workspace } from './workspace'
import styles from './stilla.module.css'

/** Before the first postcard: four short answers, three first greetings, one friend for good. */
export default function Friends({ workspace, busy, commit, ask }: { workspace: Workspace; busy: boolean; commit: Commit; ask: Ask }) {
  const { penpal } = workspace
  const [profile, setProfile] = useState<Profile>(() => penpal?.profile ?? { language: workspace.words.at(-1)?.language ?? '일본어', level: 'a2', reason: '', likes: '' })
  const [again, setAgain] = useState(false)
  const [chosen, setChosen] = useState<Friend | null>(null)
  const { writing, error, run } = useAsking()
  const candidates = again ? undefined : penpal?.candidates

  async function meet(event: FormEvent) {
    event.preventDefault()
    const answers: Profile = { ...profile, language: profile.language.trim(), reason: profile.reason.trim(), likes: profile.likes.trim() }
    if (!answers.language) return
    if (await run(() => ask<Friend[]>('stilla-friends', answers), found => commit(current => ({ ...current, penpal: { profile: answers, candidates: found, mail: [] } })))) {
      setAgain(false); setChosen(null); window.scrollTo(0, 0)
    }
  }
  const settle = (friend: Friend) => commit(current => ({ ...current, penpal: { profile: current.penpal!.profile, friend, mail: [] } }))

  if (candidates) return <section>
    <h2 className={styles.say}>세 사람이 첫인사를 보냈어요. 누구와 편지를 주고받을까요?</h2>
    <ul className={styles.hellos}>{candidates.map(friend => <li key={friend.name} data-chosen={chosen === friend || undefined}>
      <p className={styles.hand} lang={langOf(penpal!.profile.language)}>{friend.hello}</p>
      <h3>{friend.nameKo}, {friend.age}세</h3>
      <p>{friend.placeKo}. {friend.job}</p>
      {chosen === friend ? <>
        <p>한번 정하면 바꿀 수 없어요. 오래 이야기할 사람으로 골라 주세요.</p>
        <div className={styles.actions}><button type="button" className={styles.primary} disabled={busy} onClick={() => void settle(friend)}>이 사람으로 정하기</button><button type="button" disabled={busy} onClick={() => setChosen(null)}>더 생각하기</button></div>
      </> : <button type="button" aria-label={`${friend.nameKo} 고르기`} disabled={busy} onClick={() => setChosen(friend)}>고르기</button>}
    </li>)}</ul>
    <button type="button" disabled={busy} onClick={() => setAgain(true)}>답을 바꿔 다른 사람 만나기</button>
  </section>

  return <section className={styles.ask}>
    <h2 className={styles.say}>먼 곳의 친구가 내가 배운 말로 엽서를 보냅니다.</h2>
    <p>몇 가지만 알려 주면 세 사람이 첫인사를 보내요. 그중 한 사람을 고르면 그 사람이 계속 친구예요.</p>
    <form className={`${styles.panel} ${styles.form}`} onSubmit={meet}>
      <label>배우는 언어<input value={profile.language} onChange={event => setProfile({ ...profile, language: event.target.value })} maxLength={40} required disabled={writing} /></label>
      <label>지금 어느 정도 읽나요?<select value={profile.level} onChange={event => setProfile({ ...profile, level: event.target.value as Level })} disabled={writing}>
        {levels.map(level => <option key={level.id} value={level.id}>{level.label} ({level.hint})</option>)}</select></label>
      <label>왜 배우나요? (선택)<input value={profile.reason} onChange={event => setProfile({ ...profile, reason: event.target.value })} maxLength={300} placeholder="자막 없이 영화를 보고 싶어서" disabled={writing} /></label>
      <label>좋아하는 것 (선택)<input value={profile.likes} onChange={event => setProfile({ ...profile, likes: event.target.value })} maxLength={300} placeholder="기차 여행, 오래된 게임" disabled={writing} /></label>
      <p className={styles.quiet}>친구와 선생님은 AI입니다. 여기 적은 답, 담은 단어, 답장이 Anthropic에 전송되고 30일 동안 보관될 수 있어요. 이름과 이메일은 보내지 않습니다.</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} disabled={busy || writing || !profile.language.trim()}>{writing ? '세 사람이 인사를 쓰는 중…' : '첫인사 받기'}</button>
        {again && <button type="button" disabled={writing} onClick={() => setAgain(false)}>세 사람에게 돌아가기</button>}
      </div>
    </form>
  </section>
}
