import type { Friend, Penpal } from '../../../supabase/functions/_shared/penpal.ts'
import Picture from './Picture'
import { dayLabel } from './workspace'
import styles from './stilla.module.css'

/** Every postcard so far, picture side up. */
export default function Album({ penpal, friend, read }: { penpal: Penpal; friend: Friend; read: (id: string) => void }) {
  if (!penpal.mail.length) return <p>아직 받은 엽서가 없어요.</p>
  return <section aria-label="받은 엽서">
    <h2 className={styles.say}>{friend.nameKo}에게서 받은 엽서 {penpal.mail.length}장</h2>
    <ul className={styles.album}>{[...penpal.mail].reverse().map(mail => <li key={mail.id}><button type="button" onClick={() => read(mail.id)}>
      <Picture scene={mail.scene} /><span>{dayLabel(mail.day)}{mail.reply && ', 답장함'}</span>
    </button></li>)}</ul>
  </section>
}
