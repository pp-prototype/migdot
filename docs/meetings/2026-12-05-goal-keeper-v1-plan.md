# 골키퍼 v1 구현 계획

- 작성일 2026-12-05 (Asia/Seoul)
- 상태 사용자 승인(2026-12-05) · v1 구현 완료(2026-12-05) · 원격 마이그레이션 적용 대기
- 결과: [개발 업데이트](../updates/2026-12-05-goal-keeper-v1.md) · [사용 안내](../documentations/goal-keeper/goal-keeper.md)
- 설계: [골키퍼 제품 설계](2026-12-05-goal-keeper-product-design.md)

**목표:** 진행 목표를 3개까지 두고, 평일 점심 직후 그날 차례인 목표 하나를 5분 안에 점검하게 한다. 성과 기준을 고친 이력과 점검 기록을 덮어쓰지 않고 남기고, 목표별로 주마다 어떻게 진행했는지 한 화면에서 본다.

**구조:** 규칙은 모두 `src/modules/goal-keeper/` 안의 순수 함수로 두고, 오늘 날짜를 인자로 받아 Playwright 테스트로 고정한다. 저장은 스틸라와 같은 **사용자별 jsonb 워크스페이스 한 행 + revision 충돌 방지**를 쓴다. 로그인하지 않은 미리보기(`status === 'preview'`)는 예시 데이터를 메모리에서만 다룬다.

**기술:** React 19, React Router 7(앱 하위 경로), CSS Modules, Supabase JS, Playwright.

## 배경

제품 설계는 사용자와 함께 정했다(2026-12-05). v1 범위는 분야, 목표(진행·대기, 상한 3), 성과(숫자·결과물), 진행 기록, 기준 고치기 이력, 프로젝트와 이번 주 할 일, 요일별 점검과 점검 기록, 점검 사실 네 가지다. 알림, 익스큐셔너 연결, 끝난 목표 돌아보기 화면은 v2다.

## 사용자 요청 (계획 작성 후 추가, 2026-12-05)

- 최대한 깔끔하고 미니멀한 디자인으로 만든다.
- 각 주간별로 어떻게 진행했는지 표현하는 **전체 점검** 화면이 필요하다. Task 4a, Task 9a로 반영했다.

## 디자인 원칙

- ~~MIG DOT 공통 셸의 토큰을 그대로 쓰고, 모듈 고유 색은 만들지 않는다.~~ → 2026-12-06 사용자 요청으로 변경: 공통 셸 바탕 위에 반투명 흰 시트를 올리고, 차가운 회색과 남색 강조(`#2a62a8`) 하나를 쓰는 사무적인 톤으로 바꿨다. 셸의 헤더·앱 탭은 그대로 둔다.
- 한 화면에 한 가지 일. 카드 테두리와 그림자는 최소로 쓰고, 구분은 여백과 가는 선으로 한다.
- 색은 진척 막대와 기호에 쓰는 강조색 한 가지(흰 바탕 대비 3:1 이상)만 쓴다. 점검 결정은 색이 아니라 기호와 글자로 구분한다.
- 숫자는 사실만 보여준다. 점수, 등급, 축하 연출은 두지 않는다.

## 전체 제약

- **다른 모듈의 코드를 가져오지 않는다.** 공통 기능은 `src/shared/`의 것만 쓴다(`useAuth`, `supabase`, `Icon`).
- 화면 문구는 제품 설계의 **일상어 용어표**를 그대로 쓴다. KR, 피벗, 체크인 같은 말은 화면에 쓰지 않는다.
- 날짜는 Asia/Seoul 기준 `YYYY-MM-DD` 문자열로 저장한다. 규칙 함수는 `today: string`을 인자로 받고, 안에서 `new Date()`를 부르지 않는다. 렌더 중에 `Date.now()`를 부르지 않는다(lint `react-hooks/purity`).
- 상한은 **막지 않는다.** 넘길 때는 이유를 받는다.
- 이력은 **덮어쓰지 않는다.** 성과 기준 고치기는 새 버전을 추가하고, 방향 바꾸기는 이전 목표 문구와 이유를 남긴다.
- 점검 사실은 규칙으로 계산한 문장이다. 같은 데이터면 같은 문장이 나온다. 점수나 성향 판정은 하지 않는다.
- 커밋 메시지는 영어, 화면 문구와 문서는 한국어.

## 리뷰 때 집중해 볼 것

1. **점검을 건너뛴 다음 날**: 건너뛴 목표가 다음 평일 점검 목록에 올라와야 한다. 주말은 건너뛴 날로 치지 않는다. Task 3 테스트.
2. **주말과 상한 3**: 주말에 열면 '오늘은 점검이 없는 날'과 다음 점검일이 보인다. 평일 두 요일은 비어 있을 수 있다. Task 3, Task 6 테스트.
3. **기준 고치기 후 진척률**: 새 버전의 시작값과 목표값으로 계산하고, 이전 진행 기록은 그대로 보존한다. Task 2 테스트.
4. **동시 저장 충돌**: 두 탭에서 고치면 나중 저장이 충돌을 알리고 최신 기록을 불러온다. 입력한 점검 내용은 지우지 않는다. Task 5.
5. **상한을 넘겨 진행으로 올림**: 이유 없이는 저장 버튼이 비활성이고, 이유는 목표에 남는다. Task 2, Task 7 테스트.

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/modules/goal-keeper/model.ts` (신규) | 타입, 빈 워크스페이스, 날짜 도우미 |
| `src/modules/goal-keeper/rules.ts` (신규) | 순수 함수: 상한, 점검 요일, 오늘 점검 대상, 진척률, 기준 고치기, 성과 문구 점검 |
| `src/modules/goal-keeper/facts.ts` (신규) | 순수 함수: 점검 사실 네 가지 |
| `src/modules/goal-keeper/overview.ts` (신규) | 순수 함수: 목표 × 주 전체 점검 표 |
| `src/modules/goal-keeper/WeeksView.tsx` (신규) | 전체 점검 화면 |
| `src/modules/goal-keeper/storage.ts` (신규) | Supabase 불러오기·저장, 충돌 처리 |
| `src/modules/goal-keeper/store.ts` (신규) | 앱 상태 컨텍스트(워크스페이스, 오늘, 저장) |
| `src/modules/goal-keeper/format.ts` (신규) | 표시 문자열, 성과 입력값 ↔ 저장 버전 변환 |
| `src/modules/goal-keeper/MeasureFields.tsx`, `parts.tsx` (신규) | 성과 입력칸, 진척 막대 |
| `src/modules/goal-keeper/samples.ts` (신규) | 미리보기 예시 데이터 |
| `src/modules/goal-keeper/GoalKeeperPage.tsx` (신규) | 진입점, 저장 상태, 하위 경로 |
| `src/modules/goal-keeper/HomeView.tsx` (신규) | 오늘 점검, 진행 목표, 대기 목록 |
| `src/modules/goal-keeper/GoalForm.tsx` (신규) | 목표 정하기와 성과 도출 |
| `src/modules/goal-keeper/GoalView.tsx` (신규) | 목표 상세: 성과와 이력, 진행 기록, 프로젝트, 점검 기록 |
| `src/modules/goal-keeper/ReviewFlow.tsx` (신규) | 점검 4단계 |
| `src/modules/goal-keeper/goal-keeper.module.css` (신규) | 스타일 |
| `src/shell/modules.ts` (수정) | 모듈 등록 |
| `src/shared/Icon.tsx` (수정) | `goal` 아이콘 추가 |
| `supabase/migrations/202612050001_goal_keeper.sql` (신규) | 모듈 ID, 워크스페이스 테이블, RLS |
| `supabase/tests/goal-keeper.sql`, `scripts/test-access-db.mjs` (신규·수정) | RLS·형식·삭제 차단 DB 테스트 |
| `tests/goal-keeper.spec.ts` (신규) | 순수 함수 테스트, 미리보기 화면 흐름 |
| `docs/documentations/goal-keeper/` (신규) | 사용 안내 |
| `docs/updates/2026-12-xx-goal-keeper-v1.md` (신규) | 변경 기록 |

## 데이터 모델

```ts
type Day = string // 'YYYY-MM-DD', Asia/Seoul
type Weekday = 1 | 2 | 3 | 4 | 5 // 월~금

type Workspace = {
  version: 1
  settings: { activeLimit: number }             // 기본 3
  areas: { id: string; name: string }[]         // 분야
  goals: Goal[]
  measures: Measure[]                           // 성과
  progress: ProgressEntry[]                     // 진행 기록
  projects: Project[]
  tasks: WeeklyTask[]                           // 이번 주 할 일
  reviews: Review[]                             // 점검 기록
}

type Goal = {
  id: string; areaId: string | null
  title: string; why: string
  start: Day; end: Day | null
  state: 'active' | 'waiting' | 'achieved' | 'stopped'
  reviewDay: Weekday | null                     // 진행일 때만 값이 있다
  activatedAt: Day | null                       // 진행으로 올린 날. 이전 요일은 점검 대상이 아니다
  overLimitReason: string | null                // 상한을 넘겨 올렸을 때
  directions: { at: Day; previousTitle: string; reason: string }[] // 방향 바꾸기 이력
  closed: { at: Day; reason: string } | null    // 달성·중단
}

type Measure = {
  id: string; goalId: string
  kind: 'number' | 'deliverable'
  versions: MeasureVersion[]                    // 마지막이 현재 기준. 첫 버전은 reason 없음
}
type MeasureVersion = {
  at: Day; reason: string | null
  title: string; due: Day | null
  start?: number; target?: number; unit?: string // 숫자 성과
  doneWhen?: string                             // 결과물
}

type ProgressEntry = { id: string; measureId: string; at: Day; value?: number; done?: boolean; evidence: string; note: string }
type Project = { id: string; goalId: string | null; areaId: string | null; title: string; state: 'active' | 'done' | 'stopped'; due: Day | null }
type WeeklyTask = { id: string; projectId: string; reviewId: string; text: string; done: boolean }
type Review = {
  id: string; goalId: string; at: Day
  facts: string[]                               // 그때 보여준 사실 문장
  moved: string; stillValid: string             // 세 질문 중 두 개의 답
  likelihood: 'high' | 'medium' | 'low'
  decision: 'keep' | 'revise' | 'redirect' | 'stop'
  reason: string                                // keep이 아니면 필수
}
```

- 이번 주 할 일은 그 할 일을 정한 점검(`reviewId`)에 묶는다. 다음 점검의 '지난주 할 일'은 같은 목표의 직전 점검에 묶인 할 일이다.
- 할 일의 '했음' 표시는 홈 화면에서 언제든 바꿀 수 있고, 점검 1단계에서 한 번 더 확인한다(AI 제안).

## 작업

### Task 1: 모델과 빈 워크스페이스

**Files:** Create `model.ts`, Test `tests/goal-keeper.spec.ts`

- [ ] 위 타입과 `emptyWorkspace()`(activeLimit 3, 배열은 모두 빈 값)를 만든다.
- [ ] 날짜 도우미 `weekdayOf(day)`, `addDays(day, n)`, `daysBetween(a, b)`, `seoulToday(now: number)`를 만든다. `seoulToday`만 시각을 받고, 나머지는 문자열만 다룬다.
- [ ] `isWorkspace(value)`로 불러온 값의 모양을 검사한다. 모양이 다르면 화면은 오류 안내를 보이고 저장하지 않는다.
- [ ] 테스트: 월요일과 일요일의 `weekdayOf`, 월말과 연말을 넘는 `addDays`, 서울 자정 직전과 직후의 `seoulToday`.

### Task 2: 목표·성과 규칙 (TDD)

**Files:** Create `rules.ts`, Test `tests/goal-keeper.spec.ts`

테스트를 먼저 쓰고 실패를 확인한 뒤 구현한다.

- [ ] `activeGoals(ws)`, `waitingGoals(ws)`
- [ ] `activate(ws, goalId, { reviewDay, reason })`: 진행 목표가 상한 이상이면 `reason`이 비어 있을 때 오류를 낸다. 성공하면 `overLimitReason`을 남긴다.
- [ ] `suggestReviewDay(ws)`: 진행 목표가 가장 적게 배정된 평일. 같으면 이른 요일. 테스트: 비었을 때 월요일, 월·화가 차 있으면 수요일.
- [ ] `currentVersion(measure)`, `measureProgress(measure, progress)`: 숫자 성과는 `(현재 - 시작) / (목표 - 시작)`을 0~1로 자르고, 목표가 시작보다 작은(줄이는) 성과도 맞게 계산한다. 결과물은 마지막 기록의 `done`. 진행 기록이 없으면 `null`.
- [ ] `reviseMeasure(ws, measureId, changes, reason, today)`: 버전을 추가한다. 이유가 비면 오류. 테스트: 고친 뒤 `versions` 길이가 늘고 이전 버전은 그대로이며, 진척률은 새 기준으로 계산된다.
- [ ] `redirectGoal(ws, goalId, newTitle, reason, today)`: `directions`에 이전 제목을 남기고 제목을 바꾼다.
- [ ] `closeGoal(ws, goalId, 'achieved' | 'stopped', reason, today)`: 상태와 `closed`를 남기고 `reviewDay`를 비운다. 반환값에 `suggestPromote: boolean`(대기 목표가 있으면 true)을 담는다.
- [ ] `measureHints(draft)`: 성과를 적을 때 보여줄 질문 목록.
  - 숫자 성과에 시작값이 없음 → '지금 수치를 모르면 변화도 알 수 없어요. 시작값을 적을까요?'
  - 기한이 없음 → '언제까지 확인할까요?'
  - 제목이 '하기', '하기.', '한다'로 끝남 → '이건 할 일에 가까워요. 이 일을 하면 무엇이 달라지나요?'
  - 테스트로 세 문장을 고정한다.

### Task 3: 오늘 점검 대상 (TDD)

**Files:** `rules.ts`, Test `tests/goal-keeper.spec.ts`

- [ ] `lastScheduledDay(goal, today)`: 오늘을 포함해 가장 최근의 그 목표 점검 요일.
- [ ] `isReviewDue(ws, goal, today)`: `lastScheduledDay` 이후(그날 포함) 그 목표의 점검 기록이 없으면 true. 진행으로 올린 날보다 이전 요일은 세지 않는다.
- [ ] `todayReviews(ws, today)`: 점검할 목표 목록. 순서는 ① 마지막 점검 후 14일 이상 지난 목표 ② 건너뛴 목표 ③ 오늘 차례 목표.
- [ ] `nextReview(ws, today)`: 점검할 것이 없을 때 보여줄 다음 점검일과 목표.
- [ ] 테스트
  - 월요일 목표를 월요일에 열면 대상이다. 점검하고 나면 대상이 아니다.
  - 월요일에 건너뛰고 화요일에 열면 대상이다(화요일 차례 목표보다 앞에 온다).
  - 토요일에 열면 금요일에 건너뛴 목표만 대상이다. 건너뛴 것이 없으면 빈 목록이고, `nextReview`는 다음 월요일 이후 첫 점검이다.
  - 수요일에 진행으로 올린 월요일 목표는 그 주에는 대상이 아니다.

### Task 4: 점검 사실 네 가지 (TDD)

**Files:** Create `facts.ts`, Test `tests/goal-keeper.spec.ts`

`reviewFacts(ws, goalId, today): Fact[]`, `Fact = { id: string; text: string }`. 조건은 제품 설계의 초안 수치를 쓴다.

| id | 조건 | 문장 예시 |
|---|---|---|
| `overdue` | 마지막 점검(없으면 진행 시작일)부터 14일 이상 | 마지막 점검 후 17일이 지났어요. |
| `skipped-tasks` | 직전 점검의 할 일 중 절반 이상을 하지 않음 | 지난번에 정한 할 일 3개 중 2개를 하지 않았어요. |
| `stalled` | 직전 3번의 점검 구간에서 할 일을 절반 이상 했는데 성과 진척이 늘지 않음 | 할 일은 해 왔는데 3주째 성과가 그대로예요. 방법을 바꿔 볼까요? |
| `behind` | 기간 경과율이 성과 진척률(성과 여러 개면 평균)보다 30%p 이상 앞섬 | 기간은 60% 지났고 성과는 25%예요. |

- [ ] 진척률은 점검 구간마다 '그 구간 끝까지의 마지막 진행 기록'으로 계산한다.
- [ ] 기록이 부족하면 해당 사실을 내지 않는다. 예: 점검이 3번 미만이면 `stalled` 없음, 끝 날짜가 없으면 `behind` 없음.
- [ ] 테스트마다 작은 워크스페이스를 만들어 사실이 나오는 경우와 나오지 않는 경계를 하나씩 고정한다.

### Task 4a: 전체 점검 표 (TDD)

**Files:** Create `overview.ts`, Test `tests/goal-keeper.spec.ts`

`weeklyOverview(ws, today, weeks = 8)`은 최근 8주(월요일 시작)의 목표 × 주 표를 만든다.

- [ ] 행: 진행 목표, 그다음 표시 기간 안에 점검 기록이 있는 대기·달성·중단 목표
- [ ] 칸 상태: `reviewed`(그 주에 점검함) / `missed`(점검 요일이 지났는데 점검 없음) / `due`(오늘 차례) / `upcoming`(이번 주에 아직 오지 않음) / `inactive`(그 주에 진행 중이 아니었음)
- [ ] 칸 값: 그 주 끝(이번 주는 오늘) 기준 성과 진척률 평균, 점검 결정, 그 주에 실행한 할 일(직전 점검에서 정한 할 일 중 한 개수 / 전체)
- [ ] 진척률은 그 날짜에 유효했던 성과 기준 버전으로 계산한다. 기준을 고친 주는 칸에 표시된다.
- [ ] 테스트: 진행 시작 전 주는 `inactive`, 건너뛴 주는 `missed`, 기준을 고친 주의 진척률이 새 기준으로 계산됨

### Task 5: 저장과 마이그레이션

**Files:** Create `storage.ts`, `supabase/migrations/202612050001_goal_keeper.sql`

- [ ] `storage.ts`: 스틸라의 `loadWorkspace` / `saveWorkspace` / `WorkspaceConflict`와 같은 방식으로 쓴다. 코드는 가져오지 않고 같은 흐름으로 새로 쓴다. 응답이 끊겼지만 실제로는 저장된 경우를 다시 읽어 확인한다.
- [ ] 마이그레이션
  - `insert into public.app_modules (module_id) values ('goal-keeper')`
  - `public.goal_keeper_workspaces(owner_id uuid pk default auth.uid(), revision uuid not null, workspace jsonb not null)`
  - `check`: 객체이고 `goals`, `measures`, `progress`, `projects`, `tasks`, `reviews`, `areas`가 배열이며 `version`이 1
  - RLS: `owner_id = auth.uid() and can_access_module('goal-keeper')`. 권한은 `select, insert, update`만 준다. 삭제는 주지 않는다.
- [ ] 원격 적용은 하지 않는다. 적용 방법은 업데이트 문서에 적고 사용자가 실행한다.

### Task 6: 모듈 등록과 홈 화면

**Files:** `modules.ts`, `Icon.tsx`, `GoalKeeperPage.tsx`, `HomeView.tsx`, `samples.ts`, CSS

- [ ] `modules.ts`에 등록한다. `{ id: 'goal-keeper', title: '골키퍼', description: '목표 세 개를 지키고, 점심마다 하나씩 점검하세요.', path: '/goal-keeper', icon: 'goal' }`
- [ ] `Icon.tsx`에 `goal` 경로(골대 모양)를 추가한다.
- [ ] `GoalKeeperPage`: `status === 'preview'`이면 `samples.ts`의 예시 데이터로 메모리에서만 동작하고 '로컬 체험 중 · 새로고침하면 기록이 초기화됩니다'를 보인다. 로그인 상태면 불러오기, 저장 중, 충돌, 오류 상태를 보인다.
- [ ] 하위 경로: `/goal-keeper`(홈), `/goal-keeper/goals/new`, `/goal-keeper/goals/:id`, `/goal-keeper/review/:goalId`
- [ ] 오늘 날짜는 진입 시 한 번 `seoulToday(Date.now())`로 정해 state에 둔다. 렌더 중에 계산하지 않는다.
- [ ] 홈 화면 구성(위에서 아래로)
  1. **오늘 점검**: `todayReviews`의 첫 목표 카드와 '점검 시작' 버튼. 더 있으면 '건너뛴 점검 n개'. 없으면 '오늘은 점검이 없는 날이에요 · 다음 점검: 목요일, ○○'
  2. **진행 중인 목표**(최대 3): 제목, 점검 요일, 성과별 진척, 이번 주 할 일과 '했음' 체크
  3. **대기 n개**: 접힌 목록. 펼치면 '진행으로 올리기'
  4. **목표 정하기** 버튼
- [ ] 예시 데이터: 진행 목표 3개(월·화·목), 대기 1개. 그중 하나는 `stalled`, 하나는 `behind` 사실이 나오도록 만든다. 오늘 날짜에 상대적으로 만들어 언제 열어도 같은 상황이 된다.

### Task 7: 목표 정하기와 성과 도출

**Files:** `GoalForm.tsx`

- [ ] 입력: 분야(선택 또는 새로 만들기), 목표, 왜 중요한지(선택), 시작일, 끝 날짜(선택), 진행 또는 대기
- [ ] 진행을 고르면 `suggestReviewDay`로 점검 요일을 미리 골라 둔다. 바꿀 수 있다.
- [ ] 진행 목표가 3개 이상이면 '진행 중인 목표가 이미 3개예요. 그래도 올리는 이유를 적어 주세요.' 입력칸이 나타나고, 이유가 비어 있으면 저장 버튼이 비활성이다.
- [ ] 성과 추가: 숫자 성과(제목, 시작, 목표, 단위, 기한) 또는 결과물(제목, 완성 조건, 기한). 입력하는 동안 `measureHints`의 질문을 성과 아래에 보인다. 저장은 막지 않는다.
- [ ] 프로젝트 추가(선택): 제목, 기한

### Task 8: 목표 상세

**Files:** `GoalView.tsx`

- [ ] 성과별로 현재 기준, 진척, 진행 기록 목록을 보이고, '진행 기록 적기'(값 또는 완성 여부, 근거, 메모)를 둔다.
- [ ] **기준 이력**: 성과 버전이 2개 이상이면 '처음 기준 → 지금 기준'과 각 고친 이유를 시간순으로 보인다. 방향 바꾸기 이력도 같은 방식으로 보인다.
- [ ] 프로젝트 목록과 상태 변경(진행·완료·중단), 프로젝트 추가
- [ ] 점검 기록 목록(날짜, 결정, 이유, 달성 가능성)
- [ ] 목표 끝내기: '달성' 또는 '중단'과 이유. 끝낸 뒤 대기 목표가 있으면 '대기 중인 목표 중 하나를 올릴까요?'를 묻는다.
- [ ] 대기 목표는 '진행으로 올리기'를 보이고, Task 7의 상한 규칙을 그대로 쓴다.

### Task 9: 점검 흐름

**Files:** `ReviewFlow.tsx`

4단계를 한 화면에서 위에서 아래로 진행한다. 단계마다 화면을 바꾸지 않는다(5분 목표).

1. [ ] **사실 보기**: `reviewFacts` 문장, 성과별 지난 점검 이후 변화, 지난번 할 일과 '했음' 체크
2. [ ] **질문**: '성과를 움직인 것, 또는 움직이지 못한 이유', '이 성과가 여전히 목표를 잘 확인하나요?'(각 한 줄, 선택), 달성 가능성(높음 / 보통 / 낮음, 필수)
3. [ ] **결정**: 그대로 / 기준 고치기 / 방향 바꾸기 / 그만두기. 각 선택지 아래에 짧은 설명을 보인다. 그대로가 아니면 이유가 필수다.
   - 기준 고치기 → 고칠 성과를 골라 새 값 입력(`reviseMeasure`)
   - 방향 바꾸기 → 새 목표 문구(`redirectGoal`)
   - 그만두기 → `closeGoal(..., 'stopped')`
4. [ ] **이번 주 할 일**: 진행 중인 프로젝트별로 1~3개. 그만두기를 골랐으면 이 단계는 없다.
- [ ] '점검 마치기'로 점검 기록, 할 일, 고친 기준을 **한 번의 저장**으로 남긴다. 저장에 실패하면 입력을 유지하고 다시 시도할 수 있다.
- [ ] 저장 후 홈으로 돌아가고, 남은 점검이 있으면 다음 목표가 위에 보인다.

### Task 9a: 전체 점검 화면

**Files:** `WeeksView.tsx`

- [ ] 경로 `/goal-keeper/weeks`, 앱 안 메뉴 이름은 '전체 점검'
- [ ] 표: 행은 목표, 열은 주(최근 8주, 가장 최근 주가 오른쪽). 첫 열(목표 이름)은 가로 스크롤 때 고정된다.
- [ ] 칸: 가는 진척 막대와 진척률 숫자, 아래에 결정 기호와 '할 일 2/3'. 결정 기호는 그대로 `·`, 기준 고치기 `↺`, 방향 바꾸기 `→`, 그만두기 `×`이고, 표 위에 범례를 둔다.
- [ ] 점검 없음은 점선 칸과 '점검 없음' 글자, 진행 중이 아니었던 주는 빈 칸
- [ ] 칸을 누르거나 키보드로 선택하면 표 아래에 그 주의 점검 내용(본 사실, 답, 결정과 이유, 정한 할 일)을 펼친다. 칸마다 `aria-label`로 같은 요약을 읽어 준다.
- [ ] 표 위 요약 한 줄: '최근 8주 점검 n / m회'
- [ ] 400px에서는 표가 가로로 스크롤되고 목표 이름 열은 고정된다.

### Task 10: 화면 테스트와 확인

**Files:** `tests/goal-keeper.spec.ts`

- [ ] 미리보기 흐름 테스트(5177 서버)
  - 홈에서 '골키퍼'를 열면 오늘 점검 카드나 '오늘은 점검이 없는 날이에요'가 보인다.
  - 목표를 진행으로 추가할 때 상한 이유 입력이 나타나고, 이유가 없으면 저장할 수 없다.
  - 점검을 '기준 고치기'로 마치면 목표 상세의 기준 이력에 두 버전과 이유가 보인다.
  - 400px 폭에서 점검 흐름의 버튼이 화면 안에 있다.
  - 전체 점검 화면에서 예시 데이터의 건너뛴 주가 '점검 없음'으로, 기준을 고친 주가 `↺`로 보이고, 칸을 누르면 그 주의 점검 내용이 펼쳐진다.
- [ ] 요일에 따라 결과가 달라지는 화면 테스트는 `page.clock.setFixedTime`으로 평일과 주말을 하나씩 고정한다.
- [ ] Playwright MCP로 `npm run dev:local`을 열어 1440px와 400px에서 홈, 목표 정하기, 목표 상세, 점검 화면을 직접 본다.
- [ ] `npm run check`(lint, typecheck, build)와 `npx playwright test tests/goal-keeper.spec.ts`를 실행한다. 이번 작업과 무관한 기존 lint 오류(`sites/exp-essay/`, `TrackerPage.tsx:19`)가 남아 있으면 그 사실을 업데이트 문서에 적는다.

### Task 11: 문서

- [ ] `docs/documentations/goal-keeper/`: 사용 안내. 목표와 성과, 진행·대기와 상한, 평일 점심 점검, 기준 고치기와 이력, 미리보기 제약
- [ ] `docs/updates/2026-12-xx-goal-keeper-v1.md`: 변경 사항, 마이그레이션 적용 조건, 검증 결과, 알려진 제약(알림 없음, 원격 적용 전에는 로그인 상태로 쓸 수 없음)
- [ ] 제품 설계 회의록에서 이 계획과 업데이트로 가는 링크를 추가한다.

## 결정 (이 계획에서 AI가 정한 것)

- 저장은 단일 jsonb 워크스페이스로 한다. 점검 한 번이 기록, 할 일, 기준 변경을 함께 바꾸므로, 한 번의 저장으로 남기기 쉽다.
- 점검 흐름은 단계별 화면이 아니라 한 화면의 위에서 아래로 진행한다.
- 같은 요일에 목표 둘을 배정하는 것은 허용하되, 제안은 비어 있는 요일을 고른다.
- 이번 주 할 일의 '했음'은 홈에서 언제든 표시할 수 있다.
- 전체 점검 표는 최근 8주를 보여준다.
- 삭제 기능은 v1에 두지 않는다. 잘못 만든 목표는 '중단'으로 닫는다. DB에도 삭제 권한을 주지 않는다.

이 여섯 가지는 사용자가 바꿀 수 있다.

## 구현하며 바뀐 것

- 목표 진척률은 그날 존재한 성과의 평균이며, 기록이 없는 성과는 0으로 넣는다. 처음에는 기록 있는 성과만 평균했는데, 결과물에 첫 '미완성' 기록이 생기는 순간 진척률이 떨어져 보여 바꿨다.
- 전체 점검 표에서 이번 주에 건너뛴 점검은 '점검 없음'이 아니라 '오늘 차례'로 표시한다. 오늘 점검 대상이기 때문이다.
- '그대로' 기호는 `·` 대신 `=`를 쓴다. 칸 안에서 구분점처럼 읽혔다.
- 성과 질문의 '할 일 같은 제목' 규칙을 '~하기'에서 '~기, ~한다, ~하다'로 넓혔다('블로그 글 쓰기' 같은 경우).

## 후속 (v2)

- 점심 직후 점검 알림(익스큐셔너 웹 푸시의 `shared/` 분리 포함)
- 이번 주 할 일을 익스큐셔너 명부로 보내기
- 끝난 목표 돌아보기 화면, 달성 가능성 판단과 실제 결과 비교
- 점검 사실 확장(자주 고친 기준, 낮아진 기준, 목표 없는 프로젝트)
- 데이터 내보내기
