import { useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { seoulToday } from './format'
import { sampleProgram } from './samples'
import { loadWallet } from './storage'
import { walletView } from './today'

export default function WalletTodayCard(props: TodayCardProps) {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const owner = auth.user?.id ?? ''
  const [today] = useState(seoulToday)
  // Wrapped: a wallet that was never opened is data too, not a load that is still running.
  const result = useTodayData(() => (preview ? Promise.resolve({ program: sampleProgram(today, 'rest') }) : loadWallet(owner)))
  return <TodayCardFrame {...props} preview={preview} state={frameState(result, ({ program }) => walletView(program, today))} />
}
