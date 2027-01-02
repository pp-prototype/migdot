# MIG DOT AI 연결 기반

- 버전 1.0 (2026-12-26, Asia/Seoul)
- 결정 [R8 회의록](../../meetings/2026-12-26-ai-gateway-r8.md)

모든 앱의 AI 호출은 Edge Function `ai-gateway` 하나를 지난다. Anthropic 키는 이 함수의 비밀값에만 있다. 화면은 **일(job)의 이름과 입력만** 보내고, 모델, 지시문, 캐릭터 시트는 서버에 고정되어 있다.

## 흐름

| | 지금 답하기 | 미리 만들기(Batch, 반값) |
|---|---|---|
| 부르는 쪽 | 로그인한 화면: `{ job, input }` | 앱의 서버 쪽: `queue_ai_job(...)`. 하루에 계정·일마다 하나 |
| 보내는 때 | 바로 | 스케줄러가 10분마다 묶어 보낸다 |
| 받는 곳 | 응답 `{ answer }` | `ai_queue.answer` |
| 거절됐을 때 | 다른 모델이 대신 답한다(Haiku 제외) | 거절로 남는다(Batch는 대신 답하기를 받지 않는다) |

1. 앱 권한을 확인하고, 그 호출의 **최대 비용을 먼저 잡아 둔다**(`claim_ai_call`). 한도를 넘으면 Anthropic에 보내지 않는다.
2. 답이 오면 실제 비용으로 고친다(`finish_ai_call`). 끊겨서 청구 여부를 모르면 잡아 둔 금액을 그대로 둔다.
3. 끝까지 쓰인 답만 돌려준다. 잘린 답과 형식이 어긋난 답은 버린다.

## 한도

`ai_limits` 한 줄이 모든 앱에 적용된다. SQL Editor에서 바꾼다.

| 칸 | 처음 값 | 뜻 |
|---|---|---|
| `monthly_micros` | 5000000 | 한 달 $5, 모든 앱과 계정 공동. 1,000,000이 $1이다 |
| `daily_calls` | 30 | 계정마다 하루 호출 수 |
| `enabled` | true | false면 모든 호출을 멈춘다 |

이 표는 1차 방어다. **마지막 방어는 Console의 월 사용 한도다.** 달과 하루는 서울 시각으로 나누므로 Console의 달과 몇 시간 어긋난다. 함수 안의 가격표(`core.ts`의 `PRICES`)는 손으로 적은 값이라 가격이 바뀌면 고쳐야 한다.

이번 달 사용량:

```sql
select job, model, status, count(*), round(sum(cost_micros) / 1e6, 4) as dollars
from public.ai_calls where day >= date_trunc('month', now() at time zone 'Asia/Seoul')
group by 1, 2, 3 order by dollars desc;
```

## 앱에 일을 더하는 법

1. `supabase/functions/_shared/ai/voices.ts`에 캐릭터 시트를 둔다. 서비스 카드 6항(누구, 온도, 말투 예, 하지 않는 말)을 옮긴 것이다. 사람마다 다른 인물(스틸라의 펜팔 친구)은 정해진 삶을 `facts`에 넣는다.
2. `jobs.ts`에 일을 더한다. 필요한 권한(`module`), 모델, 답의 형식(`schema`), 입력 검사(`read`), 답 검사(`check`)를 적는다.
3. `cache`는 같은 사람이 5분 안에 다시 묻는 대화에만 켠다. 한 번뿐인 호출에 켜면 25% 더 낸다.
4. `npm run ai:compare`로 모델을 견주고 고른다.
5. 함수를 다시 배포한다.

모델의 기본은 Opus 5.6이다. 100만 토큰당 입력/출력 가격은 Opus 5.6 $4/$20, Sonnet 5.6 $2/$10, Haiku 5.5 $0.10/$0.50이다(2026-12-26 확인).

## 화면이 받는 오류

| 상태 | `error` | 뜻 |
|---|---|---|
| 400 | `bad-request` | 모르는 일이거나 입력이 맞지 않음 |
| 401, 403 | `auth`, `no-grant` | 로그인 또는 앱 권한 없음 |
| 422 | `refused` | 모델이 답하기를 거절함 |
| 429 | `daily-limit`, `monthly-limit` | 한도에 닿음 |
| 502 | `upstream`, `unusable` | Anthropic 오류, 쓸 수 없는 답. 다시 누르면 된다 |
| 503 | `off`, `not-configured` | 꺼 두었거나 키가 없음 |

함수는 스스로 다시 부르지 않는다. 끊긴 호출은 이미 청구되었을 수 있기 때문이다. 다만 Deno의 `fetch`는 재사용하던 연결이 응답 전에 끊기면 한 번 더 보낸다(2026-12-26 확인). 드문 일이고, 이때 두 번 청구되면 장부에는 한 번만 남는다. Console 한도가 필요한 이유 중 하나다.

## 남기는 것

- `ai_calls`에는 누가, 어떤 일을, 얼마에 불렀는지만 남고 글은 남지 않는다. 로그에도 글과 키를 쓰지 않는다.
- `ai_queue`에는 입력과 답이 남는다. 앱이 답을 자기 표로 옮긴 뒤 지우는 일은 앱의 몫이다(스틸라는 `take_stilla_postcard`가 지운다).
- 보낸 글은 Anthropic에 전달된다. Opus 5.6은 30일 보관이 조건이다. **이 함수를 쓰는 앱은 화면에서 이 점을 알려야 한다**(스틸라는 첫 화면과 바닥글).

## 처음 켜기 (개발자)

1. [Console](https://platform.claude.com)에서 계정을 만들고 크레딧을 넣은 뒤 **월 사용 한도**를 건다(예: $5). Claude Pro 요금제에는 API 크레딧이 없다.
2. API 키를 만든다. 채팅이나 저장소에 붙여 넣지 않는다.
3. SQL Editor에서 `202612260001_ai_gateway.sql`을 한 번 실행한다. 다시 실행하면 이미 있다는 오류로 멈춘다.
4. Supabase 대시보드 → Edge Functions → Secrets에 `ANTHROPIC_API_KEY`와 `AI_CRON_SECRET`(길고 무작위인 글자)을 넣는다.
5. `npx supabase functions deploy ai-gateway`
6. 미리 만들기를 쓰려면([스틸라 엽서](../stilla/penpal.md)) Vault에 `ai_cron_secret`을 같은 값으로 넣고 `supabase/operations/schedule-ai-gateway.sql`을 실행한다.

## 시험

- `npm run test:ai`: 진짜 함수를 Deno로 띄우고 가짜 Anthropic에 붙인다. 돈이 들지 않는다. [Deno](https://deno.com)가 필요하고, PATH에 없으면 `DENO`에 실행 파일 경로를 적는다. CI에서는 돌지 않는다.
- `npm run test:access`: 한도와 대기열의 SQL
- `npx playwright test tests/ai-gateway.spec.ts`: 비용 계산, 답 판정, 입력 검사
- `npm run ai:compare -- lunar-professor "보스전이 재미있었어요."`: 세 모델의 대답과 실제 비용. `--go`를 붙여야 돈이 든다. `.env`의 `ANTHROPIC_API_KEY`를 읽는다. 이름 앞에 `VITE_`를 붙이면 웹 번들에 키가 실리므로 절대 붙이지 않는다.

## 극기 예산과 검토 결과 재사용

배포 순서는 `202701020001_geukgi_ai_budget.sql` 마이그레이션, `ai-gateway` 함수, 웹 앱이다. 기존 공통 한도는 유지한다. 극기 요청은 즉시 호출만 지원하며, 식단 분석과 리포트가 계정별 월 한도를 공유한다.

- `ai_limits.geukgi_micros`는 기본 375939 미국 달러 백만분의 일이다. 1달러당 1,330원 기준 월 500원에서 내림한 값이다. 환율이 자동 반영되지는 않는다.
- `meal_calls` 기본값은 하루 5건이다. 비용이 0으로 확정된 실패와 재사용 응답은 제외한다. 기간 경계는 한국 시간 자정이다.
- 동일 계정·작업·입력 해시로 동시 호출을 막는다. 이미지 원본이나 입력은 캐시에 저장하지 않는다. 검증된 응답은 21일 동안 재사용하며 만료된 행은 다음 극기 요청 시 정리한다. 사진을 지워도 캐시는 만료 시점까지 남을 수 있다.
- 운영자 화면 `/settings/access`에서 서비스별 추정 사용액과 예약·미확정액을 구분한다. 화면이 열려 있는 동안 1분마다 새로고침한다. 전체 예산 또는 극기 개인 예산 80% 이상이면 화면 안에 알림을 표시한다. 사용자 이름과 사진, 응답은 노출하지 않는다.
- 비용은 모델 사용량과 등록 단가로 계산하며 제공사 청구서와 차이가 날 수 있다. 지출 상한은 제공사 콘솔에서도 관리한다.
