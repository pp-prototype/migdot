import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/context'
import CloudLearner from './CloudLearner'
import shell from './learner-shell.module.css'
import { cloudRecords, trialRecords } from './records'
import { sampleRecords } from './sample-data'

export default function LearnerPage() {
  const { status, user } = useAuth()
  const owner = user?.id
  const records = useMemo(() => owner ? cloudRecords(owner) : null, [owner])
  return <div className={shell.app}><div className={shell.content}>
    {status === 'preview' ? <DevelopmentLearner /> : records && <CloudLearner key={owner} records={records} />}
  </div></div>
}

/** Local preview: the real screens, on sample boards (/post-it-learner) or an empty one (/post-it-learner/try). */
function DevelopmentLearner() {
  const { '*': path = '' } = useParams()
  const [samples] = useState(() => trialRecords(sampleRecords()))
  const [empty] = useState(() => trialRecords())
  return path === 'try' || path.startsWith('try/')
    ? <CloudLearner records={empty} mode="trial" />
    : <CloudLearner records={samples} mode="sample" />
}
