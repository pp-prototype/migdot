import { useState } from 'react'
import { useAuth } from '../../shared/auth/context'
import { TodayCardFrame } from '../../shared/today/TodayCard'
import { frameState, useTodayData, type TodayCardProps } from '../../shared/today/today'
import { currentSeoulDay } from './format'
import { loadWallet, walletView } from './today'

export default function WalletTodayCard(props: TodayCardProps) {
  const owner = useAuth().user?.id ?? ''
  const [today] = useState(currentSeoulDay)
  const result = useTodayData(() => loadWallet(owner))
  return <TodayCardFrame {...props} state={frameState(result, w => walletView(w, today))} />
}
