# 렌즈 구조와 배포

사용 방법은 [렌즈 사용 안내](../../documentations/lens/overview.md), 정체와 원칙은 [서비스 카드](service-card.md), 설계는 `docs/superpowers/specs/2026-12-31-lens-design.md`에 있습니다.

## 구조

| 위치 | 하는 일 |
|---|---|
| `supabase/functions/_shared/lens.ts` | 타입과 모든 규칙(주기, 레벨, 짬, 누르기·깨기·되돌리기, 보드 구성, 멈춤·정체, 보드 검사, `[SYSTEM]` 문장). 순수 함수이고, 3단계의 알림도 이 파일을 쓴다 |
| `src/modules/lens/LensPage.tsx` | 불러오기·저장(revision 충돌 감지), 사진 서명, 라우트(`/lens`, `/lens/library`, `/lens/new`, `/lens/p/:id`, `/lens/p/:id/edit`) |
| `src/modules/lens/Board.tsx`, `Tiles.tsx` | 대시보드, 카드 보드, 토스트. 상태 계산은 `lens.ts`만 쓴다 |
| `src/modules/lens/Library.tsx`, `Editor.tsx` | 프로젝트 목록, 새 프로젝트, 카드 만들기·고치기 |
| `src/modules/lens/sprites.ts` | 도트 그림(코드로 그린 SVG), 유형별 색과 장면, 아이콘 키 |
| `src/modules/lens/samples.ts` | 로컬 미리보기 샘플(메이플, 일렉기타). 메모리에만 있다 |
| `src/modules/lens/storage.ts` | `lens_workspaces`, `lens-photos` 버킷 |

## 저장 구조

- `lens_workspaces`: 계정당 한 줄. `workspace`는 `{ version: 1, activeProject, projects: Project[] }`이다. check는 `version = 1`과 `projects` 배열만 본다. 삭제 권한은 없다.
- `activeProject`는 카드를 누르거나 깰 때, 새 프로젝트를 만들 때만 바뀐다. 탭으로 보기만 해서는 저장하지 않는다.
- 사진: 비공개 버킷 `lens-photos`, 경로 `<owner_id>/<uuid>.webp|jpg`, 300KB까지. 올리기 전에 `preparePhoto`로 긴 변 1280px까지 줄인다. 화면은 12시간짜리 서명 URL을 쓰고 만료 전에 다시 서명한다. 사진은 도트로 바꾸지 않는다.
- 오늘의 점: `lens_workspaces` 저장마다 `record_activity('lens')` 트리거가 그날을 남긴다.

## 배포 순서

1. 운영 DB의 SQL Editor에서 `supabase/migrations/202612310001_lens.sql`을 한 번 실행한다. 이미 실행했으면 다시 실행하지 않는다.
2. 접근 관리 화면에서 쓸 계정에 `lens` 모듈 권한을 준다(owner도 DB에서 활성화해야 열린다).
3. 프런트엔드를 배포한다.

## 테스트

- 규칙과 화면: `npx playwright test tests/lens.spec.ts` (규칙 19개, 보드·포착·만들기 UI 9개)
- DB 권한: `npm run test:access` (`supabase/tests/lens.sql`, `lens-photos.sql`, `lens-activity.sql`)
