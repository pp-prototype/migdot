# 렌즈 시즌 대시보드 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 렌즈 프로젝트를 챌린저스 월드 방식의 시즌(10단계 티어, 미션 점수, 관문, 주간 성장, 주간 패스)으로 바꾸고, 의뢰서 복사 → 회신서 붙여 넣기로 시즌을 세팅하는 새 프로젝트 흐름을 만든다.

**Architecture:**
- 규칙은 `supabase/functions/_shared/lens.ts`에 순수 함수로 더한다(데이터는 선택 필드만 추가, 마이그레이션 없음).
- 의뢰서 생성과 회신서 읽기는 새 순수 모듈 `lens-answer.ts`에 둔다.
- 화면은 1단계 보드(`Board.tsx`, `Tiles.tsx`)를 대시보드로 바꾸고, 새 프로젝트 양식을 의뢰서 흐름(`Intake.tsx`)으로 바꾼다.

**Tech Stack:** React 19, React Router 7, CSS module, Supabase JS, Playwright(규칙과 UI 테스트), PGlite(`npm run test:access`)

**Spec:** `docs/superpowers/specs/2026-12-31-lens-season-design.md` (+ 흐름과 읽기는 `docs/superpowers/specs/2026-12-31-lens-prompt-design.md`)

## 배경 · 검토 · 결정 (회의록 형식)

- **배경:** 1단계 보드(PR #75·#76)가 `main`에 있다. 이후 대담에서 "레벨에 의미가 없고, 받는 것이 없고, 분석 보고서처럼 설명한다"는 구조 문제가 확인됐고, 챌린저스 월드 레퍼런스로 시즌 대시보드 시안을 확정했다.
- **검토:** 비용을 최대한 줄인다(개발자 요청).
  - AI 호출은 0원(복사·붙여 넣기)
  - DB 마이그레이션 없음
  - 규칙 코드 재사용
  - 보드 두 파일만 교체
- **결정:** 대시보드가 보드를 대신한다(A). 점수·문턱·관문은 AI 답에서 받고, 앱이 검사하고 자동 보완한다(1). 시즌 12주, 패스 주 500, 숙제 하나에 코인 +300·패스 +100.
- **후속:** 출시용 문양·아이콘·대표 그림 제작 기준, 시즌별 점수 분리 여부, 알림·오늘 카드의 티어 반영

## Global Constraints

- 저장 작업공간은 `version: 1` 그대로. 새 필드는 모두 선택(`points?`, `season?`, `tiers?`, `photo?`, `analysis?`)
- 티어 이름 고정: `['브론즈','실버','골드','플래티넘','에메랄드','사파이어','다이아몬드','마스터','그랜드마스터','챌린저']`
- 자동 점수: 보상 +1 → 1,000, +2 → 3,000, +3 이상 → 8,000
- 자동 문턱 비율: `[0.04, 0.08, 0.13, 0.19, 0.26, 0.34, 0.43, 0.58, 0.76, 1]` × 전체 점수, 500 단위 반올림
- 시즌 기본 12주. 패스: 이번 주기 누름 × 100, 상한 500. 코인: 전체 누름 × 300(계산만, 저장 안 함)
- 화면 문구에서 진행 칸을 "점"이라 부르지 않는다(디자인 기준 B2). 점수 단위 "점"은 괜찮다.
- 왼쪽 아래 모서리에 고정 요소를 두지 않는다(B1). 모바일 400×860 첫 화면에서 미션이나 주간 성장 버튼을 하나 이상 누를 수 있다(S1-⑥).
- 시스템 문장은 `[SYSTEM]`으로 시작하고 사실만 말한다.
- 앱 안에서 AI를 부르지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

## Review Focus

1. **작은 프로젝트의 자동 문턱:** 점수 합이 작으면(예: 6,000) 비율로 만든 문턱이 0이나 같은 값이 된다. 문턱은 늘 0보다 크고 엄격한 오름차순이어야 한다. → Task 1 `tiersOf` 테스트
2. **AI가 준 티어가 엉성할 때:** 9줄뿐이거나 내림차순이면 사다리 전체를 자동으로 바꾸고 알린다. 관문 제목이 없으면 그 관문만 비운다. → Task 2 테스트
3. **관문을 되돌렸을 때:** 마스터 관문 미션을 되돌리면 점수가 충분해도 티어가 다이아몬드로 내려간다. → Task 1 `tierOf` 테스트
4. **ChatGPT식 복사본:** 굵은 제목, `\~`·`\&` 이스케이프, `[주소](주소?utm_source=…)` 링크가 섞여도 읽힌다. → Task 2 테스트(`answer-other.md`)
5. **예전 프로젝트:** 점수·티어·시즌이 없는 1단계 프로젝트가 대시보드에서 오류 없이 열린다. → Task 3 UI 테스트(기타 샘플은 자동 규칙으로 연다)

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| `supabase/functions/_shared/lens.ts` (고침) | 선택 필드 타입, 점수·티어·관문·다음 목표·시즌·패스·코인·시즌 예측, `[SYSTEM]` 티어 문장 |
| `supabase/functions/_shared/lens-answer.ts` (새) | 의뢰서 3판 만들기, 회신서 정리·읽기, 답 → 프로젝트 |
| `tests/fixtures/lens/answer-claude.md`, `answer-other.md`, `answer-v3.md` (새) | 읽기 회귀 자료 |
| `src/modules/lens/art/` (새) | 티어 문양 10개 SVG(`tier-0.svg`~`tier-9.svg`), 기본 대표 그림 `hero-default.svg`. `scripts/lens-emblems.mjs`로 만든다 |
| `src/modules/lens/samples.ts` (고침) | 거상 샘플(`answer-v3.md`를 읽어 만들고 미션 5개 완료), 기타 샘플(1단계 그대로, 자동 규칙) |
| `src/modules/lens/Dashboard.tsx` (새, `Board.tsx` 대체) | 시즌 띠, 내 티어, 다음 목표, 티어 보상, 이번 주 패스, 티어 사다리, 토스트 |
| `src/modules/lens/Missions.tsx` (새, `Tiles.tsx` 대체) | 미션 탭 넷, 미션 줄(깨기, 되돌리기, 사진), 주간 성장 줄(완료) |
| `src/modules/lens/Intake.tsx` (새, `Editor.tsx`의 `NewProject` 대체) | 프로필(사진·목표·대상·지금 상태) → 의뢰서 발급·복사 → 회신서 → 시즌 미리보기 → 실행 |
| `src/modules/lens/Editor.tsx` (고침) | 업적 점수 칸, 티어 시트(문턱·관문 10줄) |
| `src/modules/lens/lens.module.css` (고침) | 대시보드·흐름 스타일(시안 `lens-challengers-dash.html` 기준) |
| `tests/lens.spec.ts` (고침) | 규칙 테스트 추가, UI 테스트를 대시보드와 새 흐름 기준으로 다시 씀 |

---

### Task 1: 시즌 규칙

**Files:** Modify `supabase/functions/_shared/lens.ts` · Test `tests/lens.spec.ts` (`test.describe('렌즈 · 시즌')`)

**Interfaces:**
- Consumes: 기존 `Project`, `Achievement`, `statusOf`, `levelOf`, `periodStart`, `choreDone`, `seoulDay`
- Produces:

```ts
export type Tier = { need: number; gate?: string; reward?: string }
// Achievement에 points?: number, Project에 season?: { startAt: string; weeks: number }; tiers?: Tier[]; photo?: string; analysis?: { prompt: string; answer: string; at: string }
export const TIER_NAMES: readonly string[]          // Global Constraints 순서
export const SEASON_WEEKS = 12, PASS_CAP = 500, PASS_PER_PRESS = 100, COINS_PER_PRESS = 300
export function pointsFor(a: Achievement): number   // a.points ?? 보상 환산
export function pointsOf(p: Project): number
export function autoTiers(total: number): Tier[]
export function tiersOf(p: Project): (Tier & { name: string })[]
export function tierOf(p: Project): number          // -1 = 입문
export function nextGoal(p: Project): Achievement | null
export function seasonOf(p: Project, today: Day): { week: number; weeks: number; daysLeft: number; ended: boolean }
export function passOf(p: Project, today: Day): { points: number; cap: number }
export function coinsOf(p: Project): number
export function forecastTier(p: Project, perWeek: number, weeks?: number): number  // 이번 시즌에 닿는 티어
// LensEvent에 | { kind: 'tier'; from: string; to: string; reward: string }
```

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 기존 `maple()` 픽스처를 쓴다.
  - `pointsFor`: `{reward:1}` → 1000, `{reward:2}` → 3000, `{reward:3}` → 8000, `{reward:5}` → 8000, `{reward:1, points:2500}` → 2500
  - `pointsOf`: `lucid`를 깬 뒤 1000(보상 1). 지운 업적은 빠진다.
  - `autoTiers(94000)`: 길이 10, `need`는 `[4000,7500,12000,18000,24500,32000,40500,54500,71500,94000]`
  - `autoTiers(6000)`: 모든 `need > 0`이고 엄격한 오름차순, 마지막은 6000 이상
    - 규칙: `need_i = max(roundTo500(total × 비율_i), 500 × (i+1))`, 그다음 `need_i = max(need_i, need_{i-1} + 500)`
  - `tiersOf`: `tiers`가 없으면 `autoTiers(전체 업적 점수 합)`에 이름을 붙인다. 있으면 저장된 것에 이름을 붙인다.
  - `tierOf`: 점수 0이면 −1이다. 관문이 있는 티어는 점수가 넘어도 관문 업적을 깨기 전에는 오르지 않는다. 관문을 되돌리면 내려간다.
    - 픽스처: `tiers` 10개를 손으로 넣는다. 마스터 `need` 3000, `gate: 'lucid'`. 나머지 문턱은 마스터보다 작게 오름차순으로 둔다.
  - `nextGoal`
    1. 다음 티어의 관문이 열려 있으면 그 관문
    2. 관문이 잠겼으면 관문의 열린 선행
    3. 그 밖에는 열린 업적 가운데 `pointsFor`가 가장 큰 것
    4. 모두 깼으면 `null`
  - `seasonOf`: `season`이 없으면 `createdAt`부터 12주로 본다. 시작일은 `{week:1, weeks:12, daysLeft:84}`, 84일 뒤는 `ended: true`.
  - `passOf`: 이번 주기에 숙제 2개를 누르면 `{points:200, cap:500}`이다. 6개를 누를 수 있다면 500에서 멈춘다(픽스처에 숙제 6개).
  - `coinsOf`: 누름 3개 → 900
  - `forecastTier(p, perWeek, 12)`: 열린 순서대로(선행을 지키며, 각 업적은 `(min+max)/2` 시간, `estimate`가 없으면 10시간) `perWeek × 12`시간 안에 깨지는 업적의 점수를 더한 상태의 `tierOf`
  - `systemLine({ kind:'tier', from:'실버', to:'골드', reward:'골드 훈장, 칭호' })` → `'[SYSTEM] 실버 → 골드. 보상: 골드 훈장, 칭호'`
- [ ] **Step 2:** `npx playwright test tests/lens.spec.ts -g "시즌"` → FAIL
- [ ] **Step 3:** 구현한다.
  - `forecastTier`는 `clear`를 가상으로 적용한 복사본에 `tierOf`를 부른다. 선행이 열린 업적 가운데 시간이 짧은 것부터 고른다.
  - 기존 함수는 바꾸지 않는다.
- [ ] **Step 4:** `npx playwright test tests/lens.spec.ts -g "규칙|보드와 상태|시즌"` → PASS
- [ ] **Step 5:** 커밋 `Count 렌즈 missions in points and climb ten tiers with gate missions`

---

### Task 2: 의뢰서 3판과 회신서 읽기

**Files:** Create `supabase/functions/_shared/lens-answer.ts`, `tests/fixtures/lens/answer-claude.md`, `answer-other.md`, `answer-v3.md` · Test `tests/lens.spec.ts` (`'렌즈 · 회신서'`)

**Interfaces:**
- Consumes: Task 1의 `Tier`, `TIER_NAMES`, `autoTiers`, `pointsFor`, `SEASON_WEEKS`
- Produces:

```ts
export type IntakeInput = { subject: string; goal: string; state: string; asOf: string /* '2026년 12월' */ }
export function buildPrompt(input: IntakeInput): string
export type Answer = {
  difficulty: { level: number; why: string }
  achievements: Achievement[]; chores: Chore[]; tiers: Tier[] | null
  sources: { title: string; url: string }[]; assumptions: string[]
  unread: string[]; missing: string[]; tierNote: 'given' | 'auto' | 'rebuilt'
}
export function readAnswer(md: string): Answer
export function projectFromAnswer(a: Answer, o: { subject: string; goal: string; weeklyHours: number; now: Date; prompt: string; raw: string; photo?: string }): Project
```

- [ ] **Step 1: 시험 자료를 둔다.**
  - `answer-claude.md`: `.superpowers/brainstorm/40385-1798704972/answer.md`를 복사한다.
  - `answer-other.md`: 같은 폴더의 `answer-other.md`를 그대로 복사한다(ChatGPT식 이스케이프 포함).
  - `answer-v3.md`: `answer-other.md`를 바탕으로 만든다.
    - 업적 둘째 칸을 점수로 바꾼다(+1 → `+1000점`, +2 → `+3000점`, +3 → `+8000점`).
    - `## 징검다리`를 지운다.
    - 아래 `## 티어`를 더한다.

    ```md
    ## 티어
    - 브론즈 | 3000 | 관문: 없음
    - 실버 | 8000 | 관문: 없음
    - 골드 | 14000 | 관문: 없음
    - 플래티넘 | 20000 | 관문: 없음
    - 에메랄드 | 28000 | 관문: 없음
    - 사파이어 | 38000 | 관문: 없음
    - 다이아몬드 | 50000 | 관문: 없음
    - 마스터 | 62000 | 관문: 다문천왕 260레벨 확장 완료
    - 그랜드마스터 | 78000 | 관문: 다문천왕 260레벨 달성
    - 챌린저 | 94000 | 관문: 각성 다문천왕 제작 완료
    ```

- [ ] **Step 2: 실패하는 테스트를 쓴다.**
  - `buildPrompt({ subject:'천하제일상 거상', goal:'각성 다문천왕 만들기', state:'', asOf:'2026년 12월' })`
    - 포함: `'- 지금 상태: 알려 주지 않음. 처음 시작한다고 가정하고'`, `'## 티어'`, `'관문: <업적 제목>'`, `'+<점수>점'`, `'미션은 30개까지'`
    - 제외: `'## 징검다리'`
  - `readAnswer(answer-v3)`
    - 업적 24개, 숙제 13개
    - `tiers.length` 10, `tierNote` `'given'`
    - `tiers[7].gate`는 제목 `'다문천왕 260레벨 확장 완료'`인 업적의 id, `tiers[0].gate` `undefined`
    - 점수 합 94000, `unread`와 `missing`은 `[]`
  - `readAnswer(answer-other)`
    - 업적 24개, 근거 16개
    - `sources[0].url === 'https://www.gersang.co.kr/news/notice.gs?GSbid=1004&page=14'`
    - `tiers` `null`, `tierNote` `'auto'`, 업적 `points`는 `undefined`(보상으로 환산)
  - `readAnswer(answer-claude)`: 업적 15개, `unread` `[]`
  - 티어 9줄인 답 → `tierNote` `'rebuilt'`, `tiers` `null`
  - 내림차순 문턱 → `'rebuilt'`
  - 관문 제목 오타 → 그 티어의 `gate`만 `undefined`, `missing`에 `"티어 '마스터'의 관문 '…'"` 포함
  - `projectFromAnswer(readAnswer(answer-v3), {…})`
    - `tiers` 10개, `season.weeks` 12
    - `startLevel` 1, `maxLevel` 1 + 보상 합(호환)
    - `analysis.raw` 보관, `weeklyHours` 반영
    - `problemsOf` 결과에 `cycle`과 `missing`이 없다
- [ ] **Step 3:** `npx playwright test tests/lens.spec.ts -g "회신서"` → FAIL
- [ ] **Step 4: 구현한다.**
  - 정리와 읽기 규칙은 프롬프트 설계 5장과 시안 `lens-prompt-flow-v2.html`의 `parse()`를 옮긴다.
    - 정리: 이스케이프 풀기, 굵은 제목 벗기기, 링크에서 주소 꺼내기, `utm_source` 지우기
    - 선행 분리: 괄호 안의 쉼표에서는 나누지 않는다.
  - 점수 칸은 `+3000점`, `+3,000점`, `+3000`을 점수로, `+1`~`+3`(점 없음, 4 미만)을 보상으로 읽는다.
  - 업적의 `reward`는 점수에서 거꾸로 정한다(≥8000 → 3, ≥3000 → 2, 그 밖 1). `maxLevel` 호환용이다.
  - 의뢰서 본문은 2판(`prompt-v2.txt`)에 Spec 6장의 변경을 더한다.
- [ ] **Step 5:** `npx playwright test tests/lens.spec.ts -g "회신서"` → PASS
- [ ] **Step 6:** 커밋 `Write the 렌즈 request letter and read pasted replies into a season`

---

### Task 3: 시즌 대시보드 (보드 교체)

**Files:**
- Create: `Dashboard.tsx`, `Missions.tsx`, `src/modules/lens/art/*`, `scripts/lens-emblems.mjs`
- Delete: `Board.tsx`, `Tiles.tsx`
- Modify: `LensPage.tsx`, `samples.ts`, `lens.module.css`
- Test: `tests/lens.spec.ts` (`'렌즈 · 대시보드'`. 기존 `'보드 화면'`, `'포착'`, `'클라우드'`, `'검토 뒤 고침'`의 보드 관련 테스트를 대시보드 기준으로 옮긴다)

**Interfaces:**
- Consumes: Task 1 전부, Task 2 `readAnswer`·`projectFromAnswer`(샘플용), 기존 `Save`·`Photos` 타입(`Board.tsx`에서 `Dashboard.tsx`로 옮김)
- Produces:
  - `export function Dashboard(props: { workspace: LensWorkspace; project: Project; today: Day; save: Save; photos: Photos })`
  - `Save`·`Photos` 타입은 `Dashboard.tsx`에서 export한다.
  - 접근 이름(테스트가 씀)
    - 내 티어 영역: `aria-label="내 티어 <이름>"`(입문이면 `"내 티어 입문"`)
    - 점수: 텍스트 `<n>점`(예: `9,000점`)
    - 다음 티어: `"<티어>까지 <n>점 남음"`
    - 미션 탭: `role="tab"` 이름 `레벨`·`관문`·`수집·제작`·`주간 성장`
    - 미션 줄 버튼 이름: `^<미션 제목>`
    - 주간 성장: 버튼 `완료`(했으면 `받음`), 줄 이름 `^<숙제 제목>`
    - 패스: 텍스트 `이번 주 패스 <n>/500`
    - 사다리: 버튼 이름 `<티어 이름> <문턱>점`

- [ ] **Step 1: 문양과 대표 그림을 만든다.**
  - `scripts/lens-emblems.mjs`가 `src/modules/lens/art/tier-0.svg`~`tier-9.svg`를 쓴다. 모양은 시안의 `emblem()`과 같다: 다각형, 색 `['#c98b5b','#c3cbd8','#f2c14e','#7fd6c2','#3ccf8e','#4f8dff','#8fd3ff','#b388ff','#ff7ab6','#ff8a5b']`, 마스터 이상은 왕관 삼각형.
  - `art/lens/proto/hero-shrine.svg`를 `src/modules/lens/art/hero-default.svg`로 복사한다.
  - 화면은 `import.meta.glob('./art/tier-*.svg', { eager: true, query: '?url', import: 'default' })`로 쓴다.
- [ ] **Step 2: 샘플을 바꾼다.**
  - 거상(`id: 'geosang'`): `answer-v3.md`를 `?raw`로 읽어 `projectFromAnswer`로 만든다. 미션 `화포장 오문 사냥터 진입`, `무도장 개인전 30단계 격파`, `다문천왕 230레벨 달성`, `신수부 현무 확보`, `각성석 5개 확보`를 깬 상태로 둔다. 점수 1000+3000+1000+1000+3000 = 9000 → 실버(8,000 이상 14,000 미만)다.
    - 숙제 `민쿤의 부탁 주간 퀘스트`는 이번 주기에 누른 상태다.
    - 과거 주기 누름 20개(아무 숙제)를 둬서 짬 코인이 6,300이 되게 한다(21 × 300).
  - 기타: 1단계 샘플 그대로 둔다(`points`, `tiers`, `season` 없음 → 자동 규칙).
  - `activeProject: 'geosang'`
- [ ] **Step 3: 실패하는 UI 테스트를 쓴다.** `openLens`는 `getByLabel('내 티어 실버')`를 기다리게 바꾼다.
  - 첫 화면: `내 티어 실버`, `9,000점`, `골드까지 5,000점 남음`, `이번 주 패스 100/500`, 짬 코인 `6,300`
  - 레벨 탭 기본. 미션 `다문천왕 250레벨 달성` 줄에 `+3,000`. `관문` 탭에 `다문천왕 260레벨 확장 완료`(잠김)
  - 주간 성장 탭에서 `민쿤의 진시황의 전설 주간 퀘스트` 줄의 `완료`를 누르면 `이번 주 패스 200/500`, 짬 코인 `6,600`, 버튼 `받음`. 다시 누르면 확인 창이 뜨고, 취소하면 그대로다.
  - 미션 `다문천왕부 확보`(+3,000)를 깨면 `12,000점`, `골드까지 2,000점 남음`. 이어서 `상시 강주박 수단 확보`(+3,000)를 깨면 토스트가 `[SYSTEM] 실버 → 골드. 보상:`으로 시작하고 `내 티어 골드`가 된다.
  - 사다리의 `마스터 62,000점`을 누르면 보상 영역 제목이 `마스터 보상`이고 `관문: 다문천왕 260레벨 확장 완료`가 보인다.
  - 내가 정한 보상: 보상 영역의 `내가 정한 보상 적기`를 눌러 `치킨`을 저장하면 그 티어의 보상 칸에 `치킨`이 보인다.
  - 사진: 깬 미션 `무도장 개인전 30단계 격파` 줄의 `사진 올리기`에 PNG를 넣으면 줄에 `data-captured="true"`가 붙는다. `되돌리기` 후 다시 깨도 사진이 남는다(1단계 포착 테스트를 옮김).
  - 기타 탭(`role="tab"` 이름 `/일렉기타/`)을 열면 `내 티어` 영역이 보이고 오류가 없다(자동 사다리).
  - 모바일 400×860: 첫 미션 줄 또는 주간 성장 버튼의 아래끝이 860 이하이고, `scrollWidth <= 400`이다.
  - 클라우드 테스트 두 개(빠른 두 번 탭, 다른 기기 저장)와 서명 반복 테스트는 대시보드 이름으로 바꿔 유지한다.
    - `cloudLens`의 프로젝트에 숙제 `주간 보스`·`주간 퀘스트`가 있다.
    - 주간 성장 탭에서 두 `완료`를 빠르게 누르면 `이번 주 패스 200/500`이고, 저장된 누름은 `['c1','c2']`다.
- [ ] **Step 4:** `npx playwright test tests/lens.spec.ts -g "대시보드|클라우드"` → FAIL
- [ ] **Step 5: 구현한다.**
  - `Dashboard`는 시안 `lens-challengers-dash.html`의 배치를 따르고, 계산은 Task 1 함수만 쓴다.
  - 깨기, 되돌리기, 누르기, 사진은 1단계 `Board`의 `change` 흐름(줄 세운 저장, 최신 상태 기준)을 그대로 옮긴다.
  - 티어가 오르면 `systemLine({kind:'tier'})` 토스트를 띄우고 문양이 커지는 연출을 한다.
  - 미션 분류: 제목에 `레벨`이 있으면 레벨, `BOSS`·`FINISH`이거나 어떤 티어의 `gate`면 관문, 그 밖은 수집·제작
  - 다음 목표 카드의 예상 주 수는 `ceil(((min+max)/2 시간) ÷ weeklyHours)`다.
  - 보상 칸은 훈장(`<티어> 훈장`), 칭호, 내가 정한 보상(`tiers[i].reward` 저장. `tiers`가 없는 프로젝트는 처음 적을 때 `tiersOf` 결과를 저장한다)이다.
- [ ] **Step 6:** `npx playwright test tests/lens.spec.ts` → PASS. Playwright MCP로 `npm run dev:local`을 열어 1440·400 두 폭에서 스크린샷을 확인한다.
- [ ] **Step 7:** 커밋 `Replace the 렌즈 card board with a season dashboard of tiers, missions and a weekly pass`

---

### Task 4: 새 프로젝트 흐름 (의뢰서 → 회신서 → 시즌 미리보기 → 실행)

**Files:**
- Create: `Intake.tsx`
- Modify: `LensPage.tsx`(`/lens/new` → `Intake`), `Editor.tsx`(`NewProject` 제거, `newProject`는 빈 보드 시작용으로 유지), `lens.module.css`
- Test: `tests/lens.spec.ts` (`'렌즈 · 새 프로젝트'`. 기존 `'만들기'`의 생성 테스트를 대체)

**Interfaces:**
- Consumes: Task 2 `buildPrompt`, `readAnswer`, `projectFromAnswer`, Task 1 `forecastTier`, `tiersOf`, 기존 `Photos.upload`
- Produces: `export function Intake({ save, photos }: { save: Save; photos: Photos })`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - 라이브러리 → `새 프로젝트`
  - 프로필: `목표`에 `토지 완독`, `대상`에 `박경리 토지`, `지금 상태`는 비운다. `의뢰서 발급`을 누르면 `분석 의뢰서` 영역이 보이고, `원문 보기`를 펼치면 `- 목표: 토지 완독`이 있다.
  - `의뢰서 복사`(클립보드 권한 부여)를 누르면 `회신서` 입력 칸이 보이고 포커스가 들어간다.
  - 회신서에 `answer-v3.md` 내용을 넣으면 `업적 24 · 숙제 13 · 티어 10 · 근거 16`이 보이고, `제출`이 활성화된다.
  - `answer-other.md`를 넣으면 `티어는 앱이 계산했습니다`가 보인다.
  - `제출` → 시즌 미리보기
    - 사다리 10개, `마스터` 옆에 `관문: 다문천왕 260레벨 확장 완료`
    - 주간 시간 버튼 `주 3시간`·`주 6시간`·`주 10시간`. 각각 `이번 시즌 예상: <티어>`(값은 `forecastTier`와 같다. 테스트는 함수 결과로 기대값을 만든다)
  - `실행` → 로딩 문구 `[SYSTEM] 시즌을 세팅하는 중` → 대시보드. 새 프로젝트의 `내 티어 입문`, 시즌 띠에 `토지 완독`
  - 업적이 0개인 답 → `업적을 하나도 읽지 못했습니다` 경고, `제출` 비활성
  - `빈 보드로 시작`을 누르면 `newProject`로 만든 빈 프로젝트의 대시보드가 열린다.
- [ ] **Step 2:** `npx playwright test tests/lens.spec.ts -g "새 프로젝트"` → FAIL
- [ ] **Step 3: 구현한다.**
  - 배치와 연출은 시안 v3(`lens-flow-v3.html`)의 흐름을 따른다.
    - 프로필 카드
    - 의뢰서가 내려오는 연출과 복사 도장
    - 회신서 칸
    - 제출하면 왼쪽으로 밀리고 오른쪽에서 미리보기가 들어옴
  - 시각 언어는 대시보드와 같게 맞춘다(어두운 창, 문양). 금색 그라데이션 버튼과 영수증 질감은 쓰지 않는다.
  - 사진은 `photos.upload`로 올리고 `project.photo`에 저장한다. 대시보드 시즌 띠는 `photo`가 있으면 그 사진, 없으면 `hero-default.svg`를 쓴다.
  - `asOf`는 오늘 서울 날짜의 연월이다(`'2026년 12월'`).
  - 실행할 때 `weeklyHours`는 고른 주간 시간이다.
- [ ] **Step 4:** `npx playwright test tests/lens.spec.ts` → PASS. 1440·400 스크린샷을 확인한다.
- [ ] **Step 5:** 커밋 `Set up a 렌즈 season from a copied request letter and a pasted reply`

---

### Task 5: 고치기 화면의 점수와 티어

**Files:** Modify `Editor.tsx`, `lens.module.css` · Test `tests/lens.spec.ts` (`'렌즈 · 만들기'`의 남은 테스트를 고침)

**Interfaces:**
- Consumes: Task 1 `tiersOf`, `TIER_NAMES`, `pointsFor`
- Produces: 업적 시트의 `점수` 칸(`points` 저장), 버튼 `티어 고치기` → 10줄 시트(문턱 입력, 관문 선택)

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - 거상 샘플 `고치기` → 업적 `다문천왕부 확보` 고치기 → `점수`를 `5000`으로 저장하면 대시보드 미션 줄에 `+5,000`이 보인다.
  - `티어 고치기`에서 문턱을 내림차순으로 넣으면 저장이 비활성이고 `문턱은 아래 티어보다 커야 합니다`가 보인다.
  - 관문을 `없음`으로 바꾸면 사다리의 `관문` 표시가 사라진다.
  - 기존 테스트 유지: 선행 순환 막기, 숙제 지워도 짬 유지(대시보드의 짬 코인 값으로 확인하게 고침), 프로젝트 설정의 리셋 요일
- [ ] **Step 2:** FAIL → **Step 3:** 구현한다. 티어 시트를 저장하면 `tiers`를 통째로 저장한다. 보상 1~3 칸은 업적 시트에서 숨긴다(점수로 대신함). `problemsOf`의 `reward` 경고는 `tiers`가 있는 프로젝트에서는 띄우지 않는다.
- [ ] **Step 4:** `npx playwright test tests/lens.spec.ts` → PASS
- [ ] **Step 5:** 커밋 `Edit 렌즈 mission points and the tier ladder by hand`

---

### Task 6: 문서와 마무리 검증

**Files:**
- Modify: `docs/documentations/lens/overview.md`(처음 5분을 의뢰서 흐름으로, 보드 읽기를 대시보드 읽기로), `docs/development/lens/development.md`(선택 필드, `lens-answer.ts`, 문양 스크립트), `docs/development/lens/service-card.md`(레벨 → 티어·점수, 손맛 = 미션 깨기와 티어 상승, 지표 표 갱신, 버전 1.1)
- Create: `docs/updates/2026-12-31-lens-season.md`, `docs/meetings/2026-12-31-lens-season.md`(대담 요지: 시안 세 번 실패의 원인 분석, 챌린저스 레퍼런스, A·1 결정, 비용 원칙)

- [ ] **Step 1:** 문서를 쓴다(`development.md`의 문서 작성 규칙을 따른다. 사용 안내에는 파일명·명령을 쓰지 않는다).
- [ ] **Step 2:** `npm run check` → PASS
- [ ] **Step 3:** `npm run test:access` → PASS(마이그레이션 없음 확인)
- [ ] **Step 4:** `npm run test:ui` → 전체 PASS. 떠 있는 서버가 있으면 먼저 종료한다. 테스트가 `undefined/` 아래 이미지를 다시 쓰면 커밋하지 않고 되돌린다.
- [ ] **Step 5:** `npm run ui:audit` → 렌즈 결함(심각·보통) 0
- [ ] **Step 6:** 커밋 `Document 렌즈 seasons: the request letter, the dashboard and the tier ladder`
