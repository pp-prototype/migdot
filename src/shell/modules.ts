import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { TodayCardProps } from '../shared/today/today'

const ReportsPage = lazy(() => import('../modules/reports/ReportsPage'))
type AppShortcut = { id: string; accessId?: string; title: string; description: string; path: string; icon?: string
  /** Browser tab icon while the app is open; the shell restores the MIG DOT icon on leave. */
  favicon?: string }
type Module = AppShortcut & { access: 'restricted'; kind: 'records' | 'app'; component: LazyExoticComponent<ComponentType>
  /** Optional card for the main page's "today" board; it loads its own data (see shared/today). */
  today?: LazyExoticComponent<ComponentType<TodayCardProps>>
  /** Taken off the hub, launcher, catalog, today board and notices; the route and its data stay for direct links. */
  retired?: true }
export const modules: Module[] = [
  { access: 'restricted', kind: 'records', id: 'meetings', title: '회의록', description: '프로젝트 논의와 의사결정의 배경을 확인합니다.', path: '/meetings', component: ReportsPage },
  { access: 'restricted', kind: 'records', id: 'updates', title: '개발업데이트', description: '기능 변경과 개발 진행 내용을 확인합니다.', path: '/updates', component: ReportsPage },
  { access: 'restricted', kind: 'records', id: 'documentations', title: '문서', description: 'MIG DOT와 모듈 앱의 사용 방법을 확인합니다.', path: '/documentations', component: ReportsPage },
  { access: 'restricted', kind: 'app', id: 'post-it-learner', title: '포스트잇 러너', description: '하는 도중의 깨달음을 주제별 포스트잇으로 붙여 두고, 발자취를 다시 훑어보세요.', path: '/post-it-learner', icon: 'note', favicon: '/icons/post-it-learner.svg', component: lazy(() => import('../modules/post-it-learner/LearnerPage')) },
  { access: 'restricted', kind: 'app', id: 'execution-tracker', title: '익스큐셔너 · 실행 트래커', description: '마감을 적고 출근해, 시작을 선고받고 퇴근 때 판결받으세요.', path: '/execution-tracker', icon: 'checklist', favicon: '/executioner/favicon.png', component: lazy(() => import('../modules/execution-tracker/TrackerPage')), today: lazy(() => import('../modules/execution-tracker/TodayCard')) },
  { access: 'restricted', kind: 'app', retired: true, id: 'habit-ninja', accessId: 'execution-tracker', title: 'Habit Ninja', description: '작은 루틴을 실천할 때마다 닌자와 함께 한 걸음 나아가세요.', path: '/habit-ninja', icon: 'target', favicon: '/icons/habit-ninja.svg', component: lazy(() => import('../modules/habit-ninja/HabitNinjaPage')), today: lazy(() => import('../modules/habit-ninja/TodayCard')) },
  { access: 'restricted', kind: 'app', id: 'meta-wallet', title: '메타 월렛', description: '월급을 생활비와 저축으로 나눠 주고, 한 주에 한 번 보고하면 교관이 차이를 짚고 다음 이체를 지시합니다.', path: '/meta-wallet', icon: 'wallet', favicon: '/icons/meta-wallet.svg', component: lazy(() => import('../modules/meta-wallet/WalletPage')), today: lazy(() => import('../modules/meta-wallet/TodayCard')) },
  { access: 'restricted', kind: 'app', retired: true, id: 'resolve-launch', title: '결심 출격 관제실', description: '내가 정한 조건을 확인하고 출격 여부를 결정하세요.', path: '/resolve-launch', icon: 'rocket', favicon: '/icons/resolve-launch.svg', component: lazy(() => import('../modules/resolve-launch/ResolveLaunchPage')) },
  { access: 'restricted', kind: 'app', id: 'stilla', title: '스틸라', description: '먼 곳의 친구가 내가 배운 말로 엽서를 보냅니다.', path: '/stilla', icon: 'stilla', favicon: '/icons/stilla.svg', component: lazy(() => import('../modules/stilla/StillaPage')), today: lazy(() => import('../modules/stilla/TodayCard')) },
  { access: 'restricted', kind: 'app', id: 'exp-essay', title: 'exp=essay', description: '플레이 메모를 모아 게임을 분석하고 위키 기획서를 작성하세요.', path: '/exp-essay', icon: 'gamepad', favicon: '/icons/exp-essay.svg', component: lazy(() => import('../modules/exp-essay/EssayPage')) },
  { access: 'restricted', kind: 'app', id: 'wear-and-out', title: '웨어 앤 아웃', description: '내 옷을 조합하고 오늘 입은 착장을 기록하세요.', path: '/wear-and-out', icon: 'shirt', favicon: '/icons/wear-and-out.svg', component: lazy(() => import('../modules/wear-and-out/WearPage')) },
  { access: 'restricted', kind: 'app', id: 'goal-keeper', title: '목표 설계실', description: '질문에 답할수록 설계도가 그려집니다. 할 수 있는 계획만 확정하고, 기한이 지나면 결과를 판정하세요.', path: '/goal-keeper', icon: 'stairs', favicon: '/icons/goal-keeper.svg', component: lazy(() => import('../modules/goal-keeper/StudioPage')), today: lazy(() => import('../modules/goal-keeper/TodayCard')) },
  { access: 'restricted', kind: 'app', id: 'lens', title: '렌즈', description: '목표를 숙제와 업적 카드로 쪼개고, 누를 때마다 짬이, 깰 때마다 레벨이 오릅니다.', path: '/lens', icon: 'trophy', favicon: '/icons/lens.svg', component: lazy(() => import('../modules/lens/LensPage')) },
  { access: 'restricted', kind: 'app', id: 'galpi', title: '갈피', description: '갈까? 싶은 곳을 지도에 꽂아 두고, 맛·볼·놀 갈피로 함께 모아 보세요.', path: '/galpi', icon: 'bookmark', favicon: '/icons/galpi.svg', component: lazy(() => import('../modules/galpi/GalpiPage')) },
  { access: 'restricted', kind: 'app', id: 'rec-obs', title: 'REC-OBS', description: '게임별 방송 기록판을 고르고 Launch 한 번, 방송 중에도 같은 화면에서 고치세요.', path: '/rec-obs', icon: 'rec', favicon: '/icons/rec-obs.svg', component: lazy(() => import('../modules/rec-obs/RecObsPage')) },
  { access: 'restricted', kind: 'app', id: 'hangjeok', title: '1일 1극기', description: '교관이 끼니마다 남은 하루를 다시 짭니다. 어긋난 날도 그날 안에 되찾으세요.', path: '/hangjeok', icon: 'board', favicon: '/icons/hangjeok-64.png', component: lazy(() => import('../modules/hangjeok/HangjeokPage')), today: lazy(() => import('../modules/hangjeok/TodayCard')) },
  { access: 'restricted', kind: 'app', id: 'reverse-frame-diver', title: '리버스프레임 다이버', description: '시스템이 내는 질문에 답하며 제품을 한 프레임씩 분해하고, 답을 논문 같은 연구서로 쌓으세요.', path: '/reverse-frame-diver', icon: 'dive', favicon: '/icons/reverse-frame-diver.svg', component: lazy(() => import('../modules/reverse-frame-diver/DiverPage')) },
]

/** Apps still offered: not retired (see docs/meetings/2026-12-23-retire-habit-ninja-resolve-launch.md). */
export const liveApps = modules.filter(module => module.kind === 'app' && !module.retired)

export function availableApps(canAccess: (id: string) => boolean): AppShortcut[] {
  return liveApps.filter(module => canAccess(module.accessId ?? module.id))
}

/** Today cards the user can open, in the board's order: what to do now first, money, habits and health after. */
const todayOrder = ['execution-tracker', 'goal-keeper', 'meta-wallet', 'hangjeok', 'stilla']
export function todayCards(canAccess: (id: string) => boolean) {
  return modules
    .filter((module): module is Module & { today: NonNullable<Module['today']> } => !!module.today && !module.retired && canAccess(module.accessId ?? module.id))
    .sort((a, b) => todayOrder.indexOf(a.id) - todayOrder.indexOf(b.id))
    // Cards are narrow: keep the name before the subtitle ("익스큐셔너 · 실행 트래커" → "익스큐셔너").
    .map(({ id, title, icon, today }) => ({ id, title: title.split(' · ')[0], icon: icon ?? 'grid', Card: today }))
}
