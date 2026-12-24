import { useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { drillDay } from './model'
import { sampleWorkspace } from './samples'
import { loadWorkspace } from './storage'
import { hangjeokView } from './training'

export default function HangjeokTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const [today] = useState(() => drillDay(Date.now()))
  const result = useTodayData(() => (preview ? Promise.resolve(sampleWorkspace(today)) : loadWorkspace(owner).then(snapshot => snapshot.workspace)))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, ws => hangjeokView(ws, today))} />
}
