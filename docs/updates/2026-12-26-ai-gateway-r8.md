# MIG DOT: AI 연결 기반 (R8)

- 변경일 2026-12-26 (Asia/Seoul)
- 대상 Edge Function `ai-gateway`(새로 만듦), DB 마이그레이션 1개, 점검 도구 2개. 화면은 바뀌지 않았다
- 근거 [개발 문서](../development/mig-dot/ai-gateway.md), [R8 회의록](../meetings/2026-12-26-ai-gateway-r8.md), 로드맵 R8

## 변경 사항

- **`ai-gateway`:** 모든 앱의 AI 호출을 모으는 함수. 화면은 일의 이름과 입력만 보낸다.
- **한도:** 한 달 $5(모두 함께), 계정마다 하루 30번. 부르기 전에 최대 비용을 잡고 끝나면 실제 비용으로 고친다.
- **미리 만들기:** 대기열에 넣은 일을 반값인 Batch로 보내고 거둔다. 쓰는 앱은 아직 없다.
- **캐릭터 시트 초안:** 스틸라 선생님, 스타일리스트, 지도교수.
- **DB `202612260001_ai_gateway.sql`:** `ai_limits`, `ai_calls`, `ai_queue`. 브라우저에서는 읽을 수 없다. 한 번만 실행한다.
- **도구:** `npm run test:ai`(가짜 서버로 함수 전체 시험), `npm run ai:compare`(모델 비교, `--go`를 붙일 때만 유료)
- **의존성:** `@anthropic-ai/sdk`(개발용과 함수용. 웹 번들에는 들어가지 않는다)

## 배포 순서

[처음 켜기](../development/mig-dot/ai-gateway.md)를 따른다. 켜지 않아도 지금 앱들은 그대로 동작한다.

## 확인

- lint, 타입 검사, 빌드 통과. `npm run test:access` 통과
- `npm run test:ai` 통과: 권한, 답, 실제 비용, 거절·잘림·오류·끊김, Batch, 한도
- `tests/ai-gateway.spec.ts` 6개 통과. 화면이 바뀌지 않아 나머지 Playwright 테스트는 돌리지 않았다
- 확인하지 못함: 실제 Anthropic 호출과 청구 금액, Supabase에 배포한 함수, 실제 모델의 말투(키가 필요하다)
