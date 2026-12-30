# 메타 월렛 단말기 에셋과 효과음 구현 계획

- 작성일 2026-12-30 (Asia/Seoul)
- 상태 완료(2026-12-30). 사용자가 범위("단말기 + 효과음")와 진행 방식(단계별 서브에이전트)을 정함(2026-12-30)
- 결과: [개발 업데이트](../updates/2026-12-30-meta-wallet-terminal-assets.md) · [디자인](../development/meta-wallet/design.md) · [사용 안내](../documentations/meta-wallet/overview.md)
- 앞선 작업: [R6 재설계](2026-12-24-meta-wallet-r6.md) · [디자인 2.0](../development/meta-wallet/design.md)
- 에셋 원본: `art/meta-wallet/meta_wallet_asset_pack_v1.zip` (git에 올리지 않음)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**목표:** R6 카드 단말기의 CSS로 그린 몸체·액정·숫자판을 에셋팩 이미지로 바꾸고, 숫자판·카드 긁기·명세서 출력·승인에 효과음을 붙인다. 매주 보고하는 순간의 손맛을 살리려는 작업이다.

**구조:** 화면 흐름, 문구, 계산(`supabase/functions/_shared/money.ts`), 저장은 건드리지 않는다. 손대는 것은 `terminal.module.css`의 하드웨어 스타일, `Terminal.tsx`의 소리 호출, 새 `sound.ts`, 헤더의 효과음 토글이다. 액정 내용 높이는 화면마다 달라진다(개통 질문, 통장 목록, 배분 입력). 그래서 고정 비율 배경을 쓰지 않는다. 몸체·액정 홈·숫자판 홈·키캡을 모두 **9-slice `border-image`**로 늘린다.

**기술:** CSS `border-image`, HTMLAudioElement, Playwright(테스트와 에셋 변환, `scripts/executioner-watch-sprites.mjs`와 같은 방식).

## 배경

사용자가 메타 월렛용 에셋팩을 만들었다. 에셋팩의 색(청록 계산대, 아이보리 단말기), 키 배열(취소·정정·확인), 참고 시안의 "개통 신청서"는 R6 단말기를 위한 것이다. 사용자의 요청은 다음과 같다.

- preview를 그대로 옮기지 않는다. 지금 서비스에 이미지 에셋과 애니메이션을 붙인다.
- 기록하는 순간이 재미있고 손맛 있었으면 좋겠다. R6에서 기록은 주간 보고다(생활비 카드를 찍고 긁으면 명세서가 나온다).
- 범위는 **단말기 + 효과음**이다. CRT 컴퓨터, 호출 버튼, 지문 서랍, 결산 프린터는 쓰지 않는다.

## 검토

- **고정 비율 배경을 쓰지 않는 이유:** 에셋팩 안내는 2172×724 이미지 위에 좌표로 액정과 키패드를 얹으라고 한다. 하지만 R6 액정에는 질문 폼, 통장 목록, 배분 입력처럼 높이가 바뀌는 내용이 들어간다. 400px에서는 액정과 숫자판이 위아래로 쌓인다. 그래서 이미지를 부품으로 잘라 9-slice로 늘린다.
- **잘라낼 부품:** 원본 `terminal_body.png`(2172×724) 기준 좌표다. 경계는 변환 스크립트에서 눈으로 맞춘다.
  - 몸체: 이미지 전체. 위 홈(카드가 지나는 자리)과 아래 출력구가 테두리 slice 안에 들어간다. 가운데는 칠하지 않고 몸체 색으로 채운다.
  - 액정 홈: 초록 영역과 그 테두리, 약 x 105–1310, y 125–578
  - 숫자판 홈: 회색 영역과 그 테두리, 약 x 1335–2075, y 125–578
- **키캡 잔여물:** 시트의 반투명 잔여색은 스크립트에서 알파 200 미만을 지워 없앤다.
- **효과음과 디자인 원칙:** 디자인 문서의 "큰 순간은 승인 하나"를 지킨다.
  - 승인만 묵직한 `call_button`(쿵)을 쓴다.
  - 나머지는 작은 소리다. 키는 `key_click`, 긁기 성공은 `scan_confirm`(리더기 확인음), 종이는 `receipt_print`다.
  - `crt_boot`와 `drawer_slide`는 쓰지 않는다.
- **소리와 움직임 줄이기:** 소리는 움직임이 아니므로 `prefers-reduced-motion`에서도 난다. 끄는 수단은 효과음 토글이다.
- **종이 여러 장이 한꺼번에 나올 때:** 명세서 머리와 줄들이 동시에 `Feed`된다. 그래서 `print`는 500ms 안에 한 번만 낸다.
- **기본값:** 효과음은 켜짐이다. 설정은 기기에 저장하고 지갑 데이터에는 넣지 않는다.

## 결정

- 단말기 몸체, 액정 홈, 숫자판 홈, 키캡 8종을 WebP 부품으로 잘라 `public/meta-wallet/`에 둔다. 모두 9-slice로 그린다.
- 카드, 종이, 액정 안 글자·목록·입력은 지금 CSS 그대로다.
- 효과음 넷과 헤더의 아이콘 토글을 둔다(`aria-label="효과음"`, `aria-pressed`).

## Global Constraints

- 화면 흐름, 문구, 접근 이름, 계산, 저장은 바꾸지 않는다. 기존 `tests/meta-wallet.spec.ts`가 모두 그대로 통과해야 한다.
- 디자인 문서 4항: 누르는 것은 높이 44px 이상, 글자 대비 4.5:1 이상. 400px에서 가로로 넘치지 않는다(기존 테스트 `400px에서 모든 시점이 넘치지 않고 누를 곳이 충분히 크다`).
- 디자인 문서 3항: 숫자판 빨강·노랑·초록은 취소·정정·확인이고 좋고 나쁨을 뜻하지 않는다. 초과를 빨갛게 찍지 않는다. 큰 순간은 "승인" 하나다.
- 금액과 글자는 이미지에 굽지 않는다.
- 에셋 경로는 `public/meta-wallet/`, 이미지는 WebP, 전체 600KB 이하다.
- 효과음 볼륨은 0.35, 설정 키는 `localStorage['meta-wallet:sound']`(`'on'`|`'off'`, 기본 on)다.

## Review Focus

1. **키 입력 경로:** 숫자판은 클릭과 키보드(`Keypad`의 `press`) 두 길로 눌린다. 둘 다 `key` 소리를 내야 한다. → Task 3 테스트가 키보드 입력으로 소리를 확인한다.
2. **높이가 큰 액정:** 개통 단계(질문 폼)와 "나머지는 계획대로입니까?"(통장 목록)에서 액정 홈 9-slice가 늘어나며 깨지지 않아야 한다. → Task 2의 Playwright MCP 확인 목록에 넣는다.
3. **비활성 버튼:** `.actions button:disabled`는 키캡 이미지 위에서도 비활성으로 보여야 하고, 대비 4.5:1을 지킨다. → Task 2 화면 확인 목록에 넣는다.
4. **자동재생 거부:** 첫 화면의 `Feed`는 사용자 조작 전에 `print`를 부를 수 있다. `play()`의 거부를 삼켜 콘솔 오류나 `pageerror`가 없어야 한다. → Task 3 테스트가 `pageerror`가 없음을 확인한다.
5. **카드와 위 홈 정렬:** 카드 트랙은 몸체 위 홈에 맞물려 있다(`.track`의 음수 margin). 몸체 테두리 두께가 바뀌면 카드가 홈과 어긋난다. → Task 2 화면 확인 목록(1440, 400)에 넣는다.

---

### Task 1: 에셋 변환

**Files:**
- Create: `scripts/meta-wallet-assets.mjs`
- Create:
  - `public/meta-wallet/shell.webp`, `public/meta-wallet/lcd.webp`, `public/meta-wallet/keybed.webp`
  - `public/meta-wallet/keys/{ivory,red,yellow,green}-{up,down}.webp`
  - `public/meta-wallet/sfx/{key_click,scan_confirm,receipt_print,call_button}.wav`

**Interfaces:**
- Produces: 위 파일들, 그리고 스크립트가 출력하는 값 두 가지.
  - 몸체 가운데 평균색(16진수): Task 2가 `.body` 배경색으로 쓴다.
  - 부품별 slice 값(픽셀): Task 2가 `border-image-slice`로 쓴다.
  - 이 두 값을 스크립트 파일 맨 위 주석에도 적는다.

- [ ] **Step 1:** 스크립트를 쓴다. 방식은 `scripts/executioner-watch-sprites.mjs`와 같다(`chromium.launch({ channel: 'chrome' })`, canvas).
  - 실행: `node scripts/meta-wallet-assets.mjs <압축을 푼 meta_wallet_asset_pack_v1 폴더>`
  - 원본은 인자로 받고 저장소에 넣지 않는다.
  - 몸체는 원본 비율 그대로 가로 1086px로 줄인다.
  - 액정 홈과 숫자판 홈은 검토 절의 좌표로 자르고 절반으로 줄인다.
  - 키캡은 `asset_manifest.json`의 `keycaps_sheet.frames.*.rect_px`로 자른다. 알파 200 미만을 0으로 만들고 가로 160px로 줄인다.
  - 출력은 `toDataURL('image/webp', 0.9)`다.
  - WAV 넷은 그대로 복사한다.
- [ ] **Step 2:** 실행한다. 확인: 파일 15개, `du -sh public/meta-wallet`가 600KB 이하다.
- [ ] **Step 3:** 이미지 11장을 열어 본다.
  - 키캡 테두리 밖에 잔여색이 없어야 한다.
  - 액정 홈과 숫자판 홈은 테두리가 네 변 모두 온전해야 한다.
  - 문제가 있으면 좌표나 임계값을 조정하고 다시 실행한다.
- [ ] **Step 4:** 커밋한다: `Add Meta Wallet terminal parts and sounds from the asset pack`

### Task 2: 하드웨어를 이미지로

**Files:**
- Modify: `src/modules/meta-wallet/terminal.module.css`
  - `.body`, `.groove`, `.mouth`, `.lcd`, `.keys`, `.keys button`, `.actions button`, `@media (min-width: 760px)` 블록
- Modify: `src/modules/meta-wallet/Terminal.tsx`, 몸체가 위 홈과 출력구를 그리게 되면 `groove`·`mouth` div를 지운다.
- Test: `tests/meta-wallet.spec.ts` (`단말기 · 로컬 체험` describe 안에 추가)

**Interfaces:**
- Consumes: Task 1의 파일, 몸체 색, slice 값
- Produces: 없음. 시각만 바뀐다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

```ts
test('단말기 부품 이미지를 모든 시점에서 불러온다', async ({ page }) => {
  const loaded = new Set<string>(), failed: string[] = []
  page.on('response', r => { const u = new URL(r.url()); if (!u.pathname.startsWith('/meta-wallet/')) return; if (r.ok()) loaded.add(u.pathname); else failed.push(u.pathname) })
  for (const { label } of sampleStages) await stage(page, label)
  await button(page, '보고하기').click()
  expect(failed).toEqual([])
  for (const part of ['shell', 'lcd', 'keybed', 'keys/ivory-up', 'keys/red-up', 'keys/yellow-up', 'keys/green-up']) expect([...loaded]).toContain(`/meta-wallet/${part}.webp`)
})
```

(`보고하기`가 마지막 시점에서 보이지 않으면, 숫자판이 나오는 시점을 골라 `보고하기`를 누른다. 숫자판은 금액을 찍을 때만 나온다.)

- [ ] **Step 2:** `npx playwright test tests/meta-wallet.spec.ts -g 부품` → FAIL(이미지 요청 없음)
- [ ] **Step 3:** CSS를 바꾼다.
  - **`.body`:** `border-image: url(/meta-wallet/shell.webp) <slice> / <width>`(fill 없음)에 Task 1의 몸체 색을 배경으로 준다. 위 홈과 출력구가 테두리에 들어가므로 `.groove`·`.mouth`는 지운다. `.track`의 겹침은 위 홈에 카드 아래쪽이 물리도록 다시 맞춘다.
  - **`.lcd`:** `border-image: url(/meta-wallet/lcd.webp) <slice> fill / <width>`. 지금의 `border: 4px solid` 테두리와 배경색은 지운다. 글자색은 그대로 둔다.
  - **`.keys`:** `keybed.webp` 9-slice fill로 홈을 깔고, 안쪽 여백을 둔다.
  - **`.keys button`:**
    - 평소 `ivory-up` 9-slice fill이고, `:active`에서 `ivory-down`과 `translateY(2px)`다. 지금의 `box-shadow`와 테두리는 지운다.
    - `[data-key=취소]`는 red, `[data-key=정정]`은 yellow, `[data-key=enter]`는 green이다. 취소·확인의 흰 글자는 유지한다.
  - **`.actions button`:** 같은 키캡이다. 첫 버튼(조용하지 않은 것)은 green, 나머지는 ivory다. `:disabled`는 ivory에 지금의 비활성 글자색(`#4c4a43`)을 두고 `filter: grayscale(1) opacity(.7)`를 준다.
  - **`border-image-width`:** 데스크톱(760px 이상)은 원본의 약 0.4배, 400px은 약 0.25배를 출발점으로 화면을 보며 정한다. 둥글기는 이미지가 맡는다.
- [ ] **Step 4:** `npx playwright test tests/meta-wallet.spec.ts` → 새 테스트와 기존 테스트 모두 PASS(400px 44px·넘침 테스트 포함)
- [ ] **Step 5:** `npm run dev:local`을 띄우고 Playwright MCP로 1440px과 400px에서 확인한다.
  - 볼 시점: 개통 첫 질문, 보고일 생활비 찍기(숫자판), "나머지는 계획대로입니까?"(목록), 승인 판정서, 비활성 버튼이 있는 화면
  - 볼 것: 9-slice 늘어짐, 카드와 위 홈의 맞물림, 종이와 출력구의 위치, 비활성 버튼의 대비
  - 캡처는 `.playwright-mcp/`에 둔다.
- [ ] **Step 6:** 커밋한다: `Draw the Meta Wallet terminal with the asset pack parts`

### Task 3: 효과음

**Files:**
- Create: `src/modules/meta-wallet/sound.ts`
- Modify: `src/modules/meta-wallet/Terminal.tsx` (`Keypad.press`, `.actions` 버튼 클릭, `Card`의 긁기 성공, `Feed`)
- Modify: `src/modules/meta-wallet/Desk.tsx:92` (승인 판정서의 `Feed`에 `stamp`)
- Modify: `src/modules/meta-wallet/WalletPage.tsx` (`.top` 헤더에 토글)
- Modify: `src/modules/meta-wallet/terminal.module.css` (토글 버튼)
- Test: `tests/meta-wallet.spec.ts`

**Interfaces:**
- Consumes: Task 1의 `public/meta-wallet/sfx/*.wav`
- Produces:
  - `type Sound = 'key' | 'swipe' | 'print' | 'pass'`
    - `key` → `key_click.wav`, `swipe` → `scan_confirm.wav`, `print` → `receipt_print.wav`, `pass` → `call_button.wav`
  - `play(sound: Sound): void`
    - 꺼져 있으면 아무것도 하지 않는다.
    - 소리마다 `Audio`를 처음 쓸 때 만들고, 재생은 `cloneNode()`로 겹치게 한다.
    - `volume = 0.35`이고, `play()`의 거부는 삼킨다.
    - `print`는 직전 재생에서 500ms 안이면 건너뛴다.
  - `useSoundOn(): [on: boolean, toggle: () => void]`
    - 모듈 수준 상태와 `useSyncExternalStore`를 쓴다.
    - 상태는 `localStorage['meta-wallet:sound']`에서 읽고 쓴다.
  - `Feed`의 새 prop은 `stamp?: boolean`이다.
    - 새로 나오는 종이면 시작할 때 `play('print')`를 부른다.
    - `stamp`가 있으면 종이가 멈춘 뒤 350ms에 `play('pass')`를 부른다. `--fed` 값과 같은 시점이고, 움직임 줄이기에서는 바로 부른다.
    - 소리 호출은 움직임 줄이기 검사보다 앞에 둔다.

- [ ] **Step 1: 실패하는 테스트를 쓴다** (같은 describe, `beforeEach` 앞에 `addInitScript`가 필요하므로 별도 `test.describe('단말기 · 효과음')`로 둔다. 시계와 움직임 줄이기 설정은 기존 `beforeEach`와 같다)

```ts
test.describe('단말기 · 효과음', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { played: string[] }
      w.played = []
      HTMLMediaElement.prototype.play = function () { w.played.push(new URL(this.src).pathname.split('/').pop()!); return Promise.resolve() }
    })
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+09:00'))
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/meta-wallet')
  })
  const played = (page: Page) => page.evaluate(() => (window as unknown as { played: string[] }).played)

  test('숫자판, 긁기, 명세서, 승인에 소리가 나고 끄면 나지 않는다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.getByRole('group', { name: '체험할 시점' }).getByRole('button', { name: '보고일, 승인 앞', exact: true }).click()
    await page.getByRole('button', { name: '보고하기', exact: true }).click()
    await page.keyboard.type('452000')
    expect(await played(page)).toContain('key_click.wav')
    await page.getByRole('button', { name: '생활비 카드 긁기', exact: true }).press('Enter')
    await page.getByRole('button', { name: '계획대로입니다', exact: true }).click()
    await expect(page.getByRole('region', { name: '단계 판정서' })).toContainText('승인')
    await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['scan_confirm.wav', 'receipt_print.wav', 'call_button.wav']))
    const toggle = page.getByRole('button', { name: '효과음', exact: true })
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await toggle.click()
    await page.evaluate(() => { (window as unknown as { played: string[] }).played = [] })
    await page.getByRole('button', { name: '확인', exact: true }).click()
    await page.keyboard.type('1')
    expect(await played(page)).toEqual([])
    expect(errors).toEqual([])
  })

  test('효과음을 끈 설정은 새로고침 뒤에도 남는다', async ({ page }) => {
    await page.getByRole('button', { name: '효과음', exact: true }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: '효과음', exact: true })).toHaveAttribute('aria-pressed', 'false')
  })
})
```

- [ ] **Step 2:** `npx playwright test tests/meta-wallet.spec.ts -g 효과음` → FAIL(토글 없음)
- [ ] **Step 3:** 구현한다.
  - `Keypad.press` 맨 앞(`busy` 검사 뒤)에서 `play('key')`를 부른다.
  - `.actions` 버튼 `onClick`에서 `play('key')`를 부른다.
  - `Card.end`의 성공 분기와 `onClick`(키보드 긁기) 성공에서 `play('swipe')`를 부른다.
  - 토글은 헤더 `.top`에서 `nav` 뒤에 둔다. nav가 없는 개통 전에도 보인다.
    - 44×44px 아이콘 버튼이다. `src/shared/Icon.tsx`에 스피커 아이콘이 없으면 버튼 안에 인라인 SVG를 쓴다. 켜짐은 스피커와 파동, 꺼짐은 스피커와 ×다.
    - 색은 헤더 글자와 같은 흰색이다.
- [ ] **Step 4:** `npx playwright test tests/meta-wallet.spec.ts` → 전체 PASS
- [ ] **Step 5:** 커밋한다: `Give the Meta Wallet terminal key, swipe, print and approval sounds`

### Task 4: 문서와 마무리 확인

**Files:**
- Modify: `docs/development/meta-wallet/design.md` (3항 시각 언어에 "에셋과 효과음" 단락, 4항 다듬기에 9-slice와 효과음 토글)
- Modify: `docs/documentations/meta-wallet/overview.md` (효과음과 끄는 법 한 단락)
- Create: `docs/updates/2026-12-30-meta-wallet-terminal-assets.md` (변경 사항, 에셋 출처, 확인 결과, 확인하지 못한 것)
- Modify: 이 문서의 상태와 결과 링크

- [ ] **Step 1:** 문서 세 곳을 갱신하고 업데이트를 쓴다. 한국어 문서이므로 unslop은 쓰지 않는다.
- [ ] **Step 2:** `npm run check` → 통과
- [ ] **Step 3:** 5177/5176/4175 포트를 비운 뒤 `npm run test:ui` → 전체 통과
- [ ] **Step 4:** 커밋한다: `Document the Meta Wallet terminal assets and sounds`

## 후속

- 기록 화면을 CRT 컴퓨터 안에 넣기(`computer_body.png`, `crt_boot.wav`)
- 잠긴 통장 인출 신고에 호출 버튼·지문 서랍 연출 쓰기
- 월말 결산을 별도 프린터(`receipt_printer.png`)로 뽑기
- 실제 아이폰에서 소리 크기와 무음 스위치 동작 확인
- 실제 아이폰에서 저장 뒤나 승인 도장의 소리가 안 나면 Web Audio(`AudioContext` + `GainNode`)로 바꾸기
