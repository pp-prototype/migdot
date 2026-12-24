import { Link, NavLink, Navigate, useParams } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import Records from './Records'
import DutyDay from './DutyDay'
import { useDuty, useNow } from './useDuty'
import s from './duty.module.css'

export default function TrackerPage() {
  const { '*': subpath = '' } = useParams()
  if (subpath === 'reminders') return <Navigate replace to="/notifications" />
  return <Court subpath={subpath} />
}

function Court({ subpath }: { subpath: string }) {
  const { duty, skew, busy, failure, preview, load, change, resend } = useDuty()
  const now = useNow(skew)
  return <div className={s.court}>
    <header className={s.top}>
      <img src="/executioner/emblem.png" alt="" width={32} height={32} /><h1>익스큐셔너</h1>
      <nav aria-label="익스큐셔너 메뉴"><NavLink to="/execution-tracker" end>오늘</NavLink><NavLink to="/execution-tracker/records">기록</NavLink><NavLink to="/notifications">알림 설정</NavLink></nav>
    </header>
    {failure && <div className={s.failure} role="alert"><p>{failure.text}</p><div className={s.pair}>
      {failure.resend && <button type="button" className={s.dark} disabled={busy} onClick={() => void resend()}>다시 보내기</button>}
      <button type="button" className={s.dark} disabled={busy} onClick={() => void load()}>최신 기록 불러오기</button></div></div>}
    {!duty ? !failure && <p className={s.loading} role="status">집행장을 가져오는 중이다…</p>
      : subpath === 'records' ? <Records duty={duty} />
        : subpath ? <section className={s.loading}><h2>페이지를 찾을 수 없습니다</h2><Link to="/execution-tracker">오늘 화면으로 이동</Link></section>
          : <DutyDay duty={duty} now={now} busy={busy || !!failure?.resend} change={change} />}
    <footer className={s.foot}>
      {preview && <p className={s.trial}>예시 데이터로 체험 중. 새로고침하면 처음으로 돌아갑니다.</p>}
      <Link to="/apps/execution-tracker/guide">사용 안내<Icon name="arrow" /></Link>
    </footer>
  </div>
}
