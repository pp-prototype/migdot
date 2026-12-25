# 스틸라 펜팔: 구조와 운영

사용 방법은 [스틸라 펜팔 사용 안내](../../documentations/stilla/overview.md), 화면의 근거는 [디자인](design.md)에 있다.

## 코드 위치

| 파일 | 하는 일 |
|---|---|
| `supabase/functions/_shared/penpal.ts` | 저장 모양과 AI가 필요 없는 규칙: 단어 고르기, 난이도, 한 달 범위. 앱과 함수가 함께 쓴다 |
| `supabase/functions/_shared/ai/stilla.ts` | AI의 일 다섯: `stilla-friends`, `stilla-postcard`, `stilla-letter`, `stilla-help`, `stilla-correct` |
| `supabase/functions/ai-gateway/index.ts` | `prepare`: 새벽에 오늘 엽서를 예약한다 |
| `src/shared/ai.ts` | 화면에서 `ai-gateway`를 부르는 함수. 다른 앱도 쓴다 |
| `src/modules/stilla/` | `StillaPage`(저장과 메뉴), `Friends`, `Post`, `Album`, `Words`, `Flashcards`, `Picture`(엽서 그림), `samples`(체험) |

## 저장

- `stilla_workspaces.workspace`의 `penpal`에 친구, 엽서, 답장, 편지, 시험 계획이 모두 들어간다. 표를 새로 만들지 않았고 예전 기록은 그대로 읽힌다.
- 예전 `session`(입력형 복습)은 표의 검사 조건 때문에 자리만 남긴다.
- AI의 답은 저장할 때 그 시점의 기록에 더한다. 쓰는 동안 다른 기기에서 바뀌어도 덮지 않는다(`Commit`에 함수를 넘기는 방식).

## 미리 쓰기

1. 스케줄러가 10분마다 `ai-gateway`를 부른다. 서울 3시(`STILLA_PREPARE_HOUR`로 바꿀 수 있다)부터 `stilla_due`가 대상을 고른다. 마지막 엽서를 다 읽었고, 그 엽서가 7일 안에 온 사람이다.
2. `ai_queue`에 넣고 Batch로 보낸다. 값은 절반이다.
3. 앱이 `take_stilla_postcard`로 한 번 꺼내면 대기열의 입력과 답을 지운다. 꺼내지 않은 것은 다음 날 지운다.
4. 준비된 엽서가 없으면 앱이 그 자리에서 쓴다. 스케줄러가 없어도 앱은 동작한다.

알려진 틈: Batch가 끝나기 전에 앱을 열면 그날은 두 장 값이 든다.

## 적용 순서

`202612260001_ai_gateway.sql`과 AI 키 설정이 끝나 있어야 한다([처음 켜기](../mig-dot/ai-gateway.md)).

1. SQL Editor에서 `202612260002_stilla_penpal.sql`을 실행한다. 다시 실행해도 된다.
2. `npx supabase functions deploy ai-gateway`. 순서를 바꾸면 스케줄러 호출이 500으로 끝난다.
3. 웹을 배포한다.
4. 미리 쓰기를 켜려면 Vault에 `ai_cron_secret`을 함수의 `AI_CRON_SECRET`과 같은 값으로 넣고 `supabase/operations/schedule-ai-gateway.sql`을 실행한다.

## 비용 (어림)

실제로 불러 재지 않은 값이다. Opus 5.6 기준 미리 쓴 엽서 약 1센트, 그 자리에서 쓴 엽서 약 2센트, 답장 한 번(편지와 첨삭) 약 5센트. 날마다 엽서를 읽고 한 주에 두 번 답장하면 한 달에 1달러 안팎이다. 실제 값은 `ai_calls`에서 확인한다.

## 시험

- `npx playwright test tests/stilla.spec.ts`: 규칙, 체험 흐름(400·1440), 로그인 상태의 저장 실패·충돌·한도
- `npm run test:access`: 대상 고르기, 한 번만 꺼내기, 남의 엽서 막기
- `npm run test:ai`: 예약부터 전달까지 실제 함수로(가짜 Anthropic 서버)
