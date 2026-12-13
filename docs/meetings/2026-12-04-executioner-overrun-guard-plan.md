# 익스큐셔너 방치 타이머 경고와 자동 정지 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

- 작성일 2026-12-04 (Asia/Seoul)
- 상태 구현 완료(2026-12-04) · 운영 배포와 기기 확인 대기

**Goal:** 기준 시간을 넘긴 집행 타이머를 푸시·과업 카드·집행 창으로 묻고, 30분 동안 반응이 없으면 경고 시각까지만 기록한 채 자동으로 멈추고 알린다.

**Architecture:** 판단 기준은 SQL과 TypeScript(`overrun.ts`)에 같은 상수로 둔다. 서버 함수 `claim_execution_overrun_batch`가 5분마다 경고와 자동 정지를 처리하고, Edge Function이 그 결과를 웹 푸시로 보낸다. 화면(카드·집행 창)은 서버를 기다리지 않고 같은 기준을 클라이언트에서 계산해 「계속 집행」(`confirm_running`)을 받는다.

**Tech Stack:** PostgreSQL(plpgsql, PGlite 테스트), Supabase Edge Function(Deno, web-push), 서비스 워커, React 19, Playwright(`page.clock`).

**Spec:** `docs/meetings/2026-12-04-executioner-overrun-guard-design.md`

## 배경

설계는 사용자 승인을 받았다(2026-12-04). 집행 창 기능(`feature/executioner-watch`, PR 대기)에 기대므로 **`feature/executioner-watch`에서 `feature/executioner-overrun` 브랜치를 만들어** 작업한다. 집행 창 PR이 먼저 합쳐지면 main 위로 rebase한다.

## Global Constraints

- 상수: 기본 경고 90분, 목표 시간이 있으면 `target_minutes × 1.5`(분, 반올림), 유예 30분. SQL과 `overrun.ts`가 같은 값을 쓴다.
- 확인 기준점 = `coalesce(checked_at, running_since)`. 경고 시각 = 확인 기준점 + 경고 기준.
- 자동 정지 시 과업·단위 시간은 **계산된 경고 시각까지만** 더한다(`greatest(0, …)`).
- 경고는 작업공간 revision을 올리지 않는다. 자동 정지는 올린다.
- 새 명령은 기존 `change_execution_workspace`의 revision·request_id·닫힌 날 규칙을 그대로 따른다. `dismiss_auto_stop`은 닫힌 날에도 허용한다.
- 푸시 페이로드: `{ kind: 'overrun', task_id, title, minutes }` / `{ kind: 'auto_stopped', task_id, title, elapsed_ms }`. 알림 `tag`는 두 종류 모두 `execution-overrun-<task_id>`로 같다(정지 알림이 경고 알림을 대체한다).
- 문구(설계 4·5·6절 그대로):
  - 푸시 overrun 제목 `익스큐셔너 · 아직 집행 중인가?`, 본문 `‘{title}’를 {N시간 M분}째 집행 중이에요. 계속하려면 앱에서 확인하세요. 30분 뒤 자동으로 멈춥니다.`
  - 푸시 auto_stopped 제목 `익스큐셔너 · 타이머를 멈췄어요`, 본문 `‘{title}’를 반응이 없어 멈췄어요. 기록된 시간 {H:MM:SS}`
  - 카드·창 질문 `아직 집행 중인가?`, 버튼 `계속 집행`
  - 앱 안내 `‘{title}’ 타이머를 반응이 없어 멈췄습니다. 기록된 시간 {HH:MM:SS}`, 버튼 `확인`
- 사용자에게 보이는 문구는 한국어, 커밋 메시지는 영어.

## Review Focus

1. **경고 후 같은 과업의 다른 실행 단위를 시작함** → 반응으로 보고 경고를 지우고 정지하지 않아야 한다. Task 1 SQL 테스트 `step_start_resets_warning`.
2. **「계속 집행」 후 다시 방치** → 확인 시각부터 다시 90분 뒤 두 번째 경고, 그 30분 뒤 정지. Task 1 `confirm_then_rewarn`.
3. **자동 정지 순간 메인 화면에 편집 창이 열려 있음** → 기존 충돌 처리("다른 화면에서 기록이 변경…")로 안내되고, 입력은 유지된다. 새 코드는 없고, Task 4에서 수동 확인 항목으로 둔다.
4. **푸시 구독이 없는 사용자** → 경고와 정지 상태는 똑같이 바뀌고, 앱을 열면 안내가 보인다. Task 1 `no_subscription_still_stops`.
5. **Cron이 3시간 늦게 처음 돎** → 경고는 지금 나가고 정지는 그 30분 뒤에 된다. 기록은 계산된 경고 시각까지만이다. Task 1 `late_cron_records_to_deadline`.

## 파일 구조

| 파일 | 책임 |
|---|---|
| `supabase/migrations/202612040004_execution_overrun_guard.sql` (신규) | 열 3개, 초기화 트리거, `change_execution_workspace` 재정의(새 명령 2개), `claim_execution_overrun_batch` |
| `src/modules/execution-tracker/overrun.ts` (신규) | 상수, `overrunAt`, `isOverrun` |
| `src/modules/execution-tracker/taskSession.ts` (수정) | `TaskSession`에 `checked_at`·`overrun_warned_at`·`auto_stopped_at` |
| `src/modules/execution-tracker/workspace.ts` (수정) | `parseWorkspace`가 새 열을 받아들임 |
| `src/modules/execution-tracker/TaskSessionDetails.tsx` (수정) | 집행 중 카드의 질문과 「계속 집행」 |
| `src/modules/execution-tracker/AutoStopNotice.tsx` (신규) | 자동 정지 안내 |
| `src/modules/execution-tracker/WatchWindow.tsx`, `WatchStage.tsx` (수정) | 창의 질문 상태 |
| `CloudTracker.tsx`, `Experience.tsx` (수정) | 연결 |
| `public/execution-reminders-sw.js` (수정) | 새 알림 두 종류 |
| `supabase/functions/send-execution-reminders/index.ts` (수정) | 방치 점검 호출과 발송 |
| `tests/execution-overrun.spec.ts` (신규) | 순수 함수·SQL·서비스 워커 테스트 |
| `tests/execution-cloud.spec.ts`, `tests/executioner-watch.spec.ts` (수정) | 화면 테스트 |

## 결정 (작업)

### Task 1: 마이그레이션과 SQL 테스트

**Files:**
- Create: `supabase/migrations/202612040004_execution_overrun_guard.sql`
- Test: `tests/execution-overrun.spec.ts`

**Interfaces:**
- Produces:
  - 열 `execution_tasks.checked_at`, `overrun_warned_at`, `auto_stopped_at` (모두 `timestamptz` null 허용)
  - 명령 `confirm_running`(payload `{ id }`), `dismiss_auto_stop`(payload `{ id }`)
  - `public.claim_execution_overrun_batch(check_at timestamptz default now()) returns table(owner_id uuid, task_id uuid, kind text, title text, minutes integer, elapsed_ms bigint)` — service_role만 실행
  - 이벤트 action `auto_stop`

구현 메모:
- **초기화 트리거** `reset_execution_overrun`(before update on `execution_tasks`): `running_since`가 새로 생기거나 바뀌었을 때, 또는 `step_started_at`이 새로 생기거나 바뀌었을 때 세 열을 비운다. 그래서 `start_task`·`start_step` 본문은 건드리지 않는다.
- `change_execution_workspace`는 `202611270003_execution_task_sessions.sql`의 정의를 그대로 복사해 `create or replace`한다. 바꾸는 곳은 세 군데다.
  1. 과업 명령 목록에 두 명령을 추가한다.
  2. 분기를 추가한다. `confirm_running`은 `active is distinct from t.id or t.running_since is null`이면 `'Task not running'`(22023)으로 거부하고, 아니면 `checked_at=tick, overrun_warned_at=null`. `dismiss_auto_stop`은 `auto_stopped_at=null`.
  3. 닫힌 날 예외 목록에 `dismiss_auto_stop`을 추가한다.
- **claim 함수**: 자동 정지를 먼저, 경고를 나중에 처리한다(같은 호출에서 경고한 과업을 바로 멈추지 않기 위해).
  - 자동 정지: `stop_execution_step(t.id, deadline)`. 과업은 `elapsed_ms += greatest(0, deadline - running_since)`, `running_since=null`, `auto_stopped_at=check_at`. 작업공간은 `active_id=null, revision=revision+1`. 이벤트 `auto_stop`을 남긴다.
  - 경고: 대상 과업에 `overrun_warned_at=check_at`. `minutes = floor((check_at - running_since)/1분)`.

- [ ] **Step 1: 실패하는 테스트 작성** — 파일 안 헬퍼 `freshDb()`가 PGlite에 `execution-cloud.spec.ts`의 `setup`과 같은 순서로 bootstrap·마이그레이션을 싣고 새 마이그레이션을 마지막에 싣는다. 사용자 한 명, 과업 생성·시작은 `change_execution_workspace` 호출로 하고, 시각은 `update … set running_since = $1`로 과거로 돌린다. claim은 `set role service_role` 대신 superuser로 직접 호출한다.

```ts
test('90분이 지나면 한 번만 경고한다', ...)            // running_since = T-91m → claim(T) 1행 kind 'overrun' minutes 91; 다시 claim(T) → 0행; revision 그대로
test('목표 시간이 있으면 1.5배에 경고한다', ...)        // target 20, T-29m → 0행; T-31m → 1행
test('confirm_then_rewarn', ...)                       // 경고 후 confirm_running → overrun_warned_at null; claim(T+89m) 0행; claim(T+91m) 1행
test('경고 30분 뒤 경고 시각까지만 기록하고 멈춘다', ...)
  // 시작 T0, 단위 진행 중. claim(T0+91m) 경고 → claim(T0+121m) 1행 kind 'auto_stopped' elapsed_ms = 90*60000
  // running_since null, step_started_at null, 단위 elapsed_ms = 단위 시작~T0+90m, active_id null, revision +1, auto_stop 이벤트 1건, auto_stopped_at = T0+121m
  // 다시 claim → 0행
test('late_cron_records_to_deadline', ...)             // 첫 claim(T0+3h) 경고 → claim(T0+3h30m) 정지, elapsed_ms = 90*60000
test('step_start_resets_warning', ...)                 // 경고 후 같은 과업의 다른 단위 start_step → 세 열 null, claim(+30m) 정지 없음
test('다른 과업을 시작하거나 하루를 마감하면 대상이 아니다', ...)
test('no_subscription_still_stops', ...)               // 구독 없는 사용자도 claim이 행을 돌려주고 상태가 바뀐다
test('dismiss_auto_stop은 안내만 지우고 닫힌 날에도 된다', ...)
test('confirm_running은 집행 중이 아닌 과업을 거부한다', ...) // 22023
test('일반 사용자는 claim 함수를 실행할 수 없다', ...)  // has_function_privilege(authenticated) false
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/execution-overrun.spec.ts` → 마이그레이션 파일 없음으로 FAIL
- [ ] **Step 3: 마이그레이션 작성**
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS. `execution-cloud.spec.ts`의 `setup` 마이그레이션 목록에도 새 파일을 추가하고 `npx playwright test tests/execution-cloud.spec.ts` PASS(회귀)
- [ ] **Step 5: 커밋** — `git commit -m "Warn about and auto-stop forgotten execution timers in SQL"`

### Task 2: 클라이언트 기준과 형식

**Files:**
- Create: `src/modules/execution-tracker/overrun.ts`
- Modify: `taskSession.ts`, `workspace.ts`(`parseWorkspace`)
- Test: `tests/execution-overrun.spec.ts`

**Interfaces:**
- Produces:
  - `export const OVERRUN_DEFAULT_MINUTES = 90, OVERRUN_FACTOR = 1.5, OVERRUN_GRACE_MINUTES = 30`
  - `export function overrunAt(session: TaskSession): number | null` — 집행 중이 아니면 `null`, 아니면 경고 시각(ms)
  - `export function isOverrun(session: TaskSession, now: number): boolean`
  - `TaskSession`에 `checked_at?: string | null; overrun_warned_at?: string | null; auto_stopped_at?: string | null`

- [ ] **Step 1: 실패하는 테스트** — `overrunAt`: 집행 중이 아님 → null. 90분 기본. 목표 20 → 30분. `checked_at`이 우선. `isOverrun` 경계(정확히 경고 시각 → true). `parseWorkspace`가 새 열이 있는 과업과 없는 과업을 모두 받아들임.
- [ ] **Step 2: 실패 확인** — `npx playwright test tests/execution-overrun.spec.ts -g "클라이언트"`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** — `git commit -m "Share the overrun rule with the client"`

### Task 3: 서비스 워커와 Edge Function

**Files:**
- Modify: `public/execution-reminders-sw.js`, `supabase/functions/send-execution-reminders/index.ts`
- Test: `tests/execution-overrun.spec.ts`

**Interfaces:**
- Consumes: Task 1의 claim 함수 결과 형식

구현 메모:
- **서비스 워커**: `push`에서 `kind`가 `overrun`·`auto_stopped`인 경우를 추가한다.
  - 검증 조건: `task_id`·`title`이 문자열(제목 1~100자), `minutes`는 1 이상의 안전한 정수, `elapsed_ms`는 0 이상의 안전한 정수. 하나라도 어긋나면 무시한다.
  - 문구는 Global Constraints대로. 분 표기는 60분 미만이면 `M분`, 정확히 나누어떨어지면 `N시간`, 그 밖에는 `N시간 M분`. 기록 시간은 `H:MM:SS`.
  - `data.kind`는 `'tasks'`로 두어, 누르면 `/execution-tracker`가 열리게 한다.
- **Edge Function**:
  - 기존 발송 뒤에 `db.rpc('claim_execution_overrun_batch')`를 부른다.
  - 대상 owner들의 구독을 `execution_push_subscriptions`에서 한 번에 읽고, 행마다 그 사용자의 모든 구독으로 보낸다.
  - `send`는 페이로드와 topic을 인자로 받게 고친다. topic은 `overrun-<task_id 앞 24자>`로 한다(웹 푸시 topic 최대 32자).
  - 두 claim 중 하나가 실패해도 다른 쪽은 보낸다. 응답 JSON에 `overrun: { sent, failed }`를 더한다.

- [ ] **Step 1: 실패하는 테스트** — 서비스 워커 파일을 Node `vm`으로 실행한다. 가짜 `self`가 `addEventListener`와 `registration.showNotification`을 기록하게 하고 다음을 확인한다.

```ts
test('서비스 워커: 방치 경고 알림', ...)   // minutes 90 → '‘보고서 쓰기’를 1시간 30분째 집행 중이에요. …' / tag 'execution-overrun-<id>'
test('서비스 워커: 자동 정지 알림', ...)   // elapsed_ms 5_412_000 → '… 기록된 시간 1:30:12'
test('서비스 워커: 잘못된 방치 알림은 무시한다', ...) // title 101자, minutes 0, elapsed_ms -1, task_id 없음 → showNotification 호출 없음
test('서비스 워커: 기존 미완료 알림은 그대로', ...)   // kind 'tasks' count 2 → 기존 문구
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/execution-overrun.spec.ts -g "서비스 워커"`
- [ ] **Step 3: 서비스 워커 구현 → 통과 확인**
- [ ] **Step 4: Edge Function 수정.** 이 저장소에는 Deno도, 함수 테스트도 없다. `npx tsc --noEmit`의 검사 범위 밖이므로, 코드 검토와 배포 후 Logs 확인(Task 4 문서)으로 검증한다.
- [ ] **Step 5: 커밋** — `git commit -m "Send overrun and auto-stop push notifications"`

### Task 4: 화면 연결

**Files:**
- Create: `src/modules/execution-tracker/AutoStopNotice.tsx`
- Modify: `TaskSessionDetails.tsx`, `WatchWindow.tsx`, `WatchStage.tsx`, `CloudTracker.tsx`, `Experience.tsx`, `watch.module.css`(필요 시)
- Test: `tests/executioner-watch.spec.ts`, `tests/execution-cloud.spec.ts`

**Interfaces:**
- Consumes: `isOverrun`(Task 2), 명령 `confirm_running`·`dismiss_auto_stop`(Task 1)
- Produces:
  - `TaskSessionDetails`에 선택 prop `confirmRunning?: () => void`. 있고 `isOverrun(task, now)`이면 시계 아래에 「아직 집행 중인가?」와 「계속 집행」을 보인다. 컴포넌트 안의 기존 `now` 갱신을 쓴다.
  - `WatchWindow`에 선택 prop `onContinue?: () => Promise<boolean> | boolean`. `isOverrun(session, now)`이면 질문 문구와 「계속 집행」(primary)을 보인다. 멈춤·완료는 그대로 둔다. 실패하면 기존 오류 문구를 쓴다.
  - `WatchStage`에 prop `asking: boolean`. true이면 동작 순서를 멈추고 `glare`로 고정한다(움직임 줄이기보다 우선하지 않음: 움직임 줄이기면 `idle`).
  - `export default function AutoStopNotice({ tasks, dismiss }: { tasks: (TaskSession & { id: string; title: string })[]; dismiss: (id: string) => void })` — `auto_stopped_at`이 있는 과업마다 한 줄씩 보이고 `role="status"`.

연결:
- **Cloud**: `confirmRunning={() => void change('confirm_running', { id }, '계속 집행을 확인했습니다.')}`, `onContinue={() => change('confirm_running', …)}`. 안내는 오늘 화면 맨 위에 두고, `dismiss`는 `change('dismiss_auto_stop', { id }, '안내를 닫았습니다.')`로 한다.
- **체험 모드**: `checked_at`을 지금 시각으로 바꾸는 `change`. 자동 정지 안내는 없다(체험 모드에는 `auto_stopped_at`이 생기지 않음).

- [ ] **Step 1: 실패하는 테스트**

```ts
// executioner-watch.spec.ts (체험 모드, page.context().clock.install() 후)
test('90분이 지나면 카드와 집행 창이 계속 집행 중인지 묻고 계속하면 사라진다', ...)
  // 시작 → clock.fastForward('01:30:05') → 카드와 popup에 '아직 집행 중인가?', popup img[data-frame="glare"]
  // popup '계속 집행' → 둘 다 사라짐, data-action이 다시 바뀜
// execution-cloud.spec.ts (setup 사용)
test('카드에서 계속 집행을 저장한다', ...)               // DB의 running_since를 91분 전으로 → reload → '계속 집행' → checked_at not null
test('자동으로 멈춘 과업을 안내하고 확인하면 닫는다', ...) // DB에서 claim 두 번(시각 주입) → reload → 안내 문구와 '기록된 시간 01:30:00' → '확인' → 사라지고 auto_stopped_at null
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/executioner-watch.spec.ts tests/execution-cloud.spec.ts -g "계속 집행|자동으로 멈춘"`
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령, 이어서 두 파일 전체 회귀 PASS
- [ ] **Step 5: 커밋** — `git commit -m "Ask about overrunning timers in the card and watch window"`

### Task 5: 확인과 문서

- [ ] **Step 1:** 바뀐 파일의 eslint, `npx tsc --noEmit`, `npx vite build` 통과(`npm run check`는 main의 기존 lint 오류로 실패한다. 새 오류가 없는지만 확인)
- [ ] **Step 2:** `npx playwright test tests/execution-overrun.spec.ts tests/execution-cloud.spec.ts tests/executioner-watch.spec.ts tests/tracker.spec.ts` PASS(단 `tracker.spec.ts:151`은 main에서도 실패)
- [ ] **Step 3:** 1440px·400px에서 카드 질문과 자동 정지 안내를 스크린샷으로 확인
- [ ] **Step 4:** 문서
  - `docs/documentations/execution-tracker/overview.md`에 "방치된 타이머" 절을 추가한다(기준, 반응으로 보는 것, 기록 규칙, 체험 모드 한계).
  - `push-cron-recovery.md`에 **배포 체크리스트**를 추가한다: 마이그레이션 적용, `supabase functions deploy send-execution-reminders`, Cron 주기 `*/5 * * * *` 확인, Logs의 `overrun` 응답 확인.
  - `docs/updates/2026-12-04-executioner-overrun-guard.md`를 쓰고, 계획의 상태를 갱신한다.
- [ ] **Step 5: 커밋** — `git commit -m "Document the overrun guard and its deployment steps"`

## 후속

- 배포는 사용자가 한다: 마이그레이션 적용, Edge Function 배포, Cron 주기 확인.
- 실제 기기에서 확인: 90분 뒤 경고 알림, 그 30분 뒤 정지 알림, 정지 알림이 경고 알림을 대체하는지.
