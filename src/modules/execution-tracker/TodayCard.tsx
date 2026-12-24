import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { dutyView, sampleDuty } from './shift'
import { loadDuty } from './today'

export default function ExecutionTodayCard(props: TodayCardProps) {
  const preview = useAuth().status === 'preview'
  const result = useTodayData(() => (preview ? Promise.resolve(sampleDuty()) : loadDuty()))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, d => dutyView(d))} />
}
