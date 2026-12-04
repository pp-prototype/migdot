# 익스큐셔너 집행 창 돋보기 감시 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

- 작성일 2026-12-04 (Asia/Seoul)
- 상태 Task 1·2·4 완료(2026-12-04) · Task 3(그림 반영)은 시트 도착 대기

**Goal:** 집행 창을 30분 동안 진정시키지 않으면 집행관이 돋보기로 기웃거리며 감시하고, 터치(클릭·키보드)하면 진정 연출 뒤 평소 동작으로 돌아간다.

**Architecture:** 감시 판정은 `watchBehavior.ts`의 순수 함수로 두고, 감시·진정 상태와 프레임 전환은 `WatchStage`가 집행 창 타이머로 관리한다. 새 그림이 오기 전에는 논리 프레임 이름(`data-frame`)은 그대로 두고 이미지 파일만 대체 그림(`glare`, `ledger-2`)으로 보여 준다.

**Tech Stack:** React 19, CSS Modules, Playwright(`context().clock`), Node 그림 정리 스크립트(Playwright Chromium).

**Spec:** `docs/meetings/2026-12-04-executioner-watch-peek-design.md`

## 배경

설계는 사용자 승인을 받았다(2026-12-04). 현재 브랜치 `feature/executioner-overrun` 위에서 작업한다(감시가 넘침 확인과 우선순위로 얽힌다).

## Global Constraints

- `PEEK_AFTER_MS = 30 * 60_000`. 기준점은 창이 열린(=`WatchStage`가 마운트된) 시각 또는 마지막 진정 시각.
- 우선순위: 완료 도장(`finishing`) > 넘침 확인(`asking`) > 진정 연출(`calm`) > 감시(`peek`) > 평소 동작.
- 감시 프레임 순서: `peek-raise` 1컷 뒤 [`peek-left`, `peek-center`, `peek-right`, `peek-center`] × 4 + `peek-glint`를 되풀이(raise는 다시 나오지 않음). 간격 450ms.
- 진정 프레임: `peek-lower` → `calm-nod`, 각 500ms, 끝나면 평소 동작으로.
- 움직임 줄이기: 감시 중에는 `peek-center` 정지 한 컷, 진정은 `calm-nod` 한 컷을 1초간.
- 대체 그림: `peek-raise/left/center/right/glint` → `glare.png`, `peek-lower`·`calm-nod` → `ledger-2.png`. `data-frame`은 항상 논리 이름.
- 진정 버튼 접근성 이름: `집행관 진정시키기`. 감시 중이고 `asking`·`finishing`이 아닐 때만 존재한다.
- 무대 표식: 감시 중 `data-action="peek"`, 진정 중 `data-action="calm"`(움직임 줄이기에서도 같다).

## Review Focus

1. 감시 중에 마우스를 올려 오버레이가 나타나도 집행관 클릭이 버튼에 닿아야 한다 → Task 2 테스트 `오버레이가 보여도 집행관을 잡을 수 있다`.
2. 넘침 확인 중에는 진정 버튼이 없어야 하고, 답한 뒤 감시로 돌아가야 한다 → Task 2 테스트 `넘침 확인이 감시보다 먼저다`.
3. 진정 뒤 다시 30분이 지나면 또 감시해야 한다(기준점 갱신) → Task 2 테스트 `잡으면 진정하고 30분 뒤 다시 감시한다`.
4. 다른 과업으로 바뀌면 방치 시간이 처음부터 세어진다(`WatchWindow`의 `key` 변경) → Task 2 테스트 `과업이 바뀌면 30분을 처음부터 센다`.
5. 감시 중 평소 동작 타이머가 남아 프레임이 바뀌면 안 된다 → Task 2 테스트 `감시 중에는 다른 동작으로 바뀌지 않는다`.

---

### Task 1: 감시 판정 규칙

**Files:**
- Modify: `src/modules/execution-tracker/watchBehavior.ts`
- Test: `tests/executioner-watch.spec.ts` (파일 위쪽 순수 함수 테스트 영역)

**Interfaces:**
- Produces: `export const PEEK_AFTER_MS: number`, `export function peekDue(since: number, now: number): boolean` (`now - since >= PEEK_AFTER_MS`).

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test('방치 30분이 되면 감시한다', () => {
  expect(PEEK_AFTER_MS).toBe(30 * MIN)
  expect(peekDue(1_000, 1_000 + 30 * MIN - 1)).toBe(false)
  expect(peekDue(1_000, 1_000 + 30 * MIN)).toBe(true)
})
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/executioner-watch.spec.ts -g "방치 30분"` → import 오류로 FAIL
- [ ] **Step 3: `PEEK_AFTER_MS`, `peekDue` 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS
- [ ] **Step 5: 커밋** — `Add the 30-minute peek rule for the watch window`

### Task 2: 감시·진정 연출과 진정 버튼 (대체 그림)

**Files:**
- Modify: `src/modules/execution-tracker/WatchStage.tsx`
- Modify: `src/modules/execution-tracker/watch.module.css`
- Test: `tests/executioner-watch.spec.ts` (`집행 창 (체험 모드)` describe 안)

**Interfaces:**
- Consumes: `peekDue`, `PEEK_AFTER_MS` (Task 1).
- Produces: `WatchStage` 내부 상수 `ART_READY: ReadonlySet<string>`(처음엔 빈 집합)과 `spriteFile(name: string): string` — 준비된 그림이면 그 이름, 아니면 Global Constraints의 대체 이름. Task 3이 `ART_READY`만 채운다.

구현 메모:
- 상태: `since`(ref, 마운트 시 `Date.now()`), `peeking: boolean`, `calming: boolean`. 1초 간격 `win.setInterval`로 `peekDue(since, Date.now())`를 보고 `peeking`을 켠다(진정 중·감시 중이면 건너뜀).
- `Pose`에 `'peek' | 'peek-still' | 'calm' | 'calm-still'` 추가. 포즈 결정은 Global Constraints 우선순위대로, 움직임 줄이기면 `-still` 변형.
- 평소 동작 루프 effect의 중단 조건에 `peeking || calming`을 더한다.
- 진정: 버튼 클릭 → `peeking=false`, `calming=true`, 1000ms 뒤(창 타이머) `calming=false`, `since=Date.now()`.
- 접근성: `aria-hidden`을 무대 루트에서 빼고 `img`와 `.seal`에 붙인다. 진정 버튼은 `.actor` 안에서 그림 전체를 덮는 투명 버튼(`.calm`)으로 둔다. 포커스 링은 보이게 한다.
- CSS: `.header, .actions { pointer-events: none }`, `.actions button { pointer-events: auto }`.

- [ ] **Step 1: 실패하는 테스트 작성** — 모두 `await page.context().clock.install()` 후 `startWatched`. 감시 프레임 집합 `PEEK = /^peek-(raise|left|center|right|glint)$/`.

```ts
test('29분에는 감시하지 않고 30분이 지나면 감시한다', async ({ page }) => {
  await page.context().clock.install()
  const { watch } = await startWatched(page, '감시 대기')
  await page.context().clock.fastForward('29:00')
  await expect(watch.locator('[data-action="peek"]')).toHaveCount(0)
  await page.context().clock.fastForward('01:05')
  await expect(watch.locator('[data-action="peek"]')).toHaveCount(1)
  await expect(watch.locator('img[data-frame]')).toHaveAttribute('data-frame', PEEK)
  await expect(watch.locator('img[data-frame]')).toHaveAttribute('src', /glare\.png$/)
})
test('감시 중에는 다른 동작으로 바뀌지 않는다', /* 30:05 뒤 250ms 간격 12번 data-action === 'peek' */)
test('잡으면 진정하고 30분 뒤 다시 감시한다', async ({ page }) => {
  // 30:05 → 버튼 '집행관 진정시키기' 클릭 → data-action="calm", data-frame peek-lower|calm-nod
  // → fastForward 2초 → peek·calm 모두 0개, 버튼 0개
  // → fastForward 29:00 → peek 0개 → fastForward 01:05 → peek 1개
})
test('키보드로 진정시킬 수 있다', /* 버튼 focus() 후 Enter → data-action="calm" */)
test('오버레이가 보여도 집행관을 잡을 수 있다', /* 220×170, 30:05, mouse.move(110,85)로 오버레이 표시 후 버튼 click() 성공 → calm */)
test('넘침 확인이 감시보다 먼저다', async ({ page }) => {
  // 01:30:05 → '아직 집행 중인가?' 보임, data-frame glare, data-action="glare", 진정 버튼 0개
  // → '계속 집행' 클릭 → data-action="peek", 진정 버튼 1개
})
test('과업이 바뀌면 30분을 처음부터 센다', /* 20:00 뒤 둘째 과업 시작 → 20:00 → peek 0개 → 10:05 → peek 1개 */)
test('움직임 줄이기에서도 감시하고 잡으면 진정한다', /* reducedMotion reduce, 30:05 → data-frame 'peek-center'가 2초간 유지, 버튼 클릭 → 'calm-nod' */)
```

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/executioner-watch.spec.ts -g "감시|진정|잡을|넘침 확인이|30분을 처음"` → FAIL
- [ ] **Step 3: 구현** (위 구현 메모)
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, 이어서 `npx playwright test tests/executioner-watch.spec.ts tests/execution-cloud.spec.ts` 전체 PASS
- [ ] **Step 5: 화면 확인** — 220×170에서 감시·진정 상태 스크린샷을 scratchpad에 남겨 직접 본다(테스트 파일에는 남기지 않음)
- [ ] **Step 6: 변경 파일 lint·타입체크·빌드** — `npx eslint <변경 파일> && npx tsc -b && npm run build` 통과(`npm run check`의 기존 lint 오류 603개는 이 작업과 무관하며 개수가 늘지 않았는지 확인), `git checkout -- tsconfig.tsbuildinfo`
- [ ] **Step 7: 커밋** — `Peek at the user after 30 idle minutes until they calm the executioner`

### Task 3: 돋보기 그림 반영 (그림 도착 후)

선행 조건: 사용자가 `src/modules/execution-tracker/executioner_watch_peek.png`(가로 7프레임, 설계 5절 순서)를 저장했다. 없으면 이 Task는 건너뛰고 후속에 남긴다.

**Files:**
- Modify: `scripts/executioner-watch-sprites.mjs` — `sheets`에 `peek: ['peek-raise', 'peek-left', 'peek-center', 'peek-right', 'peek-glint', 'peek-lower', 'calm-nod']` 추가
- Create: `public/executioner/{peek-raise,peek-left,peek-center,peek-right,peek-glint,peek-lower,calm-nod}.png`
- Modify: `src/modules/execution-tracker/WatchStage.tsx` — `ART_READY`에 7개 이름
- Modify: `tests/executioner-watch.spec.ts` — Task 2 첫 테스트의 `src` 기대값을 `/peek-[a-z]+\.png$/`로

- [ ] **Step 1: 테스트 기대값 변경 후 실패 확인**
- [ ] **Step 2: `node scripts/executioner-watch-sprites.mjs` 실행, 7장 생성 확인(54×63 RGBA)**
- [ ] **Step 3: 기존 포즈와 한 줄로 이어 붙인 비교 이미지로 머리 크기·발 높이·색 검수.** 렌즈 속 얼굴이 캐릭터와 어긋나면 사용자에게 보여 주고 재생성을 요청한다
- [ ] **Step 4: `ART_READY` 채우고 테스트 PASS**
- [ ] **Step 5: 커밋** — `Draw the executioner's magnifier peek`

### Task 4: 문서

**Files:**
- Modify: `docs/documentations/execution-tracker/overview.md` (`## 집행 창` 절에 감시·진정 설명 한 문단)
- Create: `docs/updates/2026-12-04-executioner-watch-peek.md` (변경 사항·검증 결과, 그림 반영 여부 명시)
- Modify: `docs/meetings/2026-12-04-executioner-watch-peek-design.md`, 이 계획 — 상태 줄 갱신

- [ ] **Step 1: 문서 작성**
- [ ] **Step 2: 커밋** — `Document the executioner's magnifier peek`
