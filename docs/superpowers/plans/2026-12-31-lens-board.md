# 렌즈 1단계: 보드와 규칙 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 렌즈 모듈을 새로 만든다. 프로젝트 보드에서 숙제를 눌러 짬을, 업적을 깨 레벨을 올리고, 깬 업적에 사진을 붙인다. 프로젝트와 카드는 직접 만든다. AI 초안은 2단계에서 한다.

**Architecture:** 규칙은 서버(3단계 푸시)와 함께 쓰도록 `supabase/functions/_shared/lens.ts`에 순수 함수로 둔다. 저장은 다른 모듈처럼 계정당 작업공간 JSON 한 줄(`lens_workspaces`, revision으로 충돌 감지)이고, 사진은 비공개 버킷에 둔다. 화면은 `src/modules/lens/`에 두고, 로컬 미리보기(`status === 'preview'`)에서는 샘플을 메모리에만 둔다.

**Tech Stack:** React 19, React Router 7, CSS module, Supabase JS, Playwright(규칙 테스트와 UI 테스트 모두), PGlite(`npm run test:access`)

**Spec:** `docs/superpowers/specs/2026-12-31-lens-design.md` · 서비스 카드 `docs/development/lens/service-card.md` · 시안 `.superpowers/brainstorm/12976-1798696814/content/lens-home-v5.html`

## 배경 · 검토 · 결정 (회의록 형식)

- **배경:** [렌즈 서비스 카드 대담](../../meetings/2026-12-31-lens-card.md)에서 렌즈가 목표 설계실을 대신하기로 했고, 설계가 승인됐다. 설계의 세 단계 가운데 1단계(보드와 규칙)를 만든다.
- **검토:** 설계 5.7은 테이블 여러 개를 적었지만 이름과 구조는 만드는 사람에게 맡겼다. 이 저장소의 앱은 모두 계정당 작업공간 JSON 한 줄을 쓴다(`hangjeok_workspaces`, `goal_keeper_workspaces`). 오늘의 점 트리거, 충돌 감지, 로컬 미리보기가 모두 그 방식에 맞춰져 있다.
- **결정:** `lens_workspaces` 한 줄에 프로젝트 배열을 담는다. 사진은 `lens-photos` 버킷에 둔다. 규칙은 `_shared/lens.ts`에 둔다. 2단계의 AI 초안도 같은 `Project` 모양을 만들어 낸다.
- **후속:** 2단계(AI 초안, `lens-path`), 3단계(주간 결산, 멈춤·정체 알림, 푸시, 오늘 카드, 아카이브, 목표 설계실 은퇴, 디자인 기준서 표)

## Global Constraints

- 모듈 ID `lens`, 경로 `/lens`, 제목 `렌즈`, `kind: 'app'`, `access: 'restricted'`
- 레벨은 업적으로만 오른다. 숙제는 짬만 채운다.
- 화면 문구에서 진행 칸을 "점"이라 부르지 않는다. "칸"이라 쓴다(디자인 기준 B2).
- 왼쪽 아래 모서리에는 고정 요소를 두지 않는다(B1). 토스트는 오른쪽 아래, 모바일에서는 아래 가운데에 둔다.
- 모바일 400×860 첫 화면에서 보드 카드를 하나 이상 누를 수 있어야 한다(S1-⑥).
- 앱을 여는 것만으로 저장하지 않는다.
- 픽셀 글꼴은 `@fontsource/press-start-2p`로 모듈 안에서 불러온다. 외부 CDN은 쓰지 않는다. 영문 딱지와 숫자에만 쓴다.
- 스팀과 게임의 실제 리소스(로고, 보스 그림)는 쓰지 않는다. 도트 그림은 코드로 직접 그린다.
- 시스템 문장은 `[SYSTEM]`으로 시작하고 사실만 말한다. 탓하거나 다그치는 말은 넣지 않는다.
- 날짜는 서울 날짜 `YYYY-MM-DD`(`seoulDay`), 시각은 ISO 문자열이다.
- 커밋 메시지 끝에는 이 세션의 시스템이 알려 주는 `Co-Authored-By` 줄을 붙인다. 커밋은 이 계획의 단계에서만 한다.

## Review Focus

1. **같은 숙제를 한 주에 두 번 누름(빠른 두 번 탭 포함):** 짬은 한 번만 오른다. → Task 1 `press`의 멱등 테스트, Task 4 UI에서 두 번 클릭 테스트
2. **리셋 요일 경계:** 리셋 요일 당일은 새 주기다. 그 전날 누른 숙제는 리셋 당일에 다시 누를 수 있다. → Task 1 `periodStart` 테스트
3. **업적을 되돌렸을 때:** 레벨이 내려가지만 초점 달성 기록과 사진은 남는다. 다시 깨면 사진이 다시 보인다. → Task 1 `unclear` 테스트, Task 5 테스트
4. **카드를 지웠는데 기록이 남은 경우:** 지운 숙제의 누름은 짬 개수에는 남고 시간에는 0으로 계산된다. 지운 업적의 깸은 레벨에서 빠진다. 다른 업적의 선행에서도 빠진다. → Task 1 테스트, Task 6 편집기의 지우기
5. **저장 충돌(다른 기기에서 먼저 저장):** 최신 작업공간을 불러오고 알림을 띄운다. 누른 내용은 사라졌다고 알려 다시 누르게 한다. → Task 3 `saveWorkspace`가 `WorkspaceConflict`를 던지는 경로. 화면 처리는 Task 4

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `supabase/functions/_shared/lens.ts` | 타입, 작업공간 읽기, 모든 규칙(순수 함수), 시스템 문장 |
| `supabase/migrations/202612310001_lens.sql` | 모듈 등록, `lens_workspaces`, RLS, `lens-photos` 버킷, 오늘의 점 트리거 |
| `supabase/tests/lens.sql`, `lens-photos.sql`, `lens-activity.sql` | DB 권한 테스트 |
| `src/modules/lens/storage.ts` | 불러오기·저장(충돌 감지), 사진 올리기·서명·지우기 |
| `src/modules/lens/samples.ts` | 미리보기 샘플: 메이플, 일렉기타 |
| `src/modules/lens/sprites.ts` | `sprite()`, 아이콘 키별 도트 그림, 유형별 색·장면 |
| `src/modules/lens/LensPage.tsx` | 불러오기·저장 상태, 라우트(라이브러리, 보드, 만들기, 고치기) |
| `src/modules/lens/Board.tsx` | 대시보드 + 카드 보드 + 토스트 |
| `src/modules/lens/Tiles.tsx` | 숙제 카드, 업적 카드(포착 포함) |
| `src/modules/lens/Library.tsx` | 프로젝트 목록 |
| `src/modules/lens/Editor.tsx` | 프로젝트와 카드 만들기·고치기 |
| `src/modules/lens/lens.module.css` | 시안 v5의 색과 크기 |
| `tests/lens.spec.ts` | 규칙 테스트 + UI 테스트 |

---

### Task 1: 규칙 핵심 (타입, 주기, 레벨, 짬, 누르기, 깨기)

**Files:**
- Create: `supabase/functions/_shared/lens.ts`
- Test: `tests/lens.spec.ts`

**Interfaces:**
- Produces (모두 `lens.ts`에서 export):

```ts
export type Day = string // 'YYYY-MM-DD' 서울 날짜
export type LensType = 'BOSS' | 'SKILL' | 'CREATE' | 'FIRST' | 'FINISH' | 'REACH'
export type Minutes = { min: number; expected: number; max: number }
export type Achievement = { id: string; title: string; type: LensType; reward: number; after: string[]; icon?: string; prep?: number; unlock: string; estimate?: Minutes; confidence?: 'low' | 'mid' | 'high' }
export type Chore = { id: string; title: string; note: string; minutes: number; feeds?: string; icon?: string; wide?: boolean }
export type Press = { chore: string; day: Day; at: string }
export type Clear = { achievement: string; day: Day; at: string; minutes: number | null }
export type Capture = { achievement: string; path: string; at: string }
export type Project = {
  id: string; subject: string; goal: string; createdAt: string; resetWeekday: number /* 0=일 … 6=토 */; weeklyHours: number
  startLevel: number; maxLevel: number; focus: number; focusSetAt: string; status: 'active' | 'paused' | 'closed'
  achievements: Achievement[]; chores: Chore[]; presses: Press[]; clears: Clear[]; captures: Capture[]
  focusHistory: { level: number; reachedAt: string }[]
}
export type LensWorkspace = { version: 1; activeProject: string | null; projects: Project[] }
export const JJ_PER_LEVEL = 10
export function emptyWorkspace(): LensWorkspace
export function readWorkspace(json: unknown): LensWorkspace | null
export function periodStart(day: Day, resetWeekday: number): Day
export function levelOf(p: Project): number
export function jjOf(p: Project): { count: number; level: number; inLevel: number; minutes: number }
export function statusOf(p: Project, id: string): 'cleared' | 'open' | 'locked'
export function prepOf(p: Project, id: string): number
export function choreDone(p: Project, choreId: string, today: Day): boolean
export function press(p: Project, choreId: string, at: Date): Project
export function unpress(p: Project, choreId: string, today: Day): Project
export function clear(p: Project, id: string, at: Date, minutes?: number): Project
export function unclear(p: Project, id: string): Project
export function setFocus(p: Project, level: number, at: Date): Project
```

- [ ] **Step 1: Write the failing tests** in `tests/lens.spec.ts`, `test.describe('렌즈 · 규칙')`. 픽스처 `maple()`은 `startLevel 7, maxLevel 30, focus 10, resetWeekday 4`이다. 업적과 숙제는 아래와 같다.
  - 업적: `sym`(REACH, 보상 1, prep 5), `lucid`(BOSS, 보상 1, prep 4), `will`(BOSS, 보상 2, after `['lucid']`)
  - 숙제: `daily`(feeds `lucid`, 30분), `epic`(feeds `sym`, 20분)
  - 테스트(`at`은 서울 시각으로 만든다):
    - `periodStart('2026-12-31', 4)` → `'2026-12-31'`(목요일 당일이 새 주기), `periodStart('2026-12-30', 4)` → `'2026-12-24'`, `periodStart('2027-01-03', 0)` → `'2027-01-03'`
    - 레벨: `levelOf(maple())` = 7. `lucid`를 깨면 8. `will`은 `lucid` 전에는 `'locked'`이고 그동안 `clear`해도 레벨이 그대로(7)다. 보상 합이 상한을 넘으면 `maxLevel`에서 멈춘다.
    - 짬: `daily`를 같은 주에 두 번 `press`하면 `count` 1이다. 다음 주기(리셋 당일)에 다시 누르면 2다. `jjOf`의 `minutes`는 60이다. 숙제 11번 누르면 `{ level: 1, inLevel: 1 }`이다.
    - `unpress`는 그 주기의 누름만 지운다. 지난 주기 누름은 남는다.
    - `prepOf(p, 'lucid')`는 연결된 숙제의 누름 수이고 `prep`(4)에서 멈춘다. 준비가 덜 차도 `clear`는 된다(`statusOf` → `'cleared'`).
    - 초점: 레벨이 초점 10에 닿는 `clear`에서 `focusHistory`에 `{ level: 10 }`이 한 번 들어간다. 이어서 `unclear`해 레벨이 내려가도 기록은 남는다. 다시 깨도 두 번 들어가지 않는다.
    - `unclear`는 깸만 지우고 `captures`는 그대로 둔다.
    - 지운 카드: `chores`에서 `daily`를 빼도 그 누름은 `count`에 남고 `minutes`에는 더해지지 않는다. `achievements`에서 `lucid`를 빼면 그 깸은 레벨에서 빠지고, `will`의 `after`에 남은 `'lucid'`는 무시해 `will`이 `'open'`이 된다.
    - `readWorkspace({ version: 1, activeProject: null, projects: [] })`는 그대로 돌려준다. `readWorkspace({ version: 2 })`와 `readWorkspace(null)`은 `null`이다.

- [ ] **Step 2: Run to verify failure**
  Run: `npx playwright test tests/lens.spec.ts -g "규칙"`
  Expected: FAIL (`lens.ts` 없음)

- [ ] **Step 3: Implement** `lens.ts`. 위 시그니처를 따른다.
  - `seoulDay`는 `./daily-dots.ts`에서 가져온다. `press`, `clear`는 `at`에서 `day`를 만든다.
  - 요일은 `new Date(day + 'T00:00:00Z').getUTCDay()`로 구한다.
  - `press`는 같은 주기에 이미 눌렀으면 같은 객체를 그대로 돌려준다. `clear`도 잠겼거나 이미 깼으면 그대로 돌려준다.
  - `clear`의 `minutes` 기본값은 `estimate?.expected ?? null`이다.
  - 모든 함수는 새 객체를 돌려주고 인자를 바꾸지 않는다.

- [ ] **Step 4: Run to verify pass** (같은 명령, PASS)

- [ ] **Step 5: Commit** `git add supabase/functions/_shared/lens.ts tests/lens.spec.ts && git commit -m "Add the lens rules: weekly chores fill 짬, cleared achievements raise the level"`

---

### Task 2: 보드 구성, 멈춤·정체, 검사, 시스템 문장

**Files:**
- Modify: `supabase/functions/_shared/lens.ts`
- Test: `tests/lens.spec.ts`

**Interfaces:**
- Consumes: Task 1 전부
- Produces:

```ts
export type Size = 's1' | 's2w' | 's2' | 's4'
export type BoardAchievement = { achievement: Achievement; status: 'cleared' | 'open' | 'locked'; prep: number; size: Size; capture?: Capture }
export type BoardChore = { chore: Chore; done: boolean; size: 's1' | 's2w' }
export function sizeOf(a: Achievement): Size
export function boardOf(p: Project, today: Day): { achievements: BoardAchievement[]; chores: BoardChore[] }
export const IDLE_DAYS = 14
export const STALL_JJ = 20
export function stateOf(p: Project, today: Day): 'active' | 'stalled' | 'idle'
export type Problem = { kind: 'cycle'; ids: string[] } | { kind: 'missing'; id: string; ref: string } | { kind: 'reward'; total: number; maxLevel: number }
export function problemsOf(p: Project): Problem[]
export type LensEvent =
  | { kind: 'level'; from: number; to: number; unlock: string }
  | { kind: 'focus'; level: number }
  | { kind: 'jj'; level: number; hours: number }
  | { kind: 'locked'; needs: string[] }
export function systemLine(e: LensEvent): string
```

- [ ] **Step 1: Write the failing tests** (`test.describe('렌즈 · 보드와 상태')`)
  - `sizeOf`: 보상 2 → `'s4'`, 보상 1 BOSS → `'s2'`, FINISH → `'s2'`, 보상 1 REACH → `'s2w'`
  - `boardOf`: 열린 업적과 깬 업적이 오른다. 잠긴 업적은 **선행이 모두 열렸거나 깬 것**일 때만 오른다. 그래서 `will`은 `lucid`가 열려 있을 때 `'locked'`로 보인다. `will` 뒤의 업적 `end`(after `['will']`)는 보이지 않는다. 깬 업적은 `focusSetAt` 이후에 깬 것만 오른다. 숙제는 `wide`면 `'s2w'`이고, `done`은 이번 주기 기준이다. 깬 업적에 `captures`가 있으면 `capture`가 붙는다.
  - `stateOf`: 마지막 누름이나 깸(없으면 `createdAt`)에서 14일째면 `'idle'`, 13일째면 아니다. 마지막 깸 뒤의 누름이 20개면 `'stalled'`, 19개면 `'active'`다. 깬 적이 없으면 모든 누름을 센다.
  - `problemsOf`: `a→b→a` 순환이면 `cycle`, 없는 선행이나 없는 `feeds`면 `missing`, `startLevel + Σreward ≠ maxLevel`이면 `reward`다. `maple()`은 상한을 맞춰 두면 `[]`이다.
  - `systemLine` (문장을 정확히 고정한다):
    - `{ kind: 'level', from: 7, to: 8, unlock: '하드 윌 도전 가능' }` → `'[SYSTEM] Lv.7 → Lv.8. 이제 할 수 있는 것: 하드 윌 도전 가능'`
    - `{ kind: 'focus', level: 10 }` → `'[SYSTEM] 초점 Lv.10 달성. 다음 초점을 고르거나 쉬어 가도 됩니다.'`
    - `{ kind: 'jj', level: 5, hours: 41 }` → `'[SYSTEM] 짬 Lv.5 도달. 누적 약 41시간.'`
    - `{ kind: 'locked', needs: ['하드 루시드 첫 격파'] }` → `'[SYSTEM] 먼저 깨야 합니다: 하드 루시드 첫 격파'`

- [ ] **Step 2: Run to verify failure** `npx playwright test tests/lens.spec.ts -g "보드와 상태"` → FAIL

- [ ] **Step 3: Implement.** 순환 검사는 `after`를 간선으로 하는 DFS다. 날짜 차이는 `Date.parse(day + 'T00:00:00Z')`의 일수 차로 센다.

- [ ] **Step 4: Run to verify pass** (`npx playwright test tests/lens.spec.ts` 전체 PASS)

- [ ] **Step 5: Commit** `git commit -am "Lay out the lens board and tell when a project has stopped or stalled"`

---

### Task 3: DB, 모듈 등록, 저장

**Files:**
- Create: `supabase/migrations/202612310001_lens.sql`, `supabase/tests/lens.sql`, `supabase/tests/lens-photos.sql`, `supabase/tests/lens-activity.sql`, `src/modules/lens/storage.ts`, `src/modules/lens/LensPage.tsx`(임시: "렌즈" 제목만)
- Modify: `scripts/test-access-db.mjs`(목록 끝 `stilla-penpal.sql` 뒤에 `202612310001_lens.sql`, `lens.sql`, `lens-photos.sql`, `lens-activity.sql` 순서로 추가, PASS 문장 끝에 `+ 렌즈 workspaces, photo folders and daily dots` 추가), `src/shell/modules.ts`, `src/shell/appIntros.ts`, `src/shared/Icon.tsx`, `scripts/app-icons.mjs`

**Interfaces:**
- Consumes: `LensWorkspace`, `readWorkspace`, `emptyWorkspace` (Task 1)
- Produces (`storage.ts`):

```ts
export type Snapshot = { workspace: LensWorkspace; revision: string | null }
export class WorkspaceConflict extends Error { constructor(readonly snapshot: Snapshot) }
export class WorkspaceShapeError extends Error {}
export async function loadWorkspace(owner: string): Promise<Snapshot>
export async function saveWorkspace(owner: string, workspace: LensWorkspace, previous: string | null): Promise<Snapshot>
export async function uploadPhoto(owner: string, blob: Blob, type: 'image/webp' | 'image/jpeg'): Promise<string>
export async function removePhotoFiles(paths: string[]): Promise<void>
export async function signPhotos(paths: string[]): Promise<Record<string, string>>
```

- [ ] **Step 1: Write the DB tests.** `lens.sql`은 `supabase/tests/hangjeok.sql`을, `lens-photos.sql`은 `hangjeok-photos.sql`을 따른다. 테이블은 `lens_workspaces`, 버킷은 `lens-photos`, 모듈은 `lens`이고, 계정은 `d1d1d1d1-…-d1d8` 대신 새 UUID `e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8`을 쓴다. 확인할 것:
  - 익명 읽기 거부
  - 다른 계정의 읽기와 덮어쓰기 거부
  - 자기 revision 저장 성공, 낡은 revision 저장 0행
  - `{"version":1,"projects":{}}`는 `check_violation`
  - 삭제 거부
  - 권한을 뺀 뒤 업로드 거부

  `lens-activity.sql`은 `supabase/tests/reverse-frame-diver-activity.sql`을 그대로 따른다. 저장하면 오늘의 `lens` 활동일이 생겨야 한다.

- [ ] **Step 2: Run** `npm run test:access` → FAIL(테이블 없음)

- [ ] **Step 3: Write the migration.** `202612160001_hangjeok.sql`과 `202612260003_learning_note_photo_files.sql`의 버킷·정책 부분을 따르고, 마지막에 `202612230001_reverse_frame_diver_activity.sql`의 트리거 블록을 붙인다.
  - `insert into public.app_modules (module_id) values ('lens')`
  - `lens_workspaces(owner_id uuid pk default auth.uid(), revision uuid, workspace jsonb)`
  - check: `jsonb_typeof(workspace)='object' and workspace->'version'='1'::jsonb and jsonb_typeof(workspace->'projects')='array'`
  - grant select, insert, update. 정책 `own_lens_workspace`는 `can_access_module('lens')`와 소유권을 함께 본다.
  - 버킷 `lens-photos`: 비공개, 307200바이트, webp·jpeg
  - 정책 셋: `lens_photos_read`, `lens_photos_insert`, `lens_photos_delete`
  - 트리거 `record_activity`는 `'lens'`로 둔다.

- [ ] **Step 4: Run** `npm run test:access` → `PASS: …`

- [ ] **Step 5: Write `storage.ts`.** `src/modules/hangjeok/storage.ts`와 같은 모양이다. 테이블 `lens_workspaces`, 버킷 `lens-photos`, 작업공간 검사는 `readWorkspace`다.

- [ ] **Step 6: Register the module.**
  - `Icon.tsx`에 `trophy: 'M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M10 17h4'`을 추가한다.
  - `app-icons.mjs`의 `apps`에 `lens: ['trophy', '#1b3a5c']`를 추가하고 `node scripts/app-icons.mjs`를 실행한다.
  - `modules.ts`의 `goal-keeper` 다음 줄에 추가한다: `{ access: 'restricted', kind: 'app', id: 'lens', title: '렌즈', description: '목표를 숙제와 업적 카드로 쪼개고, 누를 때마다 짬이, 깰 때마다 레벨이 오릅니다.', path: '/lens', icon: 'trophy', favicon: '/icons/lens.svg', component: lazy(() => import('../modules/lens/LensPage')) }`
  - `appIntros.ts`에 `lens`를 추가한다.
    - `group: 'day'`
    - `tagline: '좋아하는 것과 이루고 싶은 것을 레벨과 업적의 보드로 바꾸는 앱'`
    - `goodFor: ['큰 목표가 너무 멀어 중간 성장이 안 보일 때', '게임처럼 누르고 깨는 맛으로 이어 가고 싶을 때', '해낸 순간을 사진으로 모아 두고 싶을 때']`
    - `steps: ['대상과 목표, 한 주에 쓸 시간을 적고 숙제와 업적 카드를 만듭니다.', '한 일은 숙제 카드를, 이룬 것은 업적 카드를 누릅니다.', '깬 업적에 사진을 붙이면 카드가 내 사진으로 바뀝니다.']`
    - `pairs: ['execution-tracker', 'post-it-learner']`
    - `doc: '/docs/documentations/lens/overview.md'`

- [ ] **Step 7: Run** `npm run check` → PASS

- [ ] **Step 8: Commit** `git add -A supabase src/shell src/shared/Icon.tsx scripts public/icons src/modules/lens && git commit -m "Register 렌즈 with its own workspace row and private photo folder"`

---

### Task 4: 보드 화면 (대시보드, 숙제·업적 카드, 손맛)

**Files:**
- Create: `src/modules/lens/samples.ts`, `sprites.ts`, `Board.tsx`, `Tiles.tsx`, `lens.module.css`
- Modify: `src/modules/lens/LensPage.tsx`, `package.json`(`@fontsource/press-start-2p`)
- Test: `tests/lens.spec.ts` (`test.describe('렌즈 · 보드 화면')`)

**Interfaces:**
- Consumes: Task 1, 2, 3 전부
- Produces:
  - `samples.ts`: `sampleWorkspace(now: Date): LensWorkspace`. 프로젝트는 `maple`(시안 v5의 메이플: Lv.7/30, 초점 10, 목요일 리셋, 숙제 6, 업적 4, 지난 주기 누름 47개 → 짬 Lv.4·7칸. 그중 `lucid`에 연결된 숙제 누름 2개, `sym`에 연결된 누름 4개. 이번 주기 누름은 없음)과 `guitar`(Lv.3/12, 초점 6, 일요일 리셋, `amp` FIRST 깸 + 사진, `cover` CREATE 깸, `riff` SKILL, `full` FINISH after `riff`)다. `activeProject: 'maple'`
  - `sprites.ts`: `TYPE_STYLE: Record<LensType, { color: string; label: string; name: string; scene: string; dark?: boolean; icon: string }>`, `iconSrc(key: string | undefined, type?: LensType): string`, `ICON_KEYS: readonly string[]`. 아이콘 그림은 시안 v5의 `SPR`, 장면은 `scene()`, `TYPES`를 옮긴다.
  - `LensPage`의 저장 함수 `type Save = (make: (w: LensWorkspace) => LensWorkspace) => Promise<boolean>`. 미리보기(`useAuth().status === 'preview'`)에서는 메모리에만 저장한다. `goal-keeper/StudioPage.tsx`의 `save`와 같은 흐름이다. 충돌하면 최신을 불러오고 `'다른 기기에서 바뀐 보드를 불러왔습니다. 방금 누른 것을 다시 눌러 주세요.'`를 띄운다.
  - 라우트: `/lens`는 `activeProject`가 있으면 그 보드, 없으면 라이브러리. `/lens/p/:id`는 보드다.

- [ ] **Step 1: Write the failing UI tests.** `page.goto('/')` 다음 `openApp(page, '렌즈')`로 시작한다.
  - 대시보드에 레벨 배지 `7`, 짬 배지 `4`, 텍스트 `짬 7/10칸`이 보인다.
  - 숙제 카드 `노멀 윌`(role button, 이름에 제목 포함)을 누르면 `짬 8/10칸`이 되고, 하드 루시드 카드의 준비 표시가 `준비 3/4`가 된다. **같은 카드를 다시 누르면 되돌리기 확인이 뜨고, 취소하면 `짬 8/10칸` 그대로**다. `dblclick`으로 두 번 빠르게 눌러도 `짬 8/10칸`이다.
  - 잠긴 `하드 윌 첫 격파`를 누르면 토스트 `[SYSTEM] 먼저 깨야 합니다: 하드 루시드 첫 격파`가 뜨고 레벨은 7 그대로다.
  - `하드 루시드 첫 격파`를 누르면 `CLEAR`가 보이고 레벨 배지가 `8`, 토스트가 `[SYSTEM] Lv.7 → Lv.8. 이제 할 수 있는 것:`으로 시작한다. 이어서 `하드 윌 첫 격파`가 잠기지 않은 상태가 된다.
  - 숙제를 눌러 짬이 10칸이 차면 짬 배지가 `5`가 되고 토스트 `[SYSTEM] 짬 Lv.5 도달.`이 뜬다.
  - 모바일: `page.setViewportSize({ width: 400, height: 860 })`에서 첫 숙제 카드의 bounding box 아래끝이 860 이하이고, 가로 넘침이 없다(`document.documentElement.scrollWidth <= 400`).
  - 프로젝트 탭 `일렉기타`로 바꾸면 레벨 배지 `3`, 딱지 `FINISH`, `SKILL`, `FIRST`, `CREATE`가 보인다.

- [ ] **Step 2: Run** `npx playwright test tests/lens.spec.ts -g "보드 화면"` → FAIL

- [ ] **Step 3: Implement** `npm i @fontsource/press-start-2p`.
  - 화면은 시안 v5(`lens-home-v5.html`)의 구조와 CSS를 옮긴다. 대시보드, 6열 `grid-auto-flow: dense` 보드, 모바일 4열과 줄인 대시보드, 업적 히어로 카드(장면, 스프라이트, 딱지, 보상, 준비 칸, CLEAR 도장), 숙제 카드(아이콘, `+1 짬`), 떠오르는 숫자, 토스트가 들어간다.
  - 카드는 `<button>`이고, 접근 이름은 카드 제목이다.
  - 상태 계산은 `boardOf`, `levelOf`, `jjOf`, 문장은 `systemLine`만 쓴다. 화면에서 규칙을 다시 계산하지 않는다.
  - 깬 업적 카드를 다시 누르면 "되돌리기" 확인을 띄우고 `unclear`를 부른다. 같은 주기의 숙제 카드를 다시 누르면 `unpress`를 묻는다.
  - 레벨이 초점에 닿으면 `{ kind: 'focus' }` 토스트를 레벨 토스트 다음에 띄운다.

- [ ] **Step 4: Run** 같은 명령 → PASS. 이어서 Playwright MCP로 `npm run dev:local` 화면을 1440·400 두 폭에서 스크린샷으로 확인한다. 런처 점과 겹치는 곳이 없어야 한다.

- [ ] **Step 5: Commit** `git add -A src/modules/lens tests/lens.spec.ts package.json package-lock.json && git commit -m "Show the lens board: press a chore for 짬, clear an achievement for a level"`

---

### Task 5: 포착 (깬 카드에 사진 붙이기)

**Files:**
- Modify: `src/modules/lens/Tiles.tsx`, `Board.tsx`, `LensPage.tsx`
- Test: `tests/lens.spec.ts` (`test.describe('렌즈 · 포착')`)

**Interfaces:**
- Consumes: `Capture`, `unclear`, `clear` (Task 1), `uploadPhoto`, `signPhotos`, `removePhotoFiles` (Task 3), `preparePhoto` (`src/shared/lib/prepare-photo.ts`)
- Produces: 업적 카드의 `capture` 표시(`data-captured="true"`, 사진 배경, CLEAR 띠, 카드 안 `사진 바꾸기`·`되돌리기` 버튼). 사진은 도트로 바꾸지 않는다(개발자 결정).

- [ ] **Step 1: Write the failing tests** (미리보기). 기타 프로젝트에서:
  - `첫 커버 30초 녹음` 카드의 `사진 올리기` 파일 입력에 `setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer })`를 넣는다. `buffer`는 테스트 안에서 `page.evaluate`로 캔버스에 64×40을 칠해 만든 PNG다(파일을 저장소에 두지 않는다).
  - 카드가 `포착` 상태(`data-captured="true"`)가 되고 `CLEAR` 띠가 보인다. 대시보드의 `포착한 순간`이 1에서 2가 된다(샘플은 `amp`만 사진이 있다).
  - `되돌리기`로 `unclear`하면 사진이 보이지 않고, 다시 깨면 같은 사진이 보인다.

- [ ] **Step 2: Run** `npx playwright test tests/lens.spec.ts -g "포착"` → FAIL

- [ ] **Step 3: Implement.**
  - 올리기는 `preparePhoto(file, { jpegFallback: true })`로 줄인 뒤 한다. 로그인 상태면 `uploadPhoto`로 경로를 받고, 미리보기면 `URL.createObjectURL`을 경로 대신 쓴다. 그다음 `captures`에 추가한다.
  - 화면은 `signPhotos`로 서명 URL을 받는다(미리보기는 그대로). 그 URL을 그대로 카드 배경(`object-fit: cover` 이미지)으로 쓴다. 아래쪽 어둡게 깔리는 그라데이션은 제목을 읽히게 하려고 유지한다.
  - 같은 업적에 사진을 다시 올리면 새 `Capture`가 앞의 것을 대신한다. 이전 파일은 `removePhotoFiles`로 지운다.
  - 되돌리기는 카드 안 `되돌리기` 버튼으로만 한다(Task 4의 "깬 카드 다시 누르기"는 사진이 없는 카드에만 해당한다).

- [ ] **Step 4: Run** 같은 명령 → PASS

- [ ] **Step 5: Commit** `git commit -am "Let a cleared lens card wear the photo of that moment, in dots"`

---

### Task 6: 라이브러리와 직접 만들기·고치기

**Files:**
- Create: `src/modules/lens/Library.tsx`, `src/modules/lens/Editor.tsx`
- Modify: `src/modules/lens/LensPage.tsx`, `Board.tsx`(대시보드에 `고치기`, `프로젝트` 링크)
- Test: `tests/lens.spec.ts` (`test.describe('렌즈 · 만들기')`)

**Interfaces:**
- Consumes: `problemsOf`, `setFocus`, `Project` (Task 1·2), `ICON_KEYS`, `TYPE_STYLE` (Task 4), `Save` (Task 4)
- Produces: 라우트 `/lens/library`, `/lens/new`, `/lens/p/:id/edit`. `newProject(input: { subject: string; goal: string; weeklyHours: number; resetWeekday: number; startLevel: number; maxLevel: number; focus: number }, now: Date): Project`(`Editor.tsx`에서 export, id는 `randomId()`)

- [ ] **Step 1: Write the failing tests**
  - 라이브러리: 프로젝트 둘이 보이고, 각각 레벨과 초점이 적혀 있다. `새 프로젝트`로 이동한다.
  - 만들기: 대상 `독서`, 목표 `토지 완독`, 주간 시간 `3`, 리셋 `일`, 시작 1, 상한 5, 초점 3을 넣고 확정한다. 빈 보드로 가서, 업적 `1부 완독`(FINISH, 보상 2), 숙제 `100쪽 읽기`(feeds `1부 완독`)를 더한다.
  - 보상 합 검사: 시작 1 + 보상 2 = 3이고 상한은 5라서 `[SYSTEM] 보상 합이 상한과 다릅니다. 상한을 3으로 맞출까요?`가 보인다. `맞추기`를 누르면 상한이 3이 된다.
  - 순환: 업적 A의 선행을 B로, B의 선행을 A로 두면 저장 버튼이 비활성이고 근처에 `선행 순서가 돌고 있습니다: A → B → A`가 보인다(S1-④).
  - 카드 지우기: 숙제를 지운 뒤에도 짬 칸 수는 그대로다.
  - 새로 만든 프로젝트가 `activeProject`가 되어 `/lens`가 그 보드를 연다.

- [ ] **Step 2: Run** `npx playwright test tests/lens.spec.ts -g "만들기"` → FAIL

- [ ] **Step 3: Implement.**
  - 편집기는 카드 목록과 시트 하나다(인라인 편집은 하지 않는다).
  - 업적 칸: 제목, 유형(딱지 6개), 보상(기본 1), 선행(다중 선택), 준비 칸 수(선택), 아이콘(`ICON_KEYS`, 기본은 유형 아이콘), "이제 할 수 있는 것"
  - 숙제 칸: 제목, 메모, 예상 분(기본 30), 채우는 업적, 넓게, 아이콘
  - 저장은 `problemsOf`가 `cycle`이나 `missing`을 내면 막는다. `reward`는 경고와 `맞추기`만 보여 준다.
  - 입력 양식은 필수 셋(대상, 목표, 주간 시간)만 먼저 보이고 나머지는 접어 둔다(철학서: 거대한 입력 양식을 피한다).

- [ ] **Step 4: Run** `npx playwright test tests/lens.spec.ts` 전체 → PASS

- [ ] **Step 5: Commit** `git commit -am "Make and edit lens projects and cards by hand"`

---

### Task 7: 문서와 마무리 검증

**Files:**
- Create: `docs/documentations/lens/overview.md`(사용 안내: `## 처음 5분` → 사용 흐름 → 저장 → 문제 해결), `docs/development/lens/development.md`(테이블, 버킷, 규칙 파일, 테스트, 마이그레이션 적용 순서), `docs/updates/2026-12-31-lens-board.md`
- Modify: `docs/meetings/2026-12-31-lens-card.md`의 후속에 1단계 완료 링크

- [ ] **Step 1: Write the docs.** `docs/development/mig-dot/development.md`의 "문서 작성" 규칙을 따른다. 사용 안내에는 테이블 이름, 파일 경로, 명령을 쓰지 않는다. 업데이트에는 변경일, 대상, 커밋, 검증 결과, 운영 DB에 `202612310001_lens.sql`을 실행해야 한다는 배포 조건, 모듈 권한 부여를 적는다.
- [ ] **Step 2: Run** `npm run check` → PASS
- [ ] **Step 3: Run** `npm run test:access` → PASS
- [ ] **Step 4: Run** `npx playwright test tests/lens.spec.ts tests/hub.spec.ts tests/today-board.spec.ts` → PASS. 허브와 앱 목록 회귀를 함께 확인한다. 떠 있는 개발 서버가 있으면 먼저 종료한다.
- [ ] **Step 5: Run** `npm run ui:audit`. 렌즈의 결함(심각·보통)이 0인지 본다.
- [ ] **Step 6: Commit** `git add docs && git commit -m "Document 렌즈: first five minutes, storage and the deploy order"`
