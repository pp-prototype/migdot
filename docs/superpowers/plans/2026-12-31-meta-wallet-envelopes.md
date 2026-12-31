# 메타 월렛 봉투 모형 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 메타 월렛을 봉투(식비·데이트비·놀 돈·모아쓰기) 모형으로 바꾸고, 주간 보고 결과를 CRT에 타이핑하며, 카드를 픽셀아트 에셋으로 바꾼다.

**Architecture:** 규칙은 `supabase/functions/_shared/money.ts` 한 파일(의존성 없음, Deno·Vite·Node 공용)에 둔다. 데이터는 `Program`을 version 3으로 올리고 `readProgram`이 version 2를 변환한다. 화면은 기존 단말기(`Terminal`), CRT(`Crt`/`Typed`), 종이(`Papers`)를 재사용한다.

**Tech Stack:** React 19, Vite, Tailwind 4 + CSS modules, Supabase(jsonb 한 행), Playwright(규칙 테스트도 `tests/meta-wallet.spec.ts`에서 순수 함수로 돈다).

**Spec:** `docs/superpowers/specs/2026-12-31-meta-wallet-envelopes-design.md`

## Global Constraints

- `money.ts`는 import가 없어야 한다(Deno Edge Function, Vite, Node가 함께 읽는다).
- 금액 단위: 이체 지시 100원(월급날)·1000원(월 평균), 판정 무시 기준 1000원 미만(R6 그대로).
- 결제마다 적는 기록은 만들지 않는다. 주간 보고에 새로 붙는 입력은 "통장이 늘었을 때 어디서 옮겼나"와 "결제일 뒤 카드값" 두 개뿐이고, 둘 다 해당할 때만 나온다.
- 화면 문구는 교관 말투(사실, 규칙, 다음 행동). 빨간 초과 표시나 거절 표시는 쓰지 않는다(S6).
- CRT는 글자를 한 자씩 찍는 느낌만 가져온다. 특정 게임의 문구나 생김새는 쓰지 않는다. 색은 유리 `#0b2a2a`, 인광 `#f1e6cc`.
- 실제 은행 이름이나 로고를 에셋에 넣지 않는다.
- 작업이 끝나면 `npm run check`, `npx playwright test tests/meta-wallet.spec.ts`를 통과해야 한다.

## 계획에서 정한 것 (설계 문서 보완)

1. **봉투 간 이동은 물어서 안다.** 잔액만으로는 옮긴 돈과 쓴 돈을 가를 수 없다. 봉투 통장 잔액이 들어온 이체보다 늘었을 때만, 그 보고에서 "식비 통장이 50,000 늘었습니다. 어느 통장에서 옮겼습니까?"를 한 번 묻는다. 금액은 늘어난 만큼을 미리 채우고, 통장 버튼을 누르거나 "옮긴 돈 아님"(이자·환불)을 누른다.
2. **놀 돈 식은 R6 배분 규칙을 그대로 보인다.** 저축은 놀 돈을 정한 뒤 남는 돈이라서, "놀 돈 = 나머지"로 보이면 순환한다. 그래서 식은 `월급 − 정해진 돈(고정비·회비·상환) − 식비 − 데이트비 − 모아쓰기 = 남는 돈`, `놀 돈 = 남는 돈의 절반, 월급의 10%까지`, `나머지는 저축`으로 보인다.
3. **놀 돈 통장이 없으면 R6 판정을 쓴다.** 변환 직후처럼 놀 돈 통장이 없을 때는 식비+데이트 통장 합에서 필수를 뺀 나머지로 놀 돈을 판정한다(R6의 합산 판정). 놀 돈 통장이 생기면 놀 돈 통장만으로 판정한다.
4. **잠긴 통장은 월 1회 찍는다.** 월급날 이체 뒤 첫 보고에서 모든 통장을 찍는 R6 규칙(`mustType`)을 그대로 쓴다. 주간 보고의 "나머지는 계획대로입니까?" 단계만 없앤다. 서비스 카드 3항("모든 통장은 한 달에 한 번 확인한다")과 같다.
5. **측정 판정(`verdictOf`)은 필수 예산을 덮어쓰지 않는다.** 판정은 놀 돈만 정한다. 식비·데이트비 예산은 3개월 평균 제안으로만 바뀐다.
6. **모임 회비**는 월급 통장(`salaryAccount`)에서 나가는 청구서(`dues: true`)다. 따로 이체하지 않는다.
7. **카드로 쓴 돈은 카드가 아니라 봉투별로 받는다.** 카드값을 미리 채울 때 카드가 한 장이면 지난 결제일 이후 찍은 카드 합을 쓰고, 두 장 이상이면 0으로 둔다.

## Review Focus

1. **변환한 기록을 연 날:** 생활비·놀 돈·모임 통장이 있던 version 2 기록이 오류 없이 열리고, 지난 보고와 결산이 그대로 보여야 한다. Task 1에 테스트가 있다.
2. **한 주에 옮기기와 쓰기가 함께 일어남:** 데이트 → 식비로 50,000을 옮기고 식비에서 30,000을 썼다면 식비는 20,000 늘어 보인다. 옮긴 돈 50,000을 적으면 식비 30,000·데이트 50,000을 쓴 것으로 나와야 한다(데이트가 실제로 줄어든 만큼). Task 2에 테스트가 있다.
3. **카드값이 잠긴 통장(고정비)에서 나감:** 인출로 잡히면 안 된다(`missing`에 들어가지 않는다). Task 3에 테스트가 있다.
4. **놓친 주가 있는 뒤의 보고:** 두 주를 건너뛰고 보고하면 쓴 돈은 그 기간 전체이고, 놀 돈 판정은 R6처럼 한 주 몫으로 본다. Task 2에 테스트가 있다.
5. **결산이 세 번보다 적음:** 3개월 평균 자리에 "평균 없음"이 나오고, 예산 바꾸기 제안이 나오지 않아야 한다. Task 4에 테스트가 있다.

---

## File Structure

| 파일 | 맡는 일 |
|---|---|
| `supabase/functions/_shared/money.ts` | v3 타입, 변환, 봉투별 쓴 돈, 판정, 배분, 결산, CRT 줄 |
| `tests/meta-wallet.spec.ts` | 규칙 테스트(픽스처 v3로) + 단말기 UI 테스트 |
| `src/modules/meta-wallet/Desk.tsx` | 보고 흐름(봉투 카드, 봉투별 카드 금액, 이동, 카드값), CRT 주간 결과, 월급날 예산 제안 |
| `src/modules/meta-wallet/Opening.tsx`, `ItemForm.tsx`, `AccountForm.tsx`, `accounts.ts`, `Setup.tsx` | 개통·설정: 봉투 통장, 예산 세 개, 회비, 카드 |
| `src/modules/meta-wallet/Papers.tsx` | 배분표·이체 지시서에 놀 돈 식 |
| `src/modules/meta-wallet/Records.tsx` | 월 결산의 봉투 줄과 초과 이유 |
| `src/modules/meta-wallet/today.ts`, `samples.ts` | 허브 카드 문구, 로컬 체험 예시(v3) |
| `src/modules/meta-wallet/Terminal.tsx`, `terminal.module.css`, `public/meta-wallet/card.webp`, `art/meta-wallet/card.svg` | 픽셀 카드와 홈 |
| `docs/…` | 서비스 카드 1.4, design.md 2항, documentations, updates |

---

### Task 1: v3 모형과 변환

**Files:**
- Modify: `supabase/functions/_shared/money.ts` (타입 1-75행, 계좌 도우미 117-140행, `readProgram` 625행)
- Test: `tests/meta-wallet.spec.ts` (픽스처 1-40행, 새 `describe('봉투 모형')`)

**Interfaces:**
- Produces:
  - `type Role = 'fixed' | 'food' | 'date' | 'play' | 'sink' | 'save' | 'debt'`
  - `type Envelope = 'food' | 'date' | 'play' | 'sink'`, `const envelopes: Envelope[] = ['food', 'date', 'play', 'sink']`
  - `roleNames`: `{ fixed: '고정비', food: '식비', date: '데이트비', play: '놀 돈', sink: '모아쓰기', save: '저축', debt: '상환' }`
  - `Program.version: 3`; `essential` 제거; `budgets: { food: number; date: number; sink: number }`(월); `play`는 주 금액 그대로; `cards: Card[]`
  - `type Card = { id: string; name: string; account: string; dom: number }`
  - `Bill`에 `dues?: true`
  - `Report`: `card?: Partial<Record<Envelope, number>>`(v2의 숫자 `card`는 변환 때 `{ food: n }`), `spent?: Partial<Record<Envelope, number>>`, `moves?: Move[]`, `cardBills?: { card: string; amount: number }[]`
  - `type Move = { from: string | null; to: string; amount: number }`(`from` null: 옮긴 돈 아님)
  - `envelopeId(p, e: Envelope): string | null`: 그 봉투의 열린 통장(봉투마다 0~1개, `food`는 1개 필수)
  - `essentialWeek(p): number = weeklyOf(p.budgets.food + p.budgets.date)`
  - `spendIds(p)`: 놀 돈 통장이 있으면 `[play]`, 없으면 `[food, date?]`(계획에서 정한 것 3)
  - `duesTotal(p)`(이전 `clubTotal`), `migrate(v2): Program`, `readProgram`은 v2면 `migrate`, v3면 그대로

- [ ] **Step 1: 픽스처를 v3로 바꾸고 변환 테스트를 쓴다**

`opened()`는 `version: 3`, `accounts: [account('f','fixed'), account('l','food'), account('s','save')]`, `budgets: { food: 434_286, date: 0, sink: 0 }`(`essentialWeek` = 100,000이 되어 R6 숫자가 그대로 나온다), `cards: []`. 파일 안의 `'live'`는 `'food'`, `'club'`은 회비 청구서로 바꾼다.

```ts
test.describe('봉투 모형', () => {
  test('v2 기록은 생활비를 식비로, 모임 통장을 회비로 옮겨 연다', () => {
    const v2 = { version: 2, essential: 100_000, play: 50_000, salaryAccount: 'f',
      accounts: [{ id: 'f', name: '월급', role: 'fixed' }, { id: 'l', name: '생활비', role: 'live' }, { id: 'p', name: '데이트', role: 'play' }, { id: 'c', name: '모임', role: 'club' }, { id: 's', name: '저축', role: 'save' }],
      bills: [{ id: 'club', name: '동호회', amount: 30_000, dom: 10, account: 'c' }], reports: [{ id: 'r', day: DAY, card: 20_000 /* … */ }], transfers: [], /* 나머지 v2 필드 */ }
    const p = readProgram({ program: v2 })!
    expect(p.version).toBe(3)
    expect(p.accounts.map(a => [a.id, a.role, !!a.closed])).toEqual([['f','fixed',false],['l','food',false],['p','play',false],['c','fixed',true],['s','save',false]])
    expect(p.bills[0]).toMatchObject({ account: 'f', dues: true })
    expect(p.budgets).toEqual({ food: 434_000, date: 0, sink: 0 }) // 100,000 × 30.4 / 7, 1000원 단위
    expect(p.reports[0].card).toEqual({ food: 20_000 })
    expect(p.cards).toEqual([])
  })
  test('봉투 통장과 판정 통장', () => {
    const p = opened({ accounts: [account('f','fixed'), account('l','food'), account('d','date'), account('p','play'), account('k','sink'), account('s','save')] })
    expect(envelopeId(p, 'date')).toBe('d')
    expect(spendIds(p)).toEqual(['p'])
    expect(spendIds(opened())).toEqual(['l'])
    expect(essentialWeek(opened({ budgets: { food: 434_286, date: 0, sink: 0 } }))).toBe(100_000)
  })
})
```

- [ ] **Step 2: 실행해서 실패를 확인한다**

Run: `npx playwright test tests/meta-wallet.spec.ts -g "봉투 모형"`
Expected: FAIL (타입·함수 없음)

- [ ] **Step 3: 타입, `migrate`, 도우미를 구현한다**

`migrate`: `live`→`food`, `play`→`play`, `club`→역할 `fixed`로 바꾸고 `closed: true`, 그 통장의 청구서는 `account: salaryAccount, dues: true`. `budgets.food = round(essential × MONTH / 7, 1000)`, `date`·`sink` 0. `cards: []`. 숫자 `card` → `{ food }`. `roles` 순서: `['food','date','play','sink','fixed','debt','save']`. `essential`을 읽던 곳(`bufferGoal`, `monthlyLiving`, `guideOf`, `allot`, `verdictOf`, `playLeft`, `pooledPlanned`, `plannedBalances`, `requiredOf`)은 모두 `essentialWeek(p)`로 바꾼다. `choose`에서 `essential:` 대입을 지운다(계획에서 정한 것 5). `clubTotal`/`billsOf(p,'club')` → `duesTotal(p)` = `dues`인 청구서 합. `billsOf(p,'fixed')`는 `dues`가 아닌 청구서만.

- [ ] **Step 4: 전체 규칙 테스트를 돌린다**

Run: `npx playwright test tests/meta-wallet.spec.ts -g "봉투 모형|첫날|측정|한 주|월급날|월 결산|알림"`
Expected: PASS. R6 숫자가 바뀐 테스트가 있으면 이유(예: `club` 통장이 회비로 바뀜)를 커밋 메시지에 적는다. `'놀 돈 통장'` describe는 Task 2에서 고치므로 이 단계에서는 건너뛴다.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/_shared/money.ts tests/meta-wallet.spec.ts
git commit -m "Move Meta Wallet to envelopes: food, date, play and sink accounts with monthly budgets"
```

---

### Task 2: 봉투별 쓴 돈, 이동, 놀 돈 판정

**Files:**
- Modify: `supabase/functions/_shared/money.ts` (`addReport` 318행, `playLeft` 290행, `pooledPlanned`, `plannedBalances`, `dailyMoney`)
- Test: `tests/meta-wallet.spec.ts` (`describe('놀 돈 통장')`을 `describe('봉투의 한 주')`로 고쳐 쓴다)

**Interfaces:**
- Consumes: Task 1의 `Envelope`, `envelopeId`, `Move`, `Report.card`
- Produces:
  - `ReportInput = { id; at; day; typed: Balances; card?: Partial<Record<Envelope, number>>; moves?: Move[]; cardBills?: { card: string; amount: number }[] }`
  - `risenBy(p, typed: Balances, day: string): { account: string; amount: number }[]`: 봉투 통장 가운데 `직전 잔액 + 이체 − 카드값`보다 1000원 이상 늘어난 통장과 그 금액(Desk가 이동 질문에 쓴다)
  - `addReport`가 `spent`를 저장한다: 봉투마다 `직전 잔액 + 이체 − 지금 잔액 − 나간 이동 + 들어온 이동 − 그 통장에서 나간 카드값 + card[봉투]`, 0 미만이면 0
  - `over`: 놀 돈 통장이 있으면 `max(0, spent.play − playNow(p) × min(1, 지난 마감부터 날 수 / 7))`(R6처럼 한 주 몫으로 본다), 없으면 R6 합산 규칙
  - `envelopePace(p, today): { envelope: Envelope; account: string; left: number; days: number; daily: number }[]`: 마지막 보고의 잔액, 다음 월급날까지 날 수, 하루 쓸 돈(100원 내림). `play`는 `left = playLeft(p)`이고 `days`는 다음 보고일까지

- [ ] **Step 1: 테스트를 쓴다** (`envelopes()` 픽스처: `f, l(food), d(date), p(play), s`, 월급날 이체 뒤)

```ts
test('봉투마다 줄어든 만큼이 쓴 돈이고, 놀 돈 통장만 판정한다', () => {
  // q: 12/25 이체 뒤. l 400,000, d 200,000, p 300,000. 한 주 놀 돈 70,000.
  const r = report(q, '2026-12-28', { l: 350_000, d: 180_000, p: 210_000 }).reports.at(-1)!
  expect(r.spent).toEqual({ food: 50_000, date: 20_000, play: 90_000 })
  expect(r.over).toBe(20_000)
})
test('옮긴 돈은 쓴 돈이 아니다', () => {
  // 데이트 → 식비 50,000, 식비에서 30,000 사용
  expect(risenBy(q, { l: 420_000, d: 150_000, p: 300_000 }, '2026-12-28')).toEqual([{ account: 'l', amount: 20_000 }])
  const r = addReport(q, { id: 'm', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 420_000, d: 150_000, p: 300_000 }, moves: [{ from: 'd', to: 'l', amount: 50_000 }] }).reports.at(-1)!
  expect(r.spent).toMatchObject({ food: 30_000, date: 0 })
  expect(r.moves).toEqual([{ from: 'd', to: 'l', amount: 50_000 }])
})
test('옮긴 돈 아님을 고르면 늘어난 돈은 쓴 돈에서만 빠진다', () => {
  const r = addReport(q, { id: 'i', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 410_000, d: 200_000, p: 300_000 }, moves: [{ from: null, to: 'l', amount: 10_000 }] }).reports.at(-1)!
  expect(r.spent!.food).toBe(0)
})
test('카드로 쓴 돈은 그 봉투의 쓴 돈에 더한다', () => {
  const r = addReport(q, { id: 'c', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { date: 40_000 } }).reports.at(-1)!
  expect(r.spent).toMatchObject({ food: 0, date: 40_000, play: 0 })
})
test('두 주를 놓친 뒤의 보고는 놀 돈을 한 주 몫으로 본다', () => {
  const r = report(q, '2027-01-11', { l: 300_000, d: 150_000, p: 160_000 }).reports.at(-1)!
  expect(r.spent!.play).toBe(140_000)
  expect(r.over).toBe(70_000)
})
test('놀 돈 통장이 없으면 R6처럼 식비 통장에서 필수를 뺀 나머지로 판정한다', () => {
  expect(weeks(chosen(), [1_900_000]).reports.at(-1)!.over).toBe(50_000)
})
test('주간 보고는 봉투만 묻는다', () => {
  expect(mustType(report(q, '2026-12-28', { l: 1, d: 1, p: 1, f: 500_000, s: 0 }), '2027-01-04')).toEqual(['l', 'd', 'p'])
})
```

- [ ] **Step 2: 실행해서 실패를 확인한다** — Run: `npx playwright test tests/meta-wallet.spec.ts -g "봉투의 한 주"` / Expected: FAIL
- [ ] **Step 3: `risenBy`, `addReport`(spent·moves·card·over), `envelopePace`, `playLeft`(놀 돈 통장이 있으면 `playNow − spent.play` 기준)를 구현한다.** `mustType`의 주간 대상은 `envelopes`에 있는 통장(`sink` 포함)이다.
- [ ] **Step 4: 실행해서 통과를 확인한다** — 같은 명령 / Expected: PASS. 이어서 전체 파일의 규칙 테스트도 PASS
- [ ] **Step 5: Commit** — `git commit -am "Count what each envelope spent, ask where risen money came from, and judge play money on its own account"`

---

### Task 3: 카드와 카드값

**Files:**
- Modify: `money.ts` (`expected` 247행, `plannedBalances`, `addReport`)
- Test: `tests/meta-wallet.spec.ts` (`describe('카드값')`)

**Interfaces:**
- Consumes: Task 2의 `ReportInput.cardBills`, `spent` 계산
- Produces:
  - `cardBillsDue(p, today): { card: Card; guess: number }[]`: 결제일(`dom`)이 마지막 보고와 오늘 사이에 지났고, 그 결제일 뒤로 기록된 `cardBills`가 없는 카드. `guess` = 카드가 한 장이면 지난 결제일 이후 보고의 `card` 합, 아니면 0
  - `expected()`와 `plannedBalances()`는 카드값만큼 그 통장의 예상 잔액을 낮춘다. 잠긴 통장에서 나간 카드값이 `missing`으로 잡히지 않게 하기 위해서다

- [ ] **Step 1: 테스트를 쓴다**

```ts
test('카드값은 빠져나간 통장의 쓴 돈에서 뺀다', () => {
  const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'l', dom: 27 }] }
  const one = addReport(c, { id: 'a', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000 }, card: { food: 30_000, play: 12_000 } })
  expect(cardBillsDue(one, '2027-01-28')).toEqual([{ card: c.cards[0], guess: 42_000 }])
  const two = addReport(one, { id: 'b', at: at('2027-01-28'), day: '2027-01-28', typed: { l: 358_000, d: 200_000, p: 300_000 }, cardBills: [{ card: 'k', amount: 42_000 }] }).reports.at(-1)!
  expect(two.spent!.food).toBe(0)
})
test('잠긴 통장에서 나간 카드값은 인출로 묻지 않는다', () => {
  const c = { ...q, cards: [{ id: 'k', name: '신용카드', account: 'f', dom: 27 }] }
  const r = addReport(c, { id: 'b', at: at('2026-12-28'), day: '2026-12-28', typed: { l: 400_000, d: 200_000, p: 300_000, f: 458_000, s: 1_270_000 }, cardBills: [{ card: 'k', amount: 42_000 }] }).reports.at(-1)!
  expect(r.missing).toEqual([])
})
test('카드가 없으면 카드값을 묻지 않는다', () => { expect(cardBillsDue(q, '2027-01-28')).toEqual([]) })
```

- [ ] **Step 2: 실패 확인** — `-g "카드값"` / FAIL
- [ ] **Step 3: `cardBillsDue`를 구현하고, `expected`/`plannedBalances`에 카드값 차감, `addReport`의 `spent`에 카드값 차감을 넣는다**
- [ ] **Step 4: 통과 확인** — `-g "카드값"` 그리고 전체 규칙 테스트 / PASS
- [ ] **Step 5: Commit** — `git commit -am "Take the card bill off the account it left, so card money is counted once"`

---

### Task 4: 배분, 놀 돈 식, 월 결산, CRT 줄

**Files:**
- Modify: `money.ts` (`guideOf` 362행, `allot` 386행, `monthSummary` 571행, `crtLines` 602행, `moneyNotice` 634행)
- Test: `tests/meta-wallet.spec.ts` (`describe('첫날의 배분')`, `describe('월급날의 이체')`, `describe('월 결산')`, 새 `describe('봉투 결산')`)

**Interfaces:**
- Consumes: Task 2의 `Report.spent`, `moves`, Task 3의 `cardBills`
- Produces:
  - `guideOf(p: Pick<Program,'accounts'|'bills'|'debts'|'income'|'budgets'>): Guide`, `Guide`에 `food`, `date`, `sink`, `left`(남는 돈) 추가. `play` = `min(income × PLAY_SHARE, left / 2)`의 주 금액(1000원 내림)
  - `playFormula(p, o?: Order): { income: number; fixed: number; debt: number; food: number; date: number; sink: number; left: number; play: number; save: number }`(월 기준. `o`가 있으면 그 이체 지시의 금액)
  - `allot`: `food`·`date`·`sink` 통장에 `round(budget × days / MONTH, unit)`, `play` 통장에 `round(play × days / 7, unit)`. 놀 돈 통장이 없으면 놀 돈 몫은 식비 통장에 더한다(R6). 회비는 월급 통장에 남긴다
  - `envelopeMonth(p, m: Month): { envelope: Envelope; budget: number; spent: number; average: number | null; diff: number }[]`: `budget` = 그 달을 연 이체의 봉투 통장 금액, `spent` = 달 안 보고의 `spent` 합, `average` = 그 달까지 닫힌 v3 달 가운데 마지막 3개의 `spent` 평균(3개 미만이면 null), `diff = spent − budget`. `sink`는 `diff` 0
  - `budgetOffers(p, today): { envelope: 'food' | 'date'; budget: number; average: number }[]`: `average`가 있고 `|average − budget| ≥ budget × 0.1`인 봉투
  - `Summary`에 `envelopes`, `moves: Move[]`, `cardBills` 추가
  - `crtLines`: 봉투 줄 `${name} 예산 ${won} · 씀 ${won} · 평균 ${won|없음} · ${±won}`, 옮긴 돈 줄 `${from} → ${to} ${won}`, 카드값 줄 `카드값 ${won} (${account} 통장에서)`. 기존 `놀 돈 지킨 주/넘긴 주` 줄과 "카드로 쓴 생활비" 줄은 봉투 줄로 대신한다
  - `weekLines(p, r: Report, today): string[]`: 주간 CRT 결과. 첫 줄 `${M}월 ${D}일 주간 보고`, 구분선, `envelopePace` 줄(`식비 남음 120,000 · 14일 · 하루 8,500`, 놀 돈은 `놀 돈 이번 주 남음 23,000`), 카드 줄, 이동 줄, 넘긴 경우 `놀 돈 ${won} 넘김. 다음 주 놀 돈 ${won}`
  - `Review`에 `reasons?: Partial<Record<Envelope, string>>`(넘은 봉투의 이유)

- [ ] **Step 1: 테스트를 쓴다**

```ts
test('놀 돈은 남는 돈의 절반, 월급의 10%까지이고 식을 보인다', () => {
  const p = opened({ income: 3_000_000, budgets: { food: 600_000, date: 300_000, sink: 150_000 } })
  // 3,000,000 − 500,000(월세) − 600,000 − 300,000 − 150,000 = 1,450,000. 10% 300,000 < 725,000
  expect(playFormula(p)).toMatchObject({ left: 1_450_000, play: 300_000, save: 1_150_000 })
  expect(guideOf(p).play).toBe(69_000) // 300,000 × 7 / 30.4, 1000원 내림
})
test('월급날 봉투 통장마다 예산을 넣는다', () => {
  const p = envelopesProgram({ budgets: { food: 608_000, date: 304_000, sink: 152_000 } })
  // 12/25 → 1/25는 31일: 608,000 × 31/30.4 = 620,000
  expect(transferOrder(p, '2026-12-25').amounts).toMatchObject({ l: 620_000, d: 310_000, k: 155_000 })
})
test('결산은 봉투마다 예산·쓴 돈·차이를 찍고, 평균은 세 달부터 낸다', () => {
  const rows = envelopeMonth(p1, months(p1)[1])
  expect(rows.find(r => r.envelope === 'food')).toMatchObject({ budget: 600_000, spent: 680_000, average: null, diff: 80_000 })
  expect(budgetOffers(p1, today)).toEqual([])
  expect(budgetOffers(p3, today)).toEqual([{ envelope: 'food', budget: 600_000, average: 670_000 }])
})
test('CRT 결산에 옮긴 돈과 카드값이 찍힌다', () => {
  expect(crtLines(p1, months(p1)[1], today)).toEqual(expect.arrayContaining(['데이트비 → 식비 50,000원', '카드값 42,000원 (식비 통장에서)']))
})
test('주간 CRT 결과는 봉투의 속도만 찍는다', () => {
  expect(weekLines(q2, q2.reports.at(-1)!, '2026-12-28').slice(2, 5)).toEqual(['식비 남음 350,000원 · 28일 · 하루 12,500원', '데이트비 남음 180,000원 · 28일 · 하루 6,400원', '놀 돈 이번 주 남음 0원'])
})
```

(`p1`/`p3`: 결산 한 달/세 달이 닫힌 픽스처. 테스트 파일에 `monthsOf(n, spentFood: number[])` 도우미로 만든다. 숫자는 픽스처를 만들면서 손으로 계산해 맞춘다.)

- [ ] **Step 2: 실패 확인** — `-g "봉투 결산|첫날|월급날"` / FAIL
- [ ] **Step 3: 구현한다.** `moneyNotice` 본문의 "생활비 카드부터 긁으면 됩니다", "생활비 잔액을 찍고 긁으세요"를 "식비 카드부터 긁으면 됩니다", "봉투 잔액을 찍고 긁으세요"로 바꾼다
- [ ] **Step 4: 통과 확인** — 전체 규칙 테스트 / PASS
- [ ] **Step 5: Commit** — `git commit -am "Split the payday by envelope, show the play money formula, and close each month by envelope"`

---

### Task 5: 개통과 설정

**Files:**
- Modify: `src/modules/meta-wallet/Opening.tsx`, `accounts.ts`, `AccountForm.tsx`, `ItemForm.tsx`, `Setup.tsx`, `Papers.tsx`(`GuidePaper`, `OrderPaper`, `DonePaper`), `today.ts`, `samples.ts`
- Test: `tests/meta-wallet.spec.ts` (`describe('단말기 · 로컬 체험')`의 개통 테스트)

**Interfaces:**
- Consumes: Task 1의 v3 타입, `roleNames`, Task 4의 `guideOf`, `playFormula`
- Produces: 화면만. `firstSetup()`은 `fixed`, `food`, `save` 통장으로 시작한다. `defaultNames`는 `roleNames`와 같다

- [ ] **Step 1: UI 테스트를 고쳐 쓴다**

개통 테스트의 질문 순서: 월급날 → 월급 → 고정비 → 모임 회비(청구서, "모임 통장" 없음) → 빚 → **식비 한 달** → **데이트비 한 달** → **모아쓰기 한 달**(0 허용) → 배분표 → 통장 맞추기 → … 기대: 배분표 종이에 `놀 돈 = 남는 돈`의 식이 보이고, 통장 맞추기에서 `데이트비`, `놀 돈`, `모아쓰기`를 하나씩 더할 수 있으며, 둘째 데이트비 버튼은 없다. 설정 화면에서 카드를 이름·통장·결제일로 더하고 뺄 수 있다.

- [ ] **Step 2: 실패 확인** — `npx playwright test tests/meta-wallet.spec.ts -g "개통"` / FAIL
- [ ] **Step 3: 구현한다.** `Opening`의 `essential` 단계는 `food`·`date`·`sink` 세 단계(`pad`, 범위 food 1,000~, date·sink 0~)로 바꾼다. `ItemForm`의 `club` 종류는 회비로 남기되 `addItem`이 `account: salaryAccount, dues: true`로 넣는다. `AccountForm`의 `roleChoices`는 `['date','play','sink','save','fixed','debt']`이고, `date`·`play`·`sink`는 하나까지만 더한다. `canDrop`은 `food`와 월급 통장을 지키지 못하게 한다. 놀 돈 안내 문구는 "놀 돈 통장을 두면 놀 돈만 그 통장으로 판정합니다"로 바꾼다. `Setup`에 예산 세 개(월급날에만 바꿀 수 있다는 안내)와 카드 목록을 둔다. `GuidePaper`·`OrderPaper`는 `playFormula` 줄을 찍는다:
  ```
  월급                 3,000,000
  정해진 돈(고정비·회비·상환)  −500,000
  식비 · 데이트비 · 모아쓰기   −1,050,000
  남는 돈              1,450,000
  놀 돈 (절반, 월급 10%까지)  300,000 → 한 주 69,000
  저축                 1,150,000
  ```
  `today.ts`의 `detail`은 `envelopePace`의 식비 하루 금액을 쓴다. `samples.ts`는 v3(`식비`, `데이트`, `놀 돈`, `나눠모으기`, 회비 청구서)로 바꾸고, 'play' 예시는 이동 한 번과 카드값 한 번을 넣는다.
- [ ] **Step 4: 통과 확인** — `-g "개통|체험 예시|단말기"` / PASS, 이어서 `npm run check` PASS
- [ ] **Step 5: Commit** — `git commit -am "Open and set up Meta Wallet with envelope accounts, three budgets, dues and cards"`

---

### Task 6: 보고 흐름과 CRT 주간 결과

**Files:**
- Modify: `src/modules/meta-wallet/Desk.tsx`, `Records.tsx`, `crt.module.css`(필요할 때만)
- Test: `tests/meta-wallet.spec.ts` (`describe('단말기 · 로컬 체험')`)

**Interfaces:**
- Consumes: `mustType`, `risenBy`, `cardBillsDue`, `addReport`, `weekLines`, `budgetOffers`, `envelopeMonth`, `playFormula`, `Crt`/`Typed`
- Produces: 화면만

보고 흐름(`mode.kind === 'report'`) 순서:
1. 봉투 통장 카드를 하나씩(`mustType` 순서) 찍고 긁는다. 월급날 뒤 첫 보고면 잠긴 통장도 이어서 찍는다.
2. `risenBy`에 걸린 통장마다: "○○ 통장이 50,000 늘었습니다. 어느 통장에서 옮겼습니까?" `AccountList`(봉투·잠긴 통장)와 `옮긴 돈 아님` 버튼. 금액은 미리 채운 값을 숫자판으로 고칠 수 있다.
3. `cardBillsDue`의 카드마다: "○○카드값이 얼마 나갔습니까?" `guess`를 미리 채운 숫자판.
4. 마감 보고면(지금 규칙): "이번 주 카드로 쓴 돈" 봉투별 숫자판(식비 → 데이트비 → 놀 돈), 각 단계에 `없습니다`. 셋 다 0이면 한 번에 넘기는 `카드 안 썼습니다`를 첫 화면에 둔다.
5. 저장.

- "나머지는 계획대로입니까?" 화면(`!id ? { say: '나머지는 계획대로입니까?' … }`)을 지운다.
- 단말기 아래의 `Latest`: 마지막 기록이 보고면 감열지 대신 `<Crt><Typed lines={weekLines(p, r, today)} animate={fresh} onDone={…} /></Crt>`. `fresh`는 지금의 `seen` 비교를 쓴다(새 보고를 처음 볼 때만 타이핑). 이체 확인서는 종이 그대로.
- 평소 화면의 `spare.sub`: `놀 돈 월 ${play.month} = 남는 돈의 절반 · 이번 주 몫 ${play.week}`. 아래 줄에 식비 하루 금액.
- 월급날 화면: `budgetOffers`가 있으면 `say`를 "식비 예산 600,000, 석 달 평균 670,000입니다. 고치세요."로 바꾸고 `식비 예산` 버튼(숫자판)을 더한다. 바뀐 예산은 `confirmTransfer`와 함께 저장한다.
- `Records`: `crtLines`가 봉투 줄을 찍는다. 넘은 봉투(`diff > 0`, `sink` 제외)마다 `Review` 폼 위에 "식비가 80,000 넘었습니다. 이유 >" 입력을 두고 `Review.reasons`에 저장한다. 건너뛸 수 있다.

- [ ] **Step 1: UI 테스트를 쓴다** (로컬 체험 `?sample=` 예시로)
  - `보고일` 예시: `지금 보고` → 식비·데이트비·놀 돈 카드만 차례로 나오고 "나머지는 계획대로" 화면이 없다 → 카드 금액 → 저장 뒤 CRT에 `주간 보고`와 `식비 남음` 줄이 보인다. 다시 열면 타이핑 없이 바로 보인다.
  - 식비를 직전보다 크게 찍으면 이동 질문이 나오고, `데이트` 버튼을 누르면 CRT에 `데이트비 → 식비` 줄이 나온다.
  - 카드가 있는 `놀 돈 통장` 예시에서 결제일 뒤 보고는 카드값 질문을 미리 채운 금액으로 보여 준다.
  - 월급날 예시의 이체 지시서에 `남는 돈`과 `놀 돈 (절반` 줄이 있다.
- [ ] **Step 2: 실패 확인** — `npx playwright test tests/meta-wallet.spec.ts -g "단말기"` / FAIL
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 통과 확인** — `-g "단말기"` PASS. `npm run dev:local`로 열어 1440px·400px에서 보고 → CRT 결과를 Playwright MCP 스크린샷으로 본다(가로 넘침 없음, 400px에서 CRT 몸체 없이 화면만)
- [ ] **Step 5: Commit** — `git commit -am "Ask only envelope balances, a moved amount and the card bill, and type the week's result on the CRT"`

---

### Task 7: 픽셀 카드

**Files:**
- Create: `art/meta-wallet/card.svg`, `public/meta-wallet/card.webp`
- Modify: `src/modules/meta-wallet/terminal.module.css` (7행 변수, 29-40행 `.track`/`.card`, 74-79행 `.list`), `Terminal.tsx`(`Card` 마크업)
- Test: `tests/meta-wallet.spec.ts` (`describe('단말기 · 로컬 체험')`)

**Interfaces:**
- Consumes: `CardView.role: Role`(Task 1의 새 역할)
- Produces: `--food`, `--date`, `--play`, `--sink` 색 변수(청록·아이보리 팔레트 안). `--live`, `--club`은 지운다

- [ ] **Step 1: UI 테스트를 쓴다** — 보고 첫 화면에서 `식비 카드 긁기` 버튼의 계산된 `mask-image`(또는 `background-image`)에 `card.webp`가 있다. 키보드 Enter로 긁기가 지금처럼 된다(기존 테스트 유지). 400px에서 카드가 홈 안에 들어간다(`.track` 너비 안).
- [ ] **Step 2: 실패 확인** — `-g "카드"` / FAIL
- [ ] **Step 3: 카드를 그린다.** 158×76 표시 크기, 도트 하나 = 2px(본체 `shell.webp`와 같은 크기인지 확대해서 맞춘다). 회색 단계 4개로 베벨(위·왼쪽 밝게, 아래·오른쪽 어둡게), 위쪽 1/4에 마그네틱 띠, 왼쪽에 IC칩(금색이 아니라 회색. 색은 봉투색 판이 입힌다), 모서리는 도트 계단 2단. SVG는 `shape-rendering="crispEdges"`로 그리고 `npx sharp-cli`나 브라우저 캡처로 `card.webp`(2배 해상도)로 뽑는다. CSS: `.card { background: var(--role-color); mask: url(/meta-wallet/card.webp) center / 100% 100%; }`에 회색 명암이 남도록 `card.webp`를 그 위에 `mix-blend-mode: multiply`인 `::before`로 한 겹 더 얹는다. `border-radius`는 지운다. `.track`은 본체 위쪽 홈 모양(어두운 띠, 2px 도트 테두리)으로 그리고, 카드는 홈에 반쯤 꽂힌 위치(`top`)에서 시작한다.
- [ ] **Step 4: 통과 확인** — `-g "단말기"` PASS. 1440·400 스크린샷에서 카드 도트가 본체와 같은 크기이고 번지지 않는다(`image-rendering: pixelated`)
- [ ] **Step 5: Commit** — `git add art/meta-wallet/card.svg public/meta-wallet/card.webp && git commit -am "Draw the Meta Wallet card in the terminal's pixel style and seat it in the slot"`

---

### Task 8: 문서와 마무리

**Files:**
- Modify: `docs/development/meta-wallet/service-card.md`(1.4), `docs/development/meta-wallet/design.md`(2항), `docs/documentations/meta-wallet/*`
- Create: `docs/updates/2026-12-31-meta-wallet-envelopes.md`

- [ ] **Step 1: 서비스 카드 1.4** — 1항 불편에 "용도 분류가 없어 통장이 생활비로 몰린다", 3항 1분 바닥을 "봉투 통장 잔액, 늘었으면 어디서 옮겼나, 결제일 뒤 카드값, 마감 보고의 봉투별 카드 금액", 7항 지표에 봉투별 쓴 돈·3개월 평균, 9항 월 결산의 봉투 줄. 위쪽 "1.4에서 바뀐 것"에 이 설계 문서 링크.
- [ ] **Step 2: design.md 2항** — 봉투 표, 쓴 돈 식, 이동, 카드값, 놀 돈 식, 판정(놀 돈 통장 유무), v2 변환.
- [ ] **Step 3: documentations와 updates** — 사용자가 보는 동작 변화를 적는다.
- [ ] **Step 4: 전체 검증** — `npm run check` PASS, `npx playwright test tests/meta-wallet.spec.ts` PASS, `npm run ui:audit -- --only meta-wallet`의 결함 후보를 확인한다.
- [ ] **Step 5: Commit** — `git commit -am "Document Meta Wallet envelopes: service card 1.4, design rules and the update note"`
