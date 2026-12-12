import { LIMITS, type Visit } from './model'
import ReviewForm, { ReviewList } from './ReviewForm'
import ReviewPhotos from './ReviewPhotos'
import { VisitCompanions } from './Companions'
import { useGalpi } from './store'
import styles from './galpi.module.css'

/** Everyone's rating, review and photos for one visit, with my own editable. */
export default function VisitReview({ visit, label }: { visit: Visit; label: string }) {
  const { backend, current, data, reload } = useGalpi()
  const reviews = data.reviews.filter(review => review.visitId === visit.id)
  const mine = reviews.find(review => review.authorId === backend.userId)
  const others = reviews.filter(review => review.authorId !== backend.userId)
  return <div className={styles.visitReview}>
    <VisitCompanions visit={visit} label={label} />
    <ReviewList reviews={others} members={data.members}
      extra={review => review.id ? <ReviewPhotos reviewId={review.id} label={label} editable={false} /> : null} />
    <ReviewForm label={label} mine={mine} maxLength={LIMITS.review}
      onSave={async (rating, body) => { await backend.saveReview(current.id, visit.id, rating, body); await reload() }}
      onDelete={async () => { await backend.deleteReview(visit.id); await reload() }} />
    {mine ? <ReviewPhotos reviewId={mine.id} label={label} editable />
      : <p className={styles.muted}>후기를 남기면 사진을 올릴 수 있어요</p>}
  </div>
}
