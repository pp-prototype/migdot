# 메인 "오늘" 보드 구현 계획

- 논의일 2026-12-13 (Asia/Seoul)
- 상태 구현 완료, 마이그레이션 적용 완료(2026-12-13)
- 설계: [메인 "오늘" 보드와 모듈 연결 설계](2026-12-13-today-board-design.md)

> **2026-12-13 후속:** 골. 키퍼 → 익스큐셔너 연결(실행에 보내기, 7일 칸 자동 체크, `ports.ts` 규칙)은 출시 전에 폐기했다. 오늘 보드는 유지한다. 운영 DB는 `202612130003_drop_execution_task_sources.sql`로 되돌린다. → ["오늘" 푸시 알림과 앱 아이콘 설계](2026-12-13-today-push-design.md)

## 배경

설계가 승인됐다. 이 문서는 구현 순서와 파일 배치, 확인 방법을 정한다.

## 검토

- **익스큐셔너 저장 함수를 다시 정의하지 않는다.** 2026-12-12 장애는 `change_execution_workspace`를 통째로 다시 정의하는 파일을 재실행해서 생겼다. 출처를 붙여 과업을 만드는 일은 별도 함수 `send_execution_task`로 분리한다. 이 함수는 기존 함수와 같은 규칙을 따른다(권한, 오늘 마감 시 거절, 이벤트 기록, revision 증가). 큰 함수는 건드리지 않는다.
- **연결된 과업 상태 읽기.** `execution_tasks`는 본인 행 읽기 정책이 이미 있다. 그래서 골키퍼가 ID 목록으로 직접 조회한다. 새 함수는 필요 없다.
- **보내기 버튼과 입력 저장.** 한 줄을 고친 채로 버튼을 누르면 입력칸의 blur 저장과 보내기가 겹친다. 이때 늦게 끝난 저장이 앞의 내용을 덮을 수 있다. 버튼으로 초점이 옮겨 가는 blur는 저장하지 않고, 보내기 저장에 한 줄과 연결을 함께 담는다.
- **자동 체크 시점.** 메인 카드는 읽기만 한다. 반영은 골키퍼 화면이 열릴 때와 창에 다시 초점이 올 때 한다. 메인에서까지 쓰면 두 화면이 같은 workspace를 동시에 고칠 수 있다.
- **로컬 체험.** 메타 월렛은 로컬 체험에서 권한이 없으므로 카드도 없다. 익스큐셔너 `ports.ts`는 체험 중에는 메모리에만 과업을 담는다.

## 결정

1. `supabase/migrations/202612130002_execution_task_sources.sql`: 출처 세 열과 `send_execution_task(title, source)`. `supabase/tests/execution-sources.sql`로 확인하고 `npm run test:access`에 넣는다.
2. `src/modules/execution-tracker/ports.ts`: `executionPort(preview)`가 `sendTask`, `linkedTasks`를 돌려준다. 과업 카드에 출처를 표시한다.
3. `src/modules/goal-keeper/links.ts`: `addLink`, `linkFor`, `applyLinked`. 테스트를 먼저 쓴다.
4. 골키퍼 `PlanLine`에 보내기 버튼과 상태를 붙이고, `Keeper`에서 연결된 과업을 읽어 반영한다.
5. `src/shared/today/`: 카드 틀(`TodayCardFrame`)과 불러오기 훅(`useTodayData`)을 둔다. 모듈마다 `TodayCard.tsx`를 만들어 `modules.ts`의 `today`에 등록한다.
6. 메타 월렛의 `project()`와 관련 타입을 `forecast.ts`로 옮긴다. 화면과 카드가 함께 쓴다.
7. `src/shell/TodayBoard.tsx`를 메인 맨 위에 두고, 승인된 로그인 상태와 로컬 체험에서는 환영 영역을 줄인다.
8. 확인 순서: `npm run check`, `npm run test:access`, Playwright(`tests/today-board.spec.ts` 추가, 기존 허브·인증·골키퍼·익스큐셔너 테스트), 1440px/400px 화면 확인.

## 후속

- 사용자 작업: Supabase SQL Editor에서 `202612130002_execution_task_sources.sql` 실행 (완료)
- `docs/documentations/`(MIG DOT 메인, 골키퍼, 익스큐셔너)와 `docs/updates/` 갱신
