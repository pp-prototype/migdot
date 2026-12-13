import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { loadExecutionWorkspace } from '../execution-tracker/today'
import { createPreview } from './preview'
import { habitView } from './today'

export default function HabitTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const result = useTodayData(() => (preview ? Promise.resolve(createPreview()) : loadExecutionWorkspace(owner)))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, habitView)} />
}
