# 익스큐셔너 집행 창 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

- 작성일 2026-12-04 (Asia/Seoul)
- 상태 구현 완료(2026-12-04) · 실제 Chrome 확인 대기

**Goal:** 집행을 시작하면 Document Picture-in-Picture 창을 열어, 익스큐셔너가 분주하게 움직이며 과업 이름·경과 시간을 보여주고 창에서 바로 멈춤·완료할 수 있게 한다.

**Architecture:** 동작 선택은 순수 함수(`watchBehavior.ts`)로 분리해 테스트로 고정한다. `useWatchWindow` 훅이 PiP 창을 열고 스타일을 복사하며, `WatchWindow` 컴포넌트를 `createPortal`로 그 창에 그린다. `Experience`(체험)와 `CloudTracker`(실제 저장)가 같은 훅과 컴포넌트를 쓰고, 창의 버튼은 각자의 기존 멈춤·완료 함수를 그대로 부른다.

**Tech Stack:** React 19(`createPortal`), Document Picture-in-Picture API, CSS Modules, Playwright(`channel: 'chrome'`).

**Spec:** `docs/meetings/2026-12-04-executioner-watch-window-design.md` · 그림: `docs/meetings/2026-12-04-executioner-watch-sprite-brief.md`

## 배경

설계는 사용자 승인을 받았다(2026-12-04). 그림 10장(`run-1~4`, `polish-1~2`, `breathe`, `glare`, `ledger-1~2`)은 이미 `public/executioner/`에 54×63으로 들어가 있다. 기존 `stamp-ready`·`stamp`·`idle`도 같은 곳에 있다.

## Global Constraints

- 지원 판별은 `'documentPictureInPicture' in window`. 없으면 창 관련 UI를 렌더하지 않는다.
- `documentPictureInPicture.requestWindow()`는 클릭 처리 안에서 **첫 `await` 전에** 호출한다. 「시작하기」는 창을 먼저 열고 저장하고, 저장이 실패하면 창을 닫는다.
- **창 안의 모든 타이머(시계 1초 갱신, 동작 스케줄, 프레임 전환)는 PiP 창 객체의 `win.setTimeout`/`win.setInterval`/`win.requestAnimationFrame`으로 돌린다.** 메인 탭이 가려지면 메인 창 타이머는 Chrome이 늦추기 때문이다.
- 경과 시간은 `elapsedTime(task.elapsed_ms, task.running_since, now)`(`taskSession.ts`)로 계산하고 `HH:MM:SS`로 표시한다.
- 창 요청 크기 `{ width: 320, height: 180 }`. 바탕 `#17161a`, 강조 `#e2b65c`, 글자 `#f2eee6`.
- 스프라이트는 `${import.meta.env.BASE_URL}executioner/<이름>.png`, 2배(108×126), `image-rendering: pixelated`. 왼쪽 이동은 `scaleX(-1)`.
- 움직임 줄이기(`win.matchMedia('(prefers-reduced-motion: reduce)')`)이면 `idle` 고정, 시계만 갱신.
- 완료 연출: `stamp-ready` 240ms → `stamp` + 「집행 완료」 텍스트, 합계 1400ms 후 창 닫기.
- 사용자에게 보이는 문구는 한국어. 커밋 메시지는 영어.

## Review Focus

1. **메인 창을 내린 채 6분 이상 지남** → 시계와 캐릭터가 계속 매초·매 프레임 움직여야 한다. Task 3에서 모든 타이머가 `win`의 것임을 검사하는 테스트를 둔다.
2. **창에서 완료를 눌렀는데 클라우드 저장 실패** → 창이 닫히지 않고 창 안에 오류 문구, 버튼 재활성화. Task 5 테스트.
3. **사용자가 PiP 창을 직접 닫음** → 집행은 계속되고, 집행 중 과업 카드에 「집행 창 열기」가 나타난다. Task 4 테스트.
4. **창이 열린 채 메인에서 다른 과업 시작** → 창을 새로 열지 않고 과업 이름이 바뀐다. Task 4 테스트.
5. **새로고침 후 이미 집행 중** → 창은 자동으로 열리지 않고 「집행 창 열기」 버튼만 보인다. Task 5 테스트.

## 파일 구조

| 파일 | 책임 |
|---|---|
| `src/modules/execution-tracker/watchBehavior.ts` (신규) | 순수 함수: 동작 선택, 단계 계산, 시간 표시 |
| `src/modules/execution-tracker/WatchStage.tsx` (신규) | 동작을 스프라이트·위치로 그리는 무대 |
| `src/modules/execution-tracker/WatchWindow.tsx` (신규) | `useWatchWindow` 훅 + 창 내용 컴포넌트 |
| `src/modules/execution-tracker/watch.module.css` (신규) | 창과 무대 스타일 |
| `src/modules/execution-tracker/Experience.tsx` (수정) | 체험 모드 연결 |
| `src/modules/execution-tracker/CloudTracker.tsx` (수정) | 실제 저장 모드 연결 |
| `tests/executioner-watch.spec.ts` (신규) | 순수 함수 테스트 + 체험 모드 화면 테스트 |
| `tests/execution-cloud.spec.ts` (수정) | 클라우드 모드 테스트 1개 추가 |

## 결정 (작업)

### Task 1: 동작 선택 순수 함수

**Files:**
- Create: `src/modules/execution-tracker/watchBehavior.ts`
- Test: `tests/executioner-watch.spec.ts`

**Interfaces:**
- Produces:
  - `export type WatchAction = 'run' | 'jump' | 'polish' | 'breathe' | 'glare' | 'ledger' | 'stamp'`
  - `export type WatchStep = { action: WatchAction; durationMs: number; pauseMs: number; toX: number }` — `toX`는 무대 폭 기준 0~1 위치. 이동하지 않는 동작은 현재 `x`를 그대로 돌려준다.
  - `export function watchLevel(elapsedMs: number): 0 | 1 | 2` — 25분 미만 0, 50분 미만 1, 이상 2
  - `export function nextWatchStep(input: { elapsedMs: number; previous: WatchAction | null; x: number; random: () => number }): WatchStep`
  - `export function formatElapsed(ms: number): string` — `HH:MM:SS`, 음수는 0

값(설계 4절):

| 항목 | 값 |
|---|---|
| 쉬는 틈 `pauseMs` | 단계 0: 800~1500, 1: 400~1000, 2: 0~500 |
| 째려보기 가중치 | 단계 0: 1, 1: 2, 2: 3 (다른 제자리 동작은 각 1) |
| 이동 비율 | 직전이 제자리 동작이면 0.6 확률로 `run` 또는 `jump`(run:jump = 3:1). 직전이 이동이면 제자리 동작 |
| 길이 | polish 2000~3000, breathe 1500~2000, glare 1500~2500, ledger 2000~3000, stamp 1500, jump 500, run = 거리 × 2500ms(폭 전체를 2.5초) |
| run 목적지 | 현재 `x`에서 0.3 이상 떨어진 0.05~0.95 사이 값 |

- [ ] **Step 1: 실패하는 테스트 작성** — Playwright 페이지 없이 순수 함수만 검사하는 `test` 블록(기존 `tests/tracker.spec.ts:78`과 같은 방식). 시드 난수 `mulberry32(seed)`를 테스트 파일 안에 둔다.

```ts
test('집행 창 동작은 같은 동작을 연달아 고르지 않는다', () => {
  const random = mulberry32(1); let previous: WatchAction | null = null; let x = 0.5
  for (let i = 0; i < 2000; i++) { const s = nextWatchStep({ elapsedMs: 0, previous, x, random }); expect(s.action).not.toBe(previous); previous = s.action; x = s.toX }
})
test('경과 시간이 길수록 쉬는 틈이 짧아진다', () => {
  for (const [ms, lo, hi] of [[0, 800, 1500], [30 * 60e3, 400, 1000], [60 * 60e3, 0, 500]]) /* 500회 샘플 */ expect(pauseMs).toBeGreaterThanOrEqual(lo) /* 와 toBeLessThanOrEqual(hi) */
})
test('오래 집행할수록 째려보기가 늘어난다', () => { /* 단계 0과 2에서 각 3000회, glare 비율(2) > 비율(0) × 1.8 */ })
test('제자리 동작 뒤에는 절반 이상 위치를 옮긴다', () => { /* 직전이 polish일 때 3000회 중 run|jump 비율 ≥ 0.5, run의 |toX - x| ≥ 0.3, 0.05 ≤ toX ≤ 0.95 */ })
test('경과 시간 표시', () => { expect(formatElapsed(0)).toBe('00:00:00'); expect(formatElapsed(3_723_000)).toBe('01:02:03'); expect(formatElapsed(-5)).toBe('00:00:00') })
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/executioner-watch.spec.ts` → 모듈 없음으로 FAIL
- [ ] **Step 3: `watchBehavior.ts` 구현** — 위 값 그대로. 외부 import 없음.
- [ ] **Step 4: 통과 확인** — 같은 명령, 5개 PASS
- [ ] **Step 5: 커밋** — `git commit -m "Add executioner watch-window behaviour rules"`

### Task 2: 무대 컴포넌트

**Files:**
- Create: `src/modules/execution-tracker/WatchStage.tsx`, `src/modules/execution-tracker/watch.module.css`
- Test: `tests/executioner-watch.spec.ts`(Task 4에서 화면으로 검사)

**Interfaces:**
- Consumes: `nextWatchStep`, `WatchAction`(Task 1)
- Produces: `export default function WatchStage({ win, elapsedMs, finishing }: { win: Window; elapsedMs: number; finishing: boolean })`
  - 루트에 `data-action={현재 동작}`, `data-reduced={true|undefined}`, 스프라이트 `img`에 `data-frame={파일 이름}`을 둔다(테스트용).

프레임표(설계 5절): run `run-1..4` 120ms 반복 / jump `run-2` + `translateY(-12px)` / polish `polish-1,2` 200ms / breathe `breathe` 600ms → `polish-1,2` / glare `glare` 고정 + `scale(1.15)` / ledger `ledger-1` 400ms → `ledger-2` / stamp `stamp-ready`,`stamp` 160ms 반복.

- [ ] **Step 1: 구현** — 스케줄은 `win.setTimeout`으로만 돌린다. 위치는 `left: calc(x * (100% - 108px))`에 `transition: left <durationMs>ms linear`(run). 방향은 `toX < x`이면 반전. `finishing`이면 스케줄을 멈추고 `stamp-ready` 240ms → `stamp`. 움직임 줄이기면 `idle`만.
- [ ] **Step 2: `npm run check` 통과 확인** (화면 검증은 Task 4)
- [ ] **Step 3: 커밋** — `git commit -m "Add executioner watch stage"`

### Task 3: 창 훅과 창 내용

**Files:**
- Create: `src/modules/execution-tracker/WatchWindow.tsx`
- Modify: `src/modules/execution-tracker/watch.module.css`
- Test: `tests/executioner-watch.spec.ts`

**Interfaces:**
- Consumes: `WatchStage`(Task 2), `formatElapsed`(Task 1), `elapsedTime`(`taskSession.ts`), `TaskSession`
- Produces:
  - `export function useWatchWindow(): { supported: boolean; win: Window | null; open: () => Promise<Window | null>; close: () => void }` — `open`은 동기적으로 `requestWindow({ width: 320, height: 180 })`를 호출하고, 메인 문서의 `style`·`link[rel=stylesheet]`를 복사(`link`는 절대 `href`로)하고, `pagehide`에서 `win`을 `null`로. 이미 열려 있으면 그 창을 돌려준다. 언마운트 시 닫는다.
  - `export function WatchWindow(props: { win: Window; title: string; stepTitle?: string; session: TaskSession; busy: boolean; onPause: () => Promise<boolean> | boolean; onComplete: () => Promise<boolean> | boolean; onDone: () => void })` — `createPortal`로 `win.document.body`에 그린다. 완료가 `true`면 `finishing` 1400ms 후(`win.setTimeout`) `onDone()`. 멈춤이 `true`면 곧바로 `onDone()`. 둘 중 하나가 `false`면 창 안에 `role="alert"` 「저장하지 못했습니다. 메인 화면을 확인하세요.」. 목표 시간(`session.target_minutes`) 초과 시 시간에 `data-over` 표시.
  - 버튼 접근 이름: 「멈춤」, 「완료」. 시간은 `<time aria-label="집행 시간">`.

- [ ] **Step 1: 구현** — 위 시그니처대로.
- [ ] **Step 2: `npm run check` 통과 확인**
- [ ] **Step 3: 커밋** — `git commit -m "Add executioner watch window hook and content"`

### Task 4: 체험 모드 연결과 화면 테스트

**Files:**
- Modify: `src/modules/execution-tracker/Experience.tsx`
- Test: `tests/executioner-watch.spec.ts`

**Interfaces:**
- Consumes: `useWatchWindow`, `WatchWindow`(Task 3)

연결:
- 「시작하기」 `onClick`에서 지원되고 창이 없으면 `void watch.open()`을 먼저 부르고 기존 `change(...)`. 실행 단위 「시작」(`changeStep('start_step')`)도 같다.
- `current`가 있고 `watch.win`이 있으면 `<WatchWindow win title={current.title} stepTitle={활성 단위 이름} session={current} busy={false} onPause={() => (기존 잠시 멈추기 change, true)} onComplete={() => (complete(current), true)} onDone={watch.close} />`.
- `current`가 없어지면 `watch.close()`. 단, 완료 연출 중(`finishing`)에는 `onDone`이 닫는다. `WatchWindow`가 마지막 과업 값을 들고 있도록 `Experience`에서 완료 직전 과업을 별도 상태로 기억한다.
- 집행 중 과업 카드에 지원되고 창이 없을 때 「집행 창 열기」 버튼(`ActionButton icon="play"`, `visibleLabel`).

가짜 PiP(테스트 파일 안 헬퍼 `stubPip(page)`): `addInitScript`로 `window.documentPictureInPicture = { window: null, requestWindow: ({ width, height }) => Promise.resolve(window.open('', '_blank', \`popup,width=${width},height=${height}\`)) }`. 창은 `page.waitForEvent('popup')`으로 받는다.

- [ ] **Step 1: 실패하는 테스트 작성** (5177, 기존 `tracker.spec.ts`의 체험 흐름으로 과업 하나 등록 후)

```ts
test('시작하면 집행 창이 열리고 창에서 완료하면 메인에 반영되고 닫힌다', ...)
  // popup에 과업 이름, time[aria-label="집행 시간"]이 00:00:0x, [data-action] 존재
  // popup의 「완료」 → popup에 「집행 완료」 → popup close 이벤트 → 메인 과업에 「집행 완료」
test('창에서 멈추면 메인의 실행이 해제되고 창이 닫힌다', ...)
test('창을 직접 닫아도 집행은 계속되고 집행 창 열기로 다시 연다', ...)
  // popup.close() → 메인에 「지금 실행하는 일」 유지, 「집행 창 열기」 클릭 → 새 popup
test('창이 열린 채 다른 과업을 시작하면 창 내용만 바뀐다', ...)
  // 두 번째 과업 시작 → 새 popup 이벤트 없음(waitForEvent 타임아웃 1초 기대), 기존 popup 제목 변경
test('창의 타이머는 창 객체의 것을 쓴다', ...)
  // popup 열린 뒤 메인 page.evaluate로 window.setTimeout/setInterval/requestAnimationFrame을 no-op으로 교체 → 2.5초 후 popup의 집행 시간이 2초 이상 증가, data-action이 바뀜
test('움직임 줄이기면 idle만 보인다', ...)  // page.emulateMedia({ reducedMotion: 'reduce' }) 후 popup의 img[data-frame="idle"], 3초 동안 data-action 불변
test('PiP를 지원하지 않으면 집행 창 버튼이 없다', ...)  // stub 없이 시작 → popup 없음, 「집행 창 열기」 없음
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/executioner-watch.spec.ts` → 화면 테스트 FAIL
- [ ] **Step 3: `Experience.tsx` 연결 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 전부 PASS, `npx playwright test tests/tracker.spec.ts` 회귀 PASS
- [ ] **Step 5: 커밋** — `git commit -m "Open the executioner watch window from the preview tracker"`

### Task 5: 실제 저장 모드 연결

**Files:**
- Modify: `src/modules/execution-tracker/CloudTracker.tsx:49-90`
- Test: `tests/execution-cloud.spec.ts`

**Interfaces:**
- Consumes: Task 3, 기존 `change(command, payload, message): Promise<boolean>`(`useWorkspace.ts:42`), `finish(task)`(`CloudTracker.tsx:49`)

연결:
- 「시작하기」(`start_task`, 비활성 과업일 때)와 실행 단위 시작에서 `const opening = watch.supported && !watch.win ? watch.open() : null`을 먼저 부르고 `const ok = await change(...)`. `!ok`이면 `void opening?.then(w => w?.close())`.
- `onPause`: `change('start_task', { id }, '집중 대상을 해제했습니다.')`. `onComplete`: `finish(task)`가 `boolean`을 돌려주도록 고친다(`change` 결과 반환). `busy`는 `useWorkspace`의 `busy`.
- 「집행 창 열기」 버튼은 Task 4와 같은 조건과 문구. `readOnly`(마감)면 숨김.

- [ ] **Step 1: 실패하는 테스트 작성** — 기존 `setup(page)`와 `controls`를 쓰고 가짜 PiP를 이 파일에도 둔다(Task 4 헬퍼를 `tests/helpers/pip.ts`로 옮겨 두 파일이 import).

```ts
test('집행 창에서 완료를 저장하고 실패하면 창을 유지한다', ...)
  // 과업 등록 → 시작 → popup 열림
  // controls.conflict = true → popup 「완료」 → popup에 role=alert, popup 열린 상태 유지, 버튼 다시 활성
  // 메인 「최신 기록 불러오기」 → popup 「완료」 → popup 닫힘, 메인 「오늘 완료한 과업」에 표시
test('새로고침 뒤 집행 중이면 창은 열리지 않고 집행 창 열기만 보인다', ...)
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/execution-cloud.spec.ts -g "집행 창"` → FAIL
- [ ] **Step 3: `CloudTracker.tsx` 연결 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npx playwright test tests/execution-cloud.spec.ts` 전체 회귀 PASS
- [ ] **Step 5: 커밋** — `git commit -m "Open the executioner watch window from the cloud tracker"`

### Task 6: 확인과 문서

**Files:**
- Modify: `docs/documentations/execution-tracker/`의 사용 문서(집행 창 절 추가)
- Create: `docs/updates/2026-12-04-executioner-watch-window.md`
- Modify: `docs/meetings/2026-12-04-executioner-watch-window-plan.md`(상태)

- [ ] **Step 1:** `npm run check` → lint·typecheck·build 모두 통과
- [ ] **Step 2:** `npm run test:ui` → 전체 PASS (실행 중인 dev 서버는 먼저 종료)
- [ ] **Step 3:** Playwright MCP로 `npm run dev:local`을 열어 1440px·400px에서 과업 카드의 「집행 창 열기」 배치 확인, 가짜 PiP popup을 320×180 스크린샷으로 확인
- [ ] **Step 4:** 문서 작성. 사용 문서에는 지원 브라우저(Chrome·Edge), 창이 닫히는 때, 움직임 줄이기 동작을 적는다. 업데이트 기록은 기존 `docs/updates/` 형식(변경일·대상·기록 커밋·변경 사항·검증 결과)
- [ ] **Step 5: 커밋** — `git commit -m "Document the executioner watch window"`

## 후속

- 실제 Chrome에서 사용자가 한 번 확인: 창이 다른 앱 위에 뜨는지, 메인 창을 내린 채 6분 이상 지나도 시계와 캐릭터가 계속 움직이는지.
- 다른 모듈로 이동해도 창을 유지하려면 훅을 공통 셸로 올린다(설계 6절, 이번 범위 밖).
