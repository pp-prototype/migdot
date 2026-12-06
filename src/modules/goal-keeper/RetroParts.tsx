import { retroParts, retroSections, scoreBand, sectionScore, formatScore } from './retro'
import styles from './goal-keeper.module.css'

/** Five squares filled up to the score, rounded to the nearest half; the band sets the ink. */
export function ScoreDots({ value }: { value: number | null }) {
  const filled = value === null ? 0 : Math.round(value * 2) / 2
  return <span className={styles.scoreDots} data-band={value === null ? undefined : scoreBand(value)} role="img" aria-label={value === null ? '답 없음' : `5점 중 ${formatScore(value)}점`}>
    {[1, 2, 3, 4, 5].map(i => <span key={i} data-fill={filled >= i ? 'full' : filled >= i - 0.5 ? 'half' : undefined} />)}
  </span>
}

/** Both parts at a glance: score dots per area and the change since the last retrospective. */
export function RetroSummary({ scores, previous }: { scores: Record<string, number>; previous: Record<string, number> | null }) {
  return <div className={styles.retroSummary}>
    {(['self', 'goal'] as const).map(part => <table key={part}>
      <caption>{retroParts[part].title}</caption>
      <tbody>{retroSections.filter(s => s.part === part).map(s => {
        const now = sectionScore(scores, s.id)
        const before = previous ? sectionScore(previous, s.id) : null
        const diff = now !== null && before !== null ? now - before : null
        return <tr key={s.id}>
          <th scope="row">{s.title}</th>
          <td><ScoreDots value={now} /></td>
          <td className={styles.summaryScore}>{formatScore(now)}</td>
          <td className={styles.muted}>{diff === null ? '' : Math.abs(diff) < 0.25 ? '±0' : `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(1)}`}</td>
        </tr>
      })}</tbody>
    </table>)}
  </div>
}

