import styles from './cloud.module.css'

/** "+3" on the corner of a post-it's first photo when more lie behind it. */
export default function PhotoCount({ count }: { count: number }) {
  return count > 1 ? <span className={styles.photoCount} role="img" aria-label={`사진 ${count}장`}>+{count - 1}</span> : null
}
