import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../shared/auth/context'
import { Icon } from '../shared/Icon'
import {
  disablePush, enablePush, loadPushPreferences, pushEnabled, pushKey, pushSupport, registerPush, savePushPreference,
  type PushKind, type PushPreference,
} from '../shared/lib/push'

/** The daily notices (the Habit Ninja routine notice is retired). Defaults repeat app_private.push_kinds() in 202612240006_meta_wallet_report_push.sql. */
const notices: { kind: PushKind; module: string | null; icon: string; title: string; when: string; at: string }[] = [
  { kind: 'morning', module: null, icon: '/icons/mig-dot-128.png', title: '아침 오늘 요약', when: '남은 과업, 점검할 Objective, 남은 놀 돈을 한 번에', at: '08:00' },
  { kind: 'goal-review', module: 'goal-keeper', icon: '/icons/goal-keeper-128.png', title: '골. 키퍼 점심 점검', when: '오늘 점검할 Objective가 있을 때', at: '12:00' },
  { kind: 'tasks', module: 'execution-tracker', icon: '/executioner/icon-192.png', title: '익스큐셔너 봉인 전 마감', when: '출근한 날, 봉인하지 않은 마감이 남아 있을 때', at: '17:00' },
  { kind: 'wallet-report', module: 'meta-wallet', icon: '/icons/meta-wallet-128.png', title: '메타 월렛 주간 보고', when: '보고하는 요일에 아직 보고하지 않았을 때', at: '12:30' },
  { kind: 'wallet-payday', module: 'meta-wallet', icon: '/icons/meta-wallet-128.png', title: '메타 월렛 월급날', when: '월급날 아침, 통장별로 이체할 금액', at: '09:00' },
  { kind: 'postit-stall', module: 'post-it-learner', icon: '/icons/post-it-learner-128.png', title: '포스트잇 러너 멈춘 보드', when: '2주 동안 붙이지 않은 주제가 생겼을 때, 주제마다 한 번', at: '19:00' },
  { kind: 'drill-evening', module: 'hangjeok', icon: '/icons/hangjeok-128.png', title: '1일 1극기 저녁 바닥', when: '오늘 바닥이 아직 남아 있을 때', at: '20:00' },
  { kind: 'drill-return', module: 'hangjeok', icon: '/icons/hangjeok-128.png', title: '1일 1극기 복귀', when: '놓친 날이나 신고한 행사의 다음 날 아침', at: '08:00' },
]

const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const minutes = Array.from({ length: 12 }, (_, step) => String(step * 5).padStart(2, '0'))
const hourLabel = (hour: string) => `${Number(hour) < 12 ? '오전' : '오후'} ${Number(hour) % 12 || 12}시`

type DeviceState = 'loading' | 'install' | 'unsupported' | 'denied' | 'off' | 'on' | 'error'

const deviceMessage: Record<DeviceState, string> = {
  loading: '이 기기의 구독 상태를 확인하는 중입니다.',
  install: '홈 화면에 추가한 후 앱 아이콘으로 열어 주세요.',
  unsupported: '이 브라우저에서는 푸시 알림을 지원하지 않습니다.',
  denied: '기기나 브라우저의 알림 설정에서 이 앱의 알림을 허용해 주세요.',
  off: '이 기기의 알림이 꺼져 있습니다.',
  on: '이 기기에서 아래 알림을 받습니다.',
  error: '알림 상태를 확인하지 못했습니다. 화면을 새로고침해 주세요.',
}

function DeviceControls() {
  const auth = useAuth()
  const configured = auth.status === 'ready' && Boolean(pushKey)
  const support = configured ? pushSupport() : null
  const [device, setDevice] = useState<DeviceState>('loading')
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (support !== 'supported') return
    let active = true
    async function read() {
      try {
        const worker = await registerPush()
        const subscription = await worker.pushManager.getSubscription()
        const state = Notification.permission === 'denied' ? 'denied'
          : subscription && await pushEnabled(subscription) ? 'on' : 'off'
        if (active) { setRegistration(worker); setDevice(state) }
      } catch {
        if (active) setDevice('error')
      }
    }
    void read()
    return () => { active = false }
  }, [support, auth.user?.id])

  const state = support === 'install' || support === 'unsupported' ? support : device

  async function toggle() {
    if (!registration || busy || (state !== 'on' && state !== 'off')) return
    setBusy(true)
    setFailure('')
    try {
      if (state === 'on') {
        const subscription = await registration.pushManager.getSubscription()
        if (subscription) await disablePush(subscription)
        setDevice('off')
      } else {
        await enablePush(registration)
        setDevice('on')
      }
    } catch {
      if (Notification.permission === 'denied') setDevice('denied')
      else {
        try {
          const subscription = await registration.pushManager.getSubscription()
          setDevice(subscription && await pushEnabled(subscription) ? 'on' : 'off')
        } catch { setDevice('error') }
        setFailure('알림 설정을 변경하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.')
      }
    } finally {
      setBusy(false)
    }
  }

  const message = auth.status === 'preview' ? '체험 모드에서는 푸시 구독을 사용하지 않습니다.'
    : !configured ? '이 환경의 푸시 발송 설정이 아직 연결되지 않았습니다.'
    : deviceMessage[state]
  const label = busy ? '변경 중…' : state === 'on' ? '알림 끄기' : '알림 켜기'
  return <>
    <div className="notify-device-head">
      <div><h2 id="notify-device">이 기기의 푸시 알림</h2><p id="notify-device-status" role="status">{message}</p></div>
      <button type="button" className="notify-button" data-tone={state === 'on' ? undefined : 'primary'}
        disabled={!configured || busy || (state !== 'on' && state !== 'off')} aria-describedby="notify-device-status" onClick={() => void toggle()}>
        <Icon name="bell" /><span>{label}</span>
      </button>
    </div>
    {failure && <p className="notify-failure" role="alert">{failure}</p>}
  </>
}

function NoticeRow({ notice, value, editable, onChange }: { notice: typeof notices[number]; value: PushPreference; editable: boolean; onChange: (next: PushPreference) => void }) {
  const [hour, minute] = value.at.split(':')
  const id = `notice-${notice.kind}`
  return <li className="notify-row" data-off={value.enabled ? undefined : true}>
    <img className="notify-icon" src={notice.icon} alt="" width="40" height="40" />
    <div className="notify-copy">
      <h3 id={id}>{notice.title}</h3>
      <p>{notice.when}</p>
    </div>
    <div className="notify-controls">
      <span className="notify-time" role="group" aria-label={`${notice.title} 시각`}>
        <select aria-label={`${notice.title} 시`} value={hour} disabled={!editable} onChange={e => onChange({ ...value, at: `${e.target.value}:${minute}` })}>
          {hours.map(item => <option key={item} value={item}>{hourLabel(item)}</option>)}
        </select>
        <select aria-label={`${notice.title} 분`} value={minute} disabled={!editable} onChange={e => onChange({ ...value, at: `${hour}:${e.target.value}` })}>
          {minutes.map(item => <option key={item} value={item}>{item}분</option>)}
        </select>
      </span>
      <label className="notify-switch">
        <input type="checkbox" role="switch" aria-labelledby={id} checked={value.enabled} disabled={!editable} onChange={e => onChange({ ...value, enabled: e.target.checked })} />
        <span aria-hidden="true">{value.enabled ? '켜짐' : '꺼짐'}</span>
      </label>
    </div>
  </li>
}

/** Main-page notification settings: this device's subscription and each daily notice's on/off and time. */
export default function NotificationsPage() {
  const auth = useAuth()
  const preview = auth.status === 'preview'
  const shown = notices.filter(notice => !notice.module || auth.canAccess(notice.module))
  const [stored, setStored] = useState<Partial<Record<PushKind, PushPreference>> | null>(preview ? {} : null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState<PushKind | null>(null)
  const [status, setStatus] = useState('')
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (preview) return
    let active = true
    loadPushPreferences()
      .then(value => { if (active) setStored(value) })
      .catch(() => { if (active) setLoadFailed(true) })
    return () => { active = false }
  }, [preview, auth.user?.id])

  async function change(kind: PushKind, next: PushPreference) {
    if (!stored) return
    const before = stored
    setStored({ ...stored, [kind]: next })
    setSaving(kind)
    setStatus('')
    setFailure('')
    try {
      await savePushPreference(kind, next)
      setStatus('저장했어요.')
    } catch {
      setStored(before)
      setFailure('알림 설정을 저장하지 못했어요. 다시 시도해 주세요.')
    } finally {
      setSaving(null)
    }
  }

  return <section className="notify-page" aria-labelledby="notify-title">
    <nav className="breadcrumb" aria-label="위치"><Link to="/">메인</Link><span>/</span><span aria-current="page">알림</span></nav>
    <h1 id="notify-title" className="page-title">알림</h1>
    <p className="intro">오늘 할 일을 정한 시각에 이 기기로 알려 드려요. 시각은 한국 시간이고, 보낼 내용이 없는 날은 보내지 않아요.</p>

    <section className="notify-card" aria-labelledby="notify-device">
      <DeviceControls />
      <details className="notify-install">
        <summary>홈 화면에 추가하는 방법</summary>
        <ul>
          <li><strong>iPhone·iPad</strong>에서 Safari의 공유 메뉴를 열고 ‘홈 화면에 추가’를 선택하세요.</li>
          <li><strong>Android</strong>에서 Chrome 메뉴를 열고 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요.</li>
        </ul>
      </details>
    </section>

    <section className="notify-card" aria-labelledby="notify-schedule">
      <header className="notify-card-head">
        <h2 id="notify-schedule">알림 일정</h2>
        <span>매일 · 5분 단위</span>
      </header>
      {loadFailed ? <p className="notify-failure" role="alert">알림 설정을 불러오지 못했어요. 화면을 새로고침해 주세요.</p>
        : !stored ? <p className="notify-note" role="status">알림 설정을 불러오는 중…</p>
        : <ul className="notify-list">{shown.map(notice => <NoticeRow key={notice.kind} notice={notice}
          value={stored[notice.kind] ?? { enabled: true, at: notice.at }} editable={!preview && saving === null}
          onChange={next => void change(notice.kind, next)} />)}</ul>}
      {preview && <p className="notify-note">체험 모드에서는 기본 일정만 보여 주고 바꿀 수 없어요.</p>}
      <p className="notify-note" role="status">{status}</p>
      {failure && <p className="notify-failure" role="alert">{failure}</p>}
      {auth.canAccess('execution-tracker') && <p className="notify-note">집행 유예가 끝났을 때, 선고한 시간이 끝났을 때, 시작하지 않은 마감이 1시간 남았을 때는 익스큐셔너가 항상 불러요.</p>}
    </section>
  </section>
}
