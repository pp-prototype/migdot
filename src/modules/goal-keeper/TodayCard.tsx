import { useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { seoulToday } from './format'
import { sampleDesigns } from './samples'
import { loadStudio } from './storage'
import { studioView } from './today'

export default function StudioTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const [today] = useState(seoulToday)
  const result = useTodayData(() => (preview ? Promise.resolve(sampleDesigns(today, 'desk')) : loadStudio(owner).then(snapshot => snapshot.designs)))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, designs => studioView(designs, today))} />
}
