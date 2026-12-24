# 익스큐셔너: 근태와 복귀의 앱으로 재설계

- 변경일 2026-12-24 (Asia/Seoul)
- 대상 익스큐셔너(`src/modules/execution-tracker/`), 메인 카드와 알림 설정, 발송 함수(`send-execution-reminders`), DB 마이그레이션 1개
- 근거 [서비스 카드](../development/execution-tracker/service-card.md), [R4 회의록](../meetings/2026-12-24-executioner-r4.md), 로드맵 R4

## 변경 사항

- **하루가 집행장 한 장이다:** 마감 1~3개를 잠그고 출근, 시작 선고, 봉인, 퇴근 판결. 퇴근을 찍지 않은 날은 다음에 열 때 먼저 판결한다.
- **막힘 창구와 집행 유예:** 상태와 방안을 적고 복귀하거나 5·10·15·30분 유예를 받는다. 끝나면 폰으로 부르고 2시간 초과에서 멈춘다.
- **주간 판결:** 출근과 퇴근, 마감 집행, 유예 안 복귀, 돌아오는 데 걸린 시간의 8주 변화.
- **밀랍 봉인:** 마감을 봉인하면 밀랍이 퍼지고 집행관이 두건 문양을 찍는다. 유예 안에 돌아오면 금색 밀랍으로 복귀를 인정하고, 근태 판결도 밀랍으로 찍는다.
- **내린 화면:** 재심·선고 확정, 과업 나누기와 실행 단위, 과업 회고, 하루 마감, 집행 창. 데이터는 지우지 않았다.
- **DB `202612240004_execution_shifts.sql`:** 근무·마감·집행·막힘·아이디어·설정 테이블과 함수. 두 번 실행해도 된다. Habit Ninja 데이터는 바꾸지 않는다.

## 배포 순서

1. 원격 DB에 `202612240004_execution_shifts.sql`을 적용한다. 적용하지 않고 웹을 배포하면 익스큐셔너가 열리지 않고 파일 이름만 안내한다.
2. `npx supabase functions deploy send-execution-reminders`로 발송 함수를 배포한다.
3. `supabase/operations/schedule-execution-reminders.sql`을 다시 실행해 Cron을 1분마다로 바꾼다.
4. 웹을 배포한다.

## 확인

- `npm run check` 통과, `npm run test:access` 통과(새 마이그레이션 두 번 실행)
- Playwright 108개 통과: 익스큐셔너·Habit Ninja·알림·메인 카드 54개, 허브·인증 등 54개. 실제 SQL을 붙인 하루 흐름과 응답 유실 재전송 포함
- 1440px·400px에서 상태별 캡처 확인, `npm run ui:audit`(20261224-0334)
- 확인하지 못함: 실제 기기의 푸시 수신, 아이폰 단축어와 도착 자동화, 무음 모드
