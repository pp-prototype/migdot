import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import styles from './learner-shell.module.css'

export default function LearnerHeader({ root, inTopic = false }: { root: string; inTopic?: boolean }) {
  return <header className={styles.header}>
    <h1><span className={styles.logo} aria-hidden="true" />포스트잇 러너</h1>
    {inTopic && <Link className={styles.crumb} to={root}><Icon name="back" />학습 주제 목록</Link>}
  </header>
}
