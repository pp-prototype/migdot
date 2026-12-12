# 익스큐셔너 방치 타이머 경고와 자동 정지

- 변경일 2026-12-04 (Asia/Seoul)
- 대상 익스큐셔너
- 기록 브랜치 `feature/executioner-overrun`

## 변경 사항

집행 타이머가 기준 시간(목표의 1.5배, 목표가 없으면 90분)을 넘기면 과업 카드·집행 창·푸시로 「아직 집행 중인가?」를 묻는다. 경고 후 30분 동안 반응이 없으면 서버가 경고 시각까지만 기록하고 타이머를 멈춘 뒤 알린다. 앱을 열면 자동 정지 안내를 보여준다.

- DB: `execution_tasks`에 `checked_at`·`overrun_warned_at`·`auto_stopped_at`, 명령 `confirm_running`·`dismiss_auto_stop`, 점검 함수 `claim_execution_overrun_batch`(service_role 전용), 시작 시 경고 상태를 지우는 트리거를 추가했다. 실행 단위 시작은 그 시각의 확인으로 본다.
- 발송: `send-execution-reminders`가 방치 점검도 수행한다. 한쪽 실패가 다른 쪽 발송을 막지 않는다.
- 서비스 워커: 경고와 정지 알림은 과업별로 같은 태그를 써서, 정지 알림이 경고 알림을 대체한다.

## 검증 결과

`tests/execution-overrun.spec.ts` 19개(SQL 11, 클라이언트 4, 서비스 워커 4)와 화면 테스트 3개를 포함해 관련 테스트 48개를 통과했다. 카드 질문과 자동 정지 안내는 1440px·400px, 집행 창 질문은 320×220에서 스크린샷으로 확인했다. Edge Function은 저장소에 Deno가 없어 문법·타입 검사로 대신 확인했다.

남은 작업: 운영 배포(마이그레이션, 함수, Cron 주기)와 실제 기기 알림 확인. 순서는 [푸시 예약 발송 복구 기록](../documentations/execution-tracker/push-cron-recovery.md)의 배포 체크리스트를 따른다.
