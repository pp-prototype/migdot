import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { executionSummary, executionView, loadExecutionWorkspace, previewExecutionSummary } from './today'

export default function ExecutionTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const result = useTodayData(() => (preview ? Promise.resolve(previewExecutionSummary()) : loadExecutionWorkspace(owner).then(w => executionSummary(w))))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, executionView)} />
}
