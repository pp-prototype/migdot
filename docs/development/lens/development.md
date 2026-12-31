# 렌즈 구조와 배포

사용 방법은 [렌즈 사용 안내](../../documentations/lens/overview.md), 정체와 원칙은 [서비스 카드](service-card.md), 설계는 `docs/superpowers/specs/2026-12-31-lens-season-design.md`에 있습니다.

## 구조

| 위치 | 하는 일 |
|---|---|
| `supabase/functions/_shared/lens.ts` | 타입과 모든 규칙(주기, 점수, 관문, 티어, 시즌 예상, 주간 숙제, 누적 횟수, 누르기·깨기·되돌리기, 보드 구성, 멈춤·정체, 보드 검사, `[SYSTEM]` 문장). 순수 함수이고, 3단계의 알림도 이 파일을 쓴다 |
| `src/modules/lens/LensPage.tsx` | 불러오기·저장(revision 충돌 감지), 사진 서명, 라우트(`/lens`, `/lens/library`, `/lens/new`, `/lens/p/:id`, `/lens/p/:id/edit`) |
| `src/modules/lens/Dashboard.tsx`, `Missions.tsx` | 시즌 대시보드, 미션, 사다리, 보상, 토스트. 상태 계산은 `lens.ts`만 쓴다 |
| `src/modules/lens/Library.tsx`, `Editor.tsx` | 프로젝트 목록, 미션·숙제·티어 편집 |
| `src/modules/lens/sprites.ts` | 도트 그림(코드로 그린 SVG), 유형별 색과 장면, 아이콘 키 |
| `src/modules/lens/samples.ts` | 로컬 미리보기 샘플(거상, 일렉기타). 메모리에만 있다 |
| `src/modules/lens/storage.ts` | `lens_workspaces`, `lens-photos` 버킷 |
| `src/modules/lens/Intake.tsx` | 의뢰서 복사, 회신 검토, 시간별 미리보기와 실행 |
| `supabase/functions/_shared/lens-answer.ts` | 의뢰서 작성, 마크다운 정리, 회신 해석, 시즌 생성 |
| `scripts/lens-emblems.mjs` | `node scripts/lens-emblems.mjs`로 문양 10개를 다시 생성 |

## 저장 구조

시즌 전환에 추가 마이그레이션은 없다. 버전 1 프로젝트에 선택 필드 `season`, `tiers`, `photo`, `analysis`를, 업적에 `points`를 더한다. 분석에는 의뢰서와 답변 원문, 생성 시각이 들어간다. 직접 AI를 호출하지 않는다. 사진 경로는 미션 사진과 함께 서명한다.

티어의 선택 필드 `outcome`은 도달 상태, `required`는 필수 업적 ID 목록이다. 기존 `gate`와 합쳐 중복을 제거하고 모두 완료해야 해당 점수 문턱을 통과한다. 예전 프로젝트는 저장된 조건을 유지한다. 기존 업적은 보상 단계에 따라 1,000점, 3,000점, 8,000점으로 환산한다. 티어 표가 없으면 총점으로 문턱을 계산한다. 티어를 직접 저장하면 문턱이 고정된다.


- `lens_workspaces`: 계정당 한 줄. `workspace`는 `{ version: 1, activeProject, projects: Project[] }`이다. check는 `version = 1`과 `projects` 배열만 본다. 삭제 권한은 없다.
- `activeProject`는 카드를 누르거나 깰 때, 새 프로젝트를 만들 때만 바뀐다. 탭으로 보기만 해서는 저장하지 않는다.
- 사진: 비공개 버킷 `lens-photos`, 경로 `<owner_id>/<uuid>.webp|jpg`, 300KB까지. 올리기 전에 `preparePhoto`로 긴 변 1280px까지 줄인다. 화면은 12시간짜리 서명 URL을 쓰고 만료 전에 다시 서명한다. 사진은 도트로 바꾸지 않는다.
- 오늘의 점: `lens_workspaces` 저장마다 `record_activity('lens')` 트리거가 그날을 남긴다.

## 배포 순서

1. 운영 DB의 SQL Editor에서 `supabase/migrations/202612310001_lens.sql`을 한 번 실행한다. 이미 실행했으면 다시 실행하지 않는다.
2. 접근 관리 화면에서 쓸 계정에 `lens` 모듈 권한을 준다(owner도 DB에서 활성화해야 열린다).
3. 프런트엔드를 배포한다.

## 테스트

- 규칙과 화면: `npx playwright test tests/lens.spec.ts` (시즌 규칙, 회신서, 대시보드, 만들기·편집, 클라우드)
- DB 권한: `npm run test:access` (`supabase/tests/lens.sql`, `lens-photos.sql`, `lens-activity.sql`)

## 진행 중인 프로젝트 보완

`/lens/p/:id/supplement`에서 `Supplement.tsx`가 보완 의뢰와 선택 적용을 담당한다. `supplement-plan.ts`는 기존 미션에 M번호, 새 미션에 N번호, 숙제에 C번호를 사용한다. 번호는 의뢰 시점의 목록에서만 유효하다. 저장할 때 신규 항목에 고유 ID를 부여하고 기존 미션의 후속 연결은 선행 목록에 추가한다.

중복 제목, 없는 참조, 순환, 이미 완료한 후속 미션은 적용을 차단한다. 원본 프로젝트가 바뀌면 최신 목록으로 재시작한다. 자동 사다리는 적용 직전 문턱으로 고정한다. 기존 분석 원문은 덮어쓰지 않으며 보완 의뢰와 회신의 원문은 별도로 저장하지 않는다.

## 성장 기록과 개인 전시실

- `/lens/p/:id/growth`에서 프로젝트별 비교 지표와 달성 이력을 보여 준다. 의뢰서의 선택 섹션인 성장 지표는 시작값을 제안하고 현재값은 사용자가 직접 적는다.
- `/lens/gallery`는 모든 프로젝트의 유효한 완료 기록을 모은다. 상세 경로는 `/lens/gallery/:pid/:aid`다. 완료를 취소하면 전시에서 제외하고 업적의 소감과 사진은 유지한다.
- 버전 1의 선택 필드 `Project.metrics`, `Achievement.memory`, `Clear.snapshot`을 사용한다. 과거 기록은 당시 수치를 추정하지 않는다. 같은 업적의 첫 번째 사진을 대표로 쓴다.
- `ShareCard.tsx`가 브라우저의 캔버스에서 PNG를 생성한다. 기기 공유에는 미리 본 파일 한 장만 전달한다. 전시실과 사진 저장소에 공개 권한을 추가하지 않는다.

## 회원 프로젝트 둘러보기

프런트엔드 배포 전에 기존 렌즈 DB에 `supabase/migrations/202612310002_lens_explore.sql`을 적용한다. `npm run test:access`가 `supabase/tests/lens-explore.sql`의 권한·공개 범위 검사를 실행한다.

- `/lens/explore`에서 로그인한 회원은 `lens_explore(search_text, skip_rows)`로 다른 회원의 공개본을 최신순으로 조회한다. 한 번에 12건을 표시하고 13번째 행으로 다음 페이지 유무를 판단한다.
- 작업공간은 기존 소유자 전용 정책을 유지한다. 읽기 함수는 호출자와 게시자 모두의 렌즈 접근 권한을 확인하고 `project.showcase.visible`이 참인 공개본에서 허용한 열만 반환한다. 소유자 ID, 프로젝트 ID, 원본 업적 객체와 사진 경로는 반환하지 않는다.
- 공개 시 미리보기 내용을 작업공간에 별도로 복사한다. 게시자의 자가 기록이며 점수나 별명은 검증되지 않는다. 프로젝트 변경이나 미션 삭제는 공개본을 자동으로 바꾸지 않는다. 공개 중단 시 공개본을 제거하고, 프로젝트를 삭제할 때 함께 제거한다.
