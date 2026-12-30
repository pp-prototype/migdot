# 메타 월렛: 놀 돈 통장, 카드 한 줄, CRT 기록과 월 결산

- 변경일 2026-12-30 (Asia/Seoul)
- 대상 `supabase/functions/_shared/money.ts`, `src/modules/meta-wallet/`, `public/meta-wallet/`, `scripts/meta-wallet-assets.mjs`
- 근거 [QA 대담](../meetings/2026-12-30-meta-wallet-qa.md), [서비스 카드 1.3](../development/meta-wallet/service-card.md), [디자인](../development/meta-wallet/design.md)

## 변경 사항

- **놀 돈 통장:** 역할 `play`. 하나까지 둘 수 있고, 통장 맞추기(개통·설정)에서 더한다. 있으면 월급날 지시가 필수(생활비 통장)와 놀 돈으로 나뉘고, 보고 때 두 통장을 따로 찍는다. 놀 돈 초과는 두 통장의 합으로 판정한다. 놀 돈 통장은 인출 신고 대상이 아니다. 카드 색 `#157a74`.
- **카드 한 줄:** 첫 보고가 아니면 생활비 카드들을 긁은 뒤 "이번 주 카드로 쓴 생활비"를 찍는다. 없으면 **없습니다**. `Report.card`로 남고 명세서와 결산에 찍힌다. 판정에는 쓰지 않는다.
- **월 결산:** 월급날 이체부터 다음 이체까지의 보고, 놓친 주, 놀 돈을 지킨 주와 넘긴 주, 카드, 잠긴 통장에서 뺀 돈, 이유, 모은 돈, 단계. 문장은 `crtLines`가 만든다.
- **CRT 기록:** 기록 화면을 컴퓨터 몸체(`computer.webp`) 안 화면으로 옮겼다. 640px 미만은 화면만 보인다. 한 줄을 남기지 않은 지난달 결산은 처음 볼 때 부팅(`crt_boot`)과 함께 한 자씩 찍힌다. 끝에 "이번 달 알게 된 것" 한 줄(`Program.reviews`, 월급날마다 하나)을 받는다.
- **월급날:** 이체 지시서에 **결산 보기**. 결산에서 **월급날로** 돌아온다.
- **체험:** 시점 "놀 돈 통장"(식비·데이트 통장, 카드 한 줄, 넘긴 주, 지난 결산).
- 에셋 스크립트가 `computer.webp`(약 85KB)와 `sfx/crt_boot.wav`도 만든다.
- DB 마이그레이션 없음. 새 필드는 선택 필드이고 `version`은 2 그대로다.

## 확인

- `npm run check` 통과
- `tests/meta-wallet.spec.ts`, `tests/auth.spec.ts`, `tests/today-push.spec.ts` 통과. 기존 규칙 테스트는 고치지 않았다. 기존 화면 흐름 테스트에는 카드 한 줄의 **없습니다**를 더했다.
- 1440·400 스크린샷으로 단말기와 CRT 확인
- 확인하지 못함: 실제 휴대폰에서 CRT 스크롤과 부팅음
