# 메타 월렛 놀 돈 통장·카드 한 줄·CRT 기록 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 생활비를 필수와 놀 돈 통장으로 나눠 보고하고, 카드로 쓴 생활비를 한 줄로 남기고, 기록 화면을 CRT 안에서 월 결산과 "알게 된 것"으로 돌아보게 한다.

**Architecture:** 규칙은 전부 `supabase/functions/_shared/money.ts`(import 없음)에 더한다. 놀 돈 판정은 생활비+놀 돈 통장을 한 풀로 계산해 기존 판정과 같게 두고, 통장별 계획은 표시용으로만 나눈다. 화면은 `Desk.tsx`(카드 한 줄, 결산 보기), `Records.tsx` → 새 `Crt.tsx`, `AccountForm.tsx`(놀 돈 역할), `samples.ts`(새 시점)를 고친다.

**Tech Stack:** React 19, TypeScript, CSS Modules(`terminal.module.css` + 새 `crt.module.css`), Playwright(규칙 테스트도 Playwright `test`)

**Spec:** `docs/superpowers/specs/2026-12-30-meta-wallet-play-account-crt-design.md`

## Global Constraints

- `money.ts`는 아무것도 import하지 않는다. 화면에서 금액을 다시 계산하지 않는다.
- `Program.version`은 2 그대로. 새 필드(`Report.card`, `Program.reviews`)는 선택이고 없으면 0 / `[]`로 읽는다.
- 놀 돈 통장이 없는 기록의 판정·지시·단계는 이전과 같다: 기존 `tests/meta-wallet.spec.ts` 규칙 테스트가 한 줄도 고치지 않고 통과해야 한다.
- 초과를 빨갛게 찍지 않는다. 결산 문구는 사실과 금액만.
- 400px 가로 넘침 없음, 누를 곳 44px 이상, CRT 본문 15px 이상.
- 효과음은 `sound.ts`의 토글을 따른다. 새 wav는 `scripts/meta-wallet-assets.mjs`가 0.35 볼륨으로 굽는다. `art/`는 커밋하지 않는다.
- 타이핑은 `reviews`에 없는 지난달 결산을 처음 볼 때만, `prefers-reduced-motion`이면 없음, 언제든 건너뛰기.
- 특정 게임의 글·로고·화면 모양 금지.
- 완료: `npm run check`, `npx playwright test tests/meta-wallet.spec.ts tests/auth.spec.ts` 통과, 1440·400 스크린샷 확인.

## Review Focus

1. 놀 돈 통장을 측정 중(stage 0)에 더했을 때: 측정 판정(`verdictOf`)이 생활비 변화를 두 통장 합으로 본다 → Task 1 테스트 `측정 중에 놀 돈 통장을 더해도 생활비는 두 통장의 합으로 잰다`.
2. 놀 돈 통장을 만들고 아직 월급날 전: 놀 돈 통장 잔액 0을 찍어도 초과가 생기지 않는다 → Task 1 테스트 `월급날 전에 더한 놀 돈 통장은 판정을 바꾸지 않는다`.
3. 놀 돈 통장을 뺐을 때(`closed`): 다음 보고부터 한 통장 계산, 지난 명세서에 이름 유지 → Task 1 테스트 `뺀 놀 돈 통장은 판정에서 빠진다`.
4. 결산 기간에 보고가 하나도 없는 달(세 주 이상 놓침): 결산이 빈 줄 없이 "보고 0번 · 놓친 주 N"을 찍는다 → Task 2 테스트 `보고 없는 달의 결산`.
5. 결산 한 줄을 남기는 중 다른 기기에서 저장 충돌: 기존 `WalletConflict` 경로로 최신 기록을 불러오고, 같은 월급날 review가 이미 있으면 다시 묻지 않는다 → Task 4 UI 테스트에 `addReview` 중복 무시 확인(규칙은 Task 2 `같은 월급날 review는 하나`).

---

## 파일 구조

| 파일 | 책임 |
|---|---|
| Modify `supabase/functions/_shared/money.ts` | `play` 역할, 풀 판정, 배분 분할, `Report.card`, 결산(`months`, `monthSummary`, `addReview`, `crtLines`) |
| Modify `src/modules/meta-wallet/AccountForm.tsx` | 더할 역할에 `play`(없을 때만), 안내 한 줄 |
| Modify `src/modules/meta-wallet/Desk.tsx` | 카드 한 줄 단계, 놀 돈 sub, 인출 대상에서 놀 돈 제외, 월급날 `결산 보기` |
| Modify `src/modules/meta-wallet/Papers.tsx` | 명세서 카드 줄 |
| Modify `src/modules/meta-wallet/terminal.module.css` | `--play` 색과 `data-role=play` |
| Create `src/modules/meta-wallet/Crt.tsx`, `crt.module.css` | CRT 틀, 타이핑, 결산, 한 줄 입력 |
| Modify `src/modules/meta-wallet/Records.tsx` | CRT 안으로, 결산 맨 위 |
| Modify `src/modules/meta-wallet/sound.ts` | `boot` 소리 |
| Modify `scripts/meta-wallet-assets.mjs` | `computer.webp`, `sfx/crt_boot.wav` 생성 |
| Modify `src/modules/meta-wallet/samples.ts` | 시점 `play` ("놀 돈 통장") |
| Modify `tests/meta-wallet.spec.ts`, `tests/auth.spec.ts` | 규칙·UI |
| Docs | 카드 1.3, design.md, overview.md, 회의록, updates |

---

### Task 1: 놀 돈 통장과 카드 한 줄 규칙

**Files:** Modify `supabase/functions/_shared/money.ts`; Test `tests/meta-wallet.spec.ts` (새 `test.describe('놀 돈 통장')`)

**Interfaces:**
- Produces:
  - `type Role = 'fixed' | 'live' | 'play' | 'save' | 'debt' | 'club'`; `roleNames.play = '놀 돈'`; `roles = ['live', 'play', 'fixed', 'club', 'debt', 'save']`
  - `playId(p: Pick<Program, 'accounts'>): string | null`
  - `spendIds(p: Pick<Program, 'accounts'>): string[]` — `[liveId, ...(playId ? [playId] : [])]`
  - `Report.card?: number`, `ReportInput.card?: number`
- 규칙:
  - **판정은 풀로.** `addReport`의 `over` = `max(0, pooledPlanned − Σ spendIds balances)`, 1천 원 미만 0. `pooledPlanned`는 지금의 생활비 계산식(`last.balances[live] + inflow(live)` 자리에 spendIds 합)을 그대로 쓴다. 지난 마감에 없던 통장 잔액은 0으로 본다. `missing`은 spendIds를 뺀 통장만.
  - `playLeft`, `dailyMoney`, `verdictOf`(측정한 생활비)도 spendIds 합. 기존 `liveId` 사용처를 전부 점검해 생활비 "양"을 뜻하는 곳은 합으로, "어느 통장"을 뜻하는 곳(지시 금액 배치)은 아래 규칙으로.
  - **표시용 계획(`plannedBalances`).** 놀 돈 통장이 있고 지난 마감 뒤가 아니라 **지난 마감 이전에 놀 돈 통장에 이체가 들어간 적이 있으면**(분할 시작) 통장별: 생활비 = `last.l + inflow(l) − essential × days/7`, 놀 돈 = `last.p + inflow(p) − (play × days/7 − (play − playNow) × min(1, days/7))`, 각자 100원 반올림, 0 바닥. 분할 시작 전에는 생활비 통장에 풀 계획, 놀 돈 통장 `null`.
  - `mustType`: spendIds 모두 매번.
  - `allot`: 권장 배분은 `amounts[live] = round(essential × days/7, unit)`, `amounts[play] = living(play) − amounts[live]`(합이 기존 `living(play)`와 같게). 내 배분은 사용자 금액 그대로, 모자랄 때 `give(play, 0)` 다음 `give(live, living(0))`, `play` 계산은 두 통장 합 기준.
  - `requiredOf`: play 0. 인출 대상 아님(화면에서 거름, Task 3).
  - `card`는 `over`·`missing`·단계에 쓰지 않는다.

- [ ] **Step 1: 실패 테스트 작성**
  - 헬퍼: `const withPlay = (p: Program) => ({ ...p, accounts: [...p.accounts, account('p', 'play')] })`
  - `놀 돈 통장이 있으면 월급날 지시를 필수와 놀 돈으로 나눈다`: `transferOrder(withPlay(chosen()), '2026-12-25').amounts` → `{ f: 500_000, l: 442_900, p: 487_100, s: 1_270_000 }`
  - `두 통장 사이에서 옮긴 돈은 초과가 아니다`: `q = pay(withPlay(chosen()), '2026-12-25')`; `a = report(q, '2026-12-28', { l: X, p: Y })`, `b = report(q, '2026-12-28', { l: X - 20_000, p: Y + 20_000 })` (X = 442_900 − 30_000, Y = 487_100 − 30_000) → `a.reports.at(-1)!.over === b.reports.at(-1)!.over`, 그리고 `a`의 `missing` 비어 있음.
  - `월급날 전에 더한 놀 돈 통장은 판정을 바꾸지 않는다`: `weeks(withPlay(chosen()), [1_900_000])` 에서 typed `{ l, p: 0 }`로 보고 → `over` 50_000(기존 테스트와 같은 값).
  - `측정 중에 놀 돈 통장을 더해도 생활비는 두 통장의 합으로 잰다`: `measured()`를 놀 돈 통장(첫 보고 0, 이후 `l`에서 10_000씩 옮김)으로 만들고 `verdictOf`가 원래 `verdictOf(measured())`와 같다.
  - `놀 돈 통장도 매번 찍는다`: `mustType(pay(withPlay(chosen()), '2026-12-25'), '2026-12-28')`에 `'p'` 포함, 그다음 주 `mustType(...)`은 `['l', 'p']`.
  - `뺀 놀 돈 통장은 판정에서 빠진다`: `accounts`에서 p를 `closed: true` → `spendIds` = `['l']`, `transferOrder` amounts에 `p` 없음.
  - `카드로 쓴 생활비는 남기기만 한다`: `addReport(q, { …, card: 40_000 })` → `reports.at(-1)!.card === 40_000`, `over`는 card 없을 때와 같음.
- [ ] **Step 2: FAIL 확인** — `npx playwright test tests/meta-wallet.spec.ts -g "놀 돈 통장"`
- [ ] **Step 3: 구현**
- [ ] **Step 4: PASS 확인** — 같은 명령 + `npx playwright test tests/meta-wallet.spec.ts`(기존 규칙 테스트 전부, 고치지 않고) + `npm run typecheck`
- [ ] **Step 5: 커밋** — `git commit -m "Let living money split into an essentials and a play account"`

### Task 2: 월 결산 규칙

**Files:** Modify `money.ts`; Test `tests/meta-wallet.spec.ts` (`test.describe('월 결산')`)

**Interfaces:**
- Consumes: Task 1 `Report.card`
- Produces:
  - `type Review = { payday: string; at: number; note: string }`; `Program.reviews?: Review[]`
  - `type Month = { from: number; fromDay: string; to: number | null; payday: string | null }`
  - `months(p: Program): Month[]` — 첫 보고 `at`부터. 경계는 이체 `at`. 마지막은 `to: null, payday: null`.
  - `type Summary = { reports: number; missedWeeks: number; keptWeeks: number; overWeeks: number; over: number; card: number; missing: { account: string; amount: number }[]; withdrawals: Withdrawal[]; reasons: { day: string; text: string }[]; saving: number; judged: boolean }`
  - `monthSummary(p: Program, m: Month, today: string): Summary` — 보고는 `from < at ≤ (to ?? ∞)`. `judged` = 기간 안에 `choice` 뒤 마감 보고가 있음. 넘긴/지킨 주는 choice 뒤 마감 보고만. `missedWeeks` = 기간 안 마감 보고에 찍힌 놓친 주 합(명세서 `blank`와 같은 계산; 진행 중이면 `missedWeeks(p, today)` 더함). `reasons` = 보고 이유(`reason` 비지 않은 것, 그 보고의 `day`) + 인출 사유(`day`), 날짜순. `saving` = 기간 시작 이체의 `savingOf(amounts)`(첫 기간은 `monthlyOrder` 기준) − over − missing 합 − 인출 합.
  - `lastMonth(p: Program, today: string): Month | null` — `to`가 있는 마지막 기간. 단 `pendingPayday(p, today)`가 있으면 `{ from: 마지막 이체 at ?? 첫 보고 at, to: Date.now 대신 마지막 보고 at, payday: pending }`(아직 이체 전에도 지난달 결산을 본다).
  - `addReview(p: Program, r: Review): Program` — 같은 `payday`가 있으면 `p` 그대로.
  - `crtLines(p: Program, m: Month, today: string): string[]` — 스펙 예시 순서: 머리(`${M}월 ${D}일 월급날 결산` 또는 진행 중 `이번 달 지금까지`), 지난 review가 있으면 `지난달에 알게 된 것: …`, `보고 N번 · 놓친 주 N`, judged면 `놀 돈 지킨 주 N · 넘긴 주 N (합 X원)` 아니면 `측정 중: 넘겨도 세지 않습니다`, card > 0이면 `카드로 쓴 생활비 X원`, missing·인출 통장별 `○○ 통장에서 뺀 돈 X원`, 구분선 `─`×26, 이유들 `M/D  text`(인출은 `M/D  통장이름: text`), 구분선, `이번 달 모은 돈 X원`, `${stage}단계 ${stageNames} · ${stageProgress}`. 금액은 `won` 형식 + `원`.

- [ ] **Step 1: 실패 테스트**
  - 픽스처: `p = explain(weeks(chosen(), [1_900_000, 1_740_000]), '2026-12-07', '친구 생일')`(첫 주 over 50_000; 보고 id는 날짜); `p = withdraw(p, { id: 'w', at: at('2026-12-10'), day: '2026-12-10', account: 's', amount: 100_000, reason: '병원비' })`; 12-14 보고에 `card: 30_000`을 넣도록 `weeks` 대신 `addReport` 직접; `p = pay(p, '2026-12-25')`.
  - `결산 기간은 월급날 이체로 나뉜다`: `months(p).map(m => m.payday)` → `['2026-11-25', '2026-12-25', null]`.
  - `한 달의 보고, 넘긴 주, 카드, 인출, 이유를 모은다`: `monthSummary(p, months(p)[1], '2026-12-26')` → `{ reports: 3, overWeeks: 1, keptWeeks: 1, over: 50_000, card: 30_000, judged: true, reasons: [{ day: '2026-12-07', text: '친구 생일' }, { day: '2026-12-10', text: '병원비' }] }` 일치(`toMatchObject`), `withdrawals.length` 1.
  - `측정 기간의 결산은 판정하지 않는다`: `monthSummary(p, months(p)[0], …)` → `{ judged: false, overWeeks: 0 }`.
  - `보고 없는 달의 결산`: 12-25 이체 뒤 보고 없이 2027-01-26 이체 가정(`pay` 두 번째) → 그 기간 `{ reports: 0 }`, `crtLines`에 `보고 0번` 포함, 빈 문자열 줄 없음.
  - `같은 월급날 review는 하나`: `addReview` 두 번(note 다름) → `reviews.length` 1, 첫 note 유지.
  - `CRT 줄은 결산 순서대로`: `crtLines(p, months(p)[1], '2026-12-26')` 첫 줄 `'12월 25일 월급날 결산'`, `'놀 돈 지킨 주 1 · 넘긴 주 1 (합 50,000원)'`, `'카드로 쓴 생활비 30,000원'`, `'12/7  친구 생일'`, `'12/10  s: 병원비'`(픽스처 통장 이름이 id) 포함.
  - `지난 달 결산은 이체 전에도 본다`: 이체 전 `p`(12-24 이후 pending)에서 `lastMonth(p, '2026-12-26')?.payday === '2026-12-25'`.
- [ ] **Step 2–4: FAIL → 구현 → PASS** (`-g "월 결산"`, 전체 spec)
- [ ] **Step 5: 커밋** — `"Sum up each month between paydays for the records"`

### Task 3: 단말기 — 놀 돈 통장 보고와 카드 한 줄

**Files:** Modify `AccountForm.tsx`, `Desk.tsx`, `Papers.tsx`, `terminal.module.css`, `samples.ts`; Test `tests/meta-wallet.spec.ts`(로컬 체험 describe)

**Interfaces:**
- Consumes: `playId`, `spendIds`, `Report.card`, `ReportInput.card`
- Produces: `sampleStages`에 `{ id: 'play', label: '놀 돈 통장' }`(`SampleStage`에 `'play'`)

- [ ] **Step 1: UI 실패 테스트** `'놀 돈 통장이 있으면 두 장을 긁고, 카드로 쓴 생활비를 한 줄 남긴다'`: 시점 `놀 돈 통장` → `보고하기` → 생활비 카드 찍고 긁기 → `놀 돈 카드 긁기`(카드 이름은 샘플 `데이트`: 버튼 `데이트 카드 긁기`) → 액정 heading `이번 주 카드로 쓴 생활비를 찍으세요.` → 40000 찍고 `긁기` → `계획대로입니다` → 주간 명세서에 `카드로 쓴 생활비` `40,000` 보임. 두 번째 테스트: 같은 흐름에서 `없습니다` → 명세서에 `카드로 쓴 생활비` 없음. 세 번째: `설정`의 `더할 통장의 역할` select에 `놀 돈` option, `놀 돈 통장` 시점에서는 없음. 네 번째: `인출 신고` 목록에 `데이트` 없음.
- [ ] **Step 2: FAIL 확인**
- [ ] **Step 3: 구현**
  - `AccountForm`: `more`에 `'play'`(열린 놀 돈 통장이 없을 때만). 고르면 select 아래 `<p className={s.note}>놀 돈 통장을 두면 생활비 통장에는 필수만 넣습니다. 다음 월급날부터 나눠 지시합니다.</p>`. Opening도 이 컴포넌트를 쓰므로 개통의 "쓰는 통장과 맞추세요"에서도 고를 수 있다(새 질문이 아니라 같은 목록의 선택지).
  - `Desk` 보고: `!id` 분기(나머지 계획대로) 전에 카드 단계. Mode `report`에 `card: number | null`(null = 아직 안 물음)과 `cardAsked` 추가. 첫 보고(`!p.reports.length`)는 건너뜀. 액정 `say: '이번 주 카드로 쓴 생활비를 찍으세요.'`, `sub: '카드값이 나갈 때 잔액으로 판정합니다. 여기서는 남기기만 합니다.'`, pad(기본 0, enter `긁기`), action `없습니다`(card 0). `submit`에 `card` 전달.
  - 평소 화면 sub: 놀 돈 통장이 있고 마지막 보고에 둘 다 있으면 `놀 돈 통장 X원 · 생활비 통장 Y원`을 기존 sub 앞에.
  - 인출 대상: `a.role !== 'live' && a.role !== 'play'`, sub `생활비와 놀 돈은 신고하지 않습니다.`
  - `Papers.Statement`: `r.card` > 0이면 `<Line name="카드로 쓴 생활비" value={money(r.card)} />`(이유 줄 앞).
  - CSS: `--play`(청록·아이보리 팔레트 안, 기존 다섯 색과 구분: 제안 `#3f6f8f`), `.card[data-role=play]`, `.list [data-role=play] i`.
  - `samples.ts` `'play'`: `'rest'`와 같은 진행에 놀 돈 통장(`{ id: 'play', name: '데이트', role: 'play' }`, 생활비 이름 `식비`), 첫 월급날 뒤 분할, 카드 한 줄 있는 주 2번(30_000, 40_000), 넘긴 주 1번(`'영화 예매가 겹침'`), 월급날 하나 지나 `lastMonth`가 있음. 실제 규칙으로 하루씩 진행(손으로 상태를 꾸미지 않음). `체험 예시는 어느 날짜에 열어도 이름대로의 상태다` 테스트에 `play` 케이스 추가: `playId` 있음, `reports.some(r => r.card)`.
- [ ] **Step 4: PASS 확인** + 400px 테스트(`모든 시점이 넘치지 않고`)가 새 시점까지 통과
- [ ] **Step 5: 커밋** — `"Report a play account and the living money paid by card"`

### Task 4: CRT 기록과 월 결산

**Files:** Create `Crt.tsx`, `crt.module.css`; Modify `Records.tsx`, `Desk.tsx`, `sound.ts`, `scripts/meta-wallet-assets.mjs`, `WalletPage.tsx`(필요 시 라우트 state), public 에셋; Test `tests/meta-wallet.spec.ts`, `tests/auth.spec.ts`

**Interfaces:**
- Consumes: `months`, `lastMonth`, `monthSummary`, `crtLines`, `addReview`, `Review`
- Produces:
  - `sound.ts`: `Sound`에 `'boot'`(파일 `crt_boot`)
  - `<Crt label: string; children>` — 틀(본체 이미지 또는 모바일 화면). `<Typed lines: string[]; animate: boolean; onDone(): void>` — 타이핑.
  - `Records` props: `{ p; today; busy; save }` (`WalletPage` 라우트에서 넘김)

- [ ] **Step 1: 에셋** — 스크립트에 `computer_body.png` → `public/meta-wallet/computer.webp`(너비 1086, 원본 비율, CRT 안전 영역은 manifest percent 그대로 CSS에 사용)와 `sfx/crt_boot.wav`(0.35)를 추가하고, 압축 푼 팩(`/private/tmp/.../scratchpad/pack/meta_wallet_asset_pack_v1` 또는 `art/meta-wallet` zip을 풀어서)으로 실행. 생성 파일만 커밋. `단말기 부품 이미지를 모든 시점에서 불러온다` 테스트에 `computer.webp` 추가(기록 화면에서).
- [ ] **Step 2: UI 실패 테스트**
  - `'월급날에 결산을 보고 한 줄 남긴 뒤 이체로 돌아온다'`(reducedMotion reduce): 시점 `놀 돈 통장`을 월급날로 진행한 상태가 필요하면 시점 `월급날` 사용 → 이체 지시서 액정의 `결산 보기` → URL `/meta-wallet/records` → region `기록` 안 heading 또는 텍스트 `월급날 결산` 즉시 보임, `보고`·`놀 돈 지킨 주` 줄 → `이번 달 알게 된 것` 입력 `금요일마다 넘긴다` → `남기기` → `월급날로` → `이체했습니다` 버튼 보임 → 다시 기록 → `지난달에 알게 된 것`이 아니라 같은 결산 아래 `금요일마다 넘긴다`가 보이고 입력칸 없음.
  - `'새 결산은 처음 한 번만 찍히고 건너뛸 수 있다'`(reducedMotion 없음): 기록 진입 → `건너뛰기` 버튼 보임 → 누르면 마지막 줄까지 즉시 → `건너뛰기`(한 줄) 누름 → 새로고침 뒤 기록 → `건너뛰기` 버튼 없음(이미 본 결산).
  - 400px: 기록 화면 넘침 없음, 본체 이미지 대신 화면만(`computer.webp` img가 `display: none` 또는 없음).
  - `tests/auth.spec.ts`: 서버 저장 경로로 `남기기` 후 새로고침해도 남아 있음.
- [ ] **Step 3: FAIL 확인**
- [ ] **Step 4: 구현**
  - `Records`: 내용 순서 = 결산(`lastMonth` 있으면 그것, 없으면 진행 중 `months(p).at(-1)`) → 지난 결산 목록(`<details>` "지난 결산", 각 `crtLines` 바로 표시와 그 달 review note) → 선 그래프 → 단계 → 인출 → 지난 명세서(종이 컴포넌트를 CRT 색으로 쓰기 위해 `data-crt` 스코프 CSS로 덮음).
  - 타이핑 조건: `lastMonth` 있고 `reviews`에 그 `payday`가 없고 reduced motion 아님. 부팅 420ms(`scaleY(.004)→1`, `boot` 소리) → 줄마다 글자당 18ms, `key` 소리 4글자마다. 아무 키·클릭·`건너뛰기`로 완료. 전체 글은 `srOnly`로 처음부터, 보이는 쪽은 `aria-hidden`.
  - 마지막: `<label>이번 달 알게 된 것<input maxLength={60} /></label>` + `남기기` / `건너뛰기`. `save(from => addReview(from, { payday, at: Date.now(), note }))`. 남긴 뒤 결산 아래 `알게 된 것: note` 한 줄. `location.state?.from === 'payday'`이면 `월급날로` 링크(`/meta-wallet`).
  - `Desk` 월급날 액정 actions에 `결산 보기`(`navigate('/meta-wallet/records', { state: { from: 'payday' } })`), `아직 안 들어옴` 앞.
  - CSS: 640px 이상 본체 박스 `aspect-ratio: 1448 / 1086`, 화면 `position:absolute; left:24.86%; top:14.09%; width:50.07%; height:50.64%; overflow:auto`. 본체 높이가 뷰포트보다 크면 `max-height: calc(100dvh - 머리글)`로 줄이고 폭은 비율로. 640px 미만 본체 숨김, 화면 전체 폭·`border-radius: 18px`. 배경 어두운 청록(제안 `#0b2a2a`), 글자 아이보리(`#f1e6cc`), 주사선 `repeating-linear-gradient(0deg, transparent 0 2px, rgb(0 0 0 / .18) 2px 3px)`, 인광 `text-shadow: 0 0 6px rgb(241 230 204 / .35)`. 글꼴은 기존 나눔고딕코딩, 15px.
- [ ] **Step 5: PASS 확인**
- [ ] **Step 6: 커밋** — `"Move the records into a CRT and print the month on it"`

### Task 5: 문서, 시각 점검, 전체 검증

**Files:** Modify `docs/development/meta-wallet/service-card.md`(1.3), `docs/development/meta-wallet/design.md`(2항 통장 표·판정·카드 줄·결산, 3항 놀 돈 색·CRT 재료와 연출), `docs/development/meta-wallet/principles.md`(놀 돈 풀 판정, 카드 줄은 기록만, 결산은 money.ts에서 문장까지), `docs/documentations/meta-wallet/overview.md`(통장 표, 보고 4단계에 카드 한 줄, 기록·결산 절); Create `docs/meetings/2026-12-30-meta-wallet-qa.md`(배경·검토·결정·후속: 이 대화의 QA 세 가지, 돈 구분, CRT 안 A, AI가 정한 것 3·4·5, 후속에 "결산 프린터", "실사용 2주 뒤 놀 돈 풀 판정 재검토"), `docs/updates/2026-12-30-meta-wallet-play-account-crt.md`

- [ ] **Step 1:** 문서 작성(기존 문서의 합니다체·표 형식을 따른다)
- [ ] **Step 2:** `npm run ui:audit`로 1440·400 캡처, `ui-audit` 스킬 기준 S5·S6 판정을 회의록 "결과"에 적는다. Playwright MCP로 `npm run dev:local`의 `놀 돈 통장` 시점 단말기·기록 화면 직접 확인 후 서버 종료.
- [ ] **Step 3:** `npm run check` → 에러 0
- [ ] **Step 4:** `npx playwright test tests/meta-wallet.spec.ts tests/auth.spec.ts tests/today-push.spec.ts` → 전부 PASS(알림 함수가 `money.ts`를 같이 쓰므로 `today-push`도)
- [ ] **Step 5:** 커밋 — `"Document the play account, the card line, and the CRT records"`
