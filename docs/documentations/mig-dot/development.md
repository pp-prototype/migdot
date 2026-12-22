# MIG DOT 모듈과 문서 개발 안내

## 코드 구조

- `src/shell/`: 공통 레이아웃, 홈, 라우팅, 모듈 등록
- `src/modules/`: 기능 모듈의 UI·상태·비즈니스 로직
- `src/shared/`: 모듈 공통 서비스와 오류 경계
- `docs/`: Markdown 원본 문서
- `supabase/migrations/`: 데이터베이스 마이그레이션

## 모듈 추가

1. `src/modules/<모듈명>/`에 기본 export 페이지를 작성합니다.
2. `src/shell/modules.ts`에 고유 ID, 제목, 설명, 경로와 `lazy` import를 등록합니다. 기능 앱은 `kind: app`, 기록 페이지는 `kind: records`로 구분합니다. 홈 **오늘** 보드에 요약을 보이려면 `TodayCard.tsx`를 만들어 `today`에 `lazy`로 등록합니다(아래 '오늘 카드').
3. `docs/documentations/<모듈명>/`에 현재 제공 기능과 사용법을 작성합니다.
4. 주요 결정은 `docs/meetings/`, 변경 결과는 `docs/updates/`에 기록합니다.
5. `npm run check`로 검증합니다.

등록된 기능 앱은 홈의 내 앱, 앱 전환 시트, 하위 경로 라우트에, 기록 페이지는 홈의 만드는 기록과 앱 전환 시트에 반영되며 지연 로딩 및 오류 경계가 적용됩니다. 모듈끼리 내부 코드를 직접 참조하지 말고 공통 기능은 `shared/`로 추출합니다. Routine, Game, Finance는 설계 문서의 예시이며 아직 구현하지 않았습니다.

새 기능 앱은 `src/shell/appIntros.ts`에 소개(한 줄 소개, 이럴 때 좋은 점 3개, 시작 3단계, 함께 쓰는 앱, 사용 문서 경로)를 함께 적습니다. 소개가 없는 앱은 앱 둘러보기에 나오지 않습니다.

기능 앱은 셸의 헤더 없이 화면 전체에 그려지고, 왼쪽 아래에 앱 전환용 금색 점(44px)이 떠 있습니다. 앱의 고정 요소(떠 있는 버튼, 하단 막대)는 오른쪽 아래나 가운데에 두고 왼쪽 아래 모서리는 비워 둡니다. 앱의 바깥 여백을 바꿀 때는 지금처럼 `:global(.main-container):has(> .내클래스)`를 씁니다.

## 오늘 카드

- 카드는 `src/modules/<모듈명>/TodayCard.tsx`의 기본 export이고, 보드가 `{ id, title, icon }`을 넘깁니다. `shared/today/`의 `useTodayData`로 자기 데이터를 불러와 `TodayCardFrame`에 핵심 한 줄(`headline`), 보조 한 줄(`detail`), 행동 하나(`action`)를 넘깁니다.
- 요약 계산은 같은 폴더의 `today.ts`에 순수 함수로 둡니다. 앱 화면과 같은 계산을 써야 하면 화면 컴포넌트에서 함수로 빼서 함께 씁니다(예: 메타 월렛 `forecast.ts`).
- 카드는 읽기만 합니다. 저장은 앱 화면에서 합니다.
- 보드 순서는 `modules.ts`의 `todayOrder`가 정합니다. 카드마다 오류 경계가 있어 하나가 실패해도 메인과 다른 카드는 유지됩니다.

## 알림 추가

- 메인 알림은 종류마다 서버가 문구를 만들고 서비스 워커가 그대로 띄웁니다. 새 종류를 더하려면 다음을 함께 바꿉니다.
  1. 새 마이그레이션: `push_preferences`·`execution_push_deliveries`의 `kind` 제약과 `app_private.push_kinds()`(필요한 모듈, 기본 시각)
  2. `supabase/functions/_shared/today-push.ts`: `pushKinds`와 `noticeFor` 문구. 앱 계산을 다시 쓰면 `tests/today-push.spec.ts`에 앱 함수와 같은 결과인지 비교를 넣습니다.
  3. 필요한 데이터가 새로 있으면 `push_context`
  4. `src/shell/NotificationsPage.tsx`의 목록, 앱 아이콘이 새로 필요하면 `public/execution-reminders-sw.js`의 `noticeApps`
- 앱 아이콘(탭·알림·배지)은 `node scripts/app-icons.mjs`로 만듭니다. 새 앱은 스크립트의 `apps`에 글리프와 색을 넣고 `modules.ts`의 `favicon`에 `/icons/<앱>.svg`를 적습니다.

## 문서 작성

- 제목은 첫 번째 `#`에 한 번 작성하고, 목록에서 문서 자체를 식별할 수 있도록 앱명과 주제를 함께 적습니다. 예를 들어 **메타 월렛 생활비와 돈 계획 사용 안내**처럼 작성합니다.
- 회의록과 개발 업데이트의 날짜는 파일명과 본문 메타데이터에 둡니다. 본문에는 회의록의 **논의일**, 업데이트의 **변경일**과 **대상**을 적고 시간대를 표시합니다. 업데이트에는 확인할 수 있는 버전이나 기록 커밋을 남깁니다.
- 회의록은 배경, 검토, 결정과 근거, 보류·후속 작업 중심으로 씁니다. 제안과 확정된 결정은 구분합니다.
- 개발 업데이트는 변경 사항, 사용자에게 미치는 영향, 배포·데이터 적용 조건, 검증 결과와 알려진 제약을 기록합니다. 검증 범위와 실제 통과한 결과를 구분합니다.
- 공식 사용 문서는 `docs/documentations/<모듈명>/`에 두고 사용자 흐름, 설정, 저장, 문제 해결 중 해당하는 내용을 넣습니다. 과거 회의록과 업데이트는 당시 기록으로 유지하고, 현재 동작이 바뀌면 공식 사용 문서를 갱신합니다.
- 기존 문서의 제목을 바꿀 때는 파일 경로를 유지해 공유된 문서 URL이 계속 열리게 합니다. 회의록에서 개발 업데이트, 개발 업데이트에서 공식 사용 문서로 이어지는 링크를 필요한 곳에 둡니다.

## 모듈 접근 권한

모든 현재 모듈은 `access: restricted`이며 공통 접근 가드로 감쌉니다. 실제 권한은 DB의 `app_modules`와 `app_module_grants`를 기준으로 조회합니다. 새 모듈 추가 시 SQL 마이그레이션에 모듈 ID도 등록해야 합니다. owner도 DB에서 활성화한 모듈만 엽니다.

운영 DB에는 마이그레이션을 SQL Editor에서 직접 실행합니다. 이미 적용한 파일은 다시 실행하지 않고, 새 파일만 번호 순서대로 실행합니다. `create or replace function`만 담은 파일은 다시 실행해도 오류가 나지 않아 최신 함수를 조용히 예전 버전으로 덮어씁니다(2026-12-12 익스큐셔너 장애, `docs/updates/2026-12-12-executioner-workspace-restore.md`).

업무 데이터는 `can_access_module(모듈ID)`와 행 소유권을 함께 확인하는 RLS가 필요합니다. 프런트엔드 카드 숨김은 API 보호나 정적 소스 보호를 대체하지 않습니다. 권한을 `user_metadata`나 임의 localStorage 값으로 부여하지 않습니다.
