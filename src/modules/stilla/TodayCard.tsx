import { useState } from 'react'
import { seoulDay } from '../../../supabase/functions/_shared/penpal.ts'
import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { sampleWorkspace } from './samples'
import { stillaView } from './today'
import { loadWorkspace } from './workspace'

export default function StillaTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const [now] = useState(Date.now)
  const result = useTodayData(() => (preview ? Promise.resolve(sampleWorkspace('new', now)) : loadWorkspace(owner).then(snapshot => snapshot.workspace)))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, workspace => stillaView(workspace, seoulDay(now)))} />
}
