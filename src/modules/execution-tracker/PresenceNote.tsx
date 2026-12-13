import ActionButton from './ActionButton'

/** Under the active task: why its clock is held, and the switch for away detection. */
export default function PresenceNote({ held, away, supported, askable, ask, className }: {
  held: boolean; away: boolean | null; supported: boolean; askable: boolean; ask: () => void; className?: string
}) {
  const reason = !held ? null
    : away ? '자리를 비워 시간이 멈췄습니다. 돌아오면 다시 흐릅니다.'
    : supported ? '집행 창이 닫혀 시간이 멈췄습니다. 집행 창을 열면 다시 흐릅니다.'
    : '이 화면을 벗어나 시간이 멈췄습니다. 돌아오면 다시 흐릅니다.'
  if (!reason && !askable) return null
  return <>
    {reason && <p className={className} role="status">{reason}</p>}
    {askable && <ActionButton icon="bell" label="자리 비움 감지 켜기" visibleLabel="자리 비움 감지 켜기" onClick={ask} />}
  </>
}
