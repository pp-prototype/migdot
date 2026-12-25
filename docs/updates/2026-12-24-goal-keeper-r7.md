# 골. 키퍼: 목표 설계실로 재설계

- 변경일 2026-12-24 (Asia/Seoul)
- 대상 목표 설계실(`src/modules/goal-keeper/`), 메인 카드와 알림 설정, 발송 함수(`send-execution-reminders`), DB 마이그레이션 1개
- 근거 [서비스 카드](../development/goal-keeper/service-card.md), [디자인](../development/goal-keeper/design.md), [R7 회의록](../meetings/2026-12-24-goal-keeper-r7.md), 로드맵 R7

## 변경 사항

- **이름:** 골. 키퍼 → 목표 설계실. 주소와 저장 위치는 그대로다.
- **설계:** 코치가 하나씩 묻고, 답이 계단 도면으로 그려진다. 지표, 여유, 기간이 모두 맞으면 청사진으로 확정한다.
- **판정:** 기한이 지나면 첫 화면에서 달성, 일부, 미달과 이유 한 줄을 묻는다.
- **정확도:** 계획보다 몇 배 걸렸는지 쌓고, 다음 설계의 기한 질문에 쓴다.
- **내린 화면:** 점심 점검, 오늘의 일과, 잔디, 주간 기록, 회고. 데이터는 지우지 않는다.
- **옛 Objective:** 진행과 대기는 초안으로 옮긴다. 처음 답을 저장할 때 새 형식으로 기록된다.
- **알림:** 평일 12시 점검을 없애고 기한 다음 날 저녁 7시 판정을 더했다. 아침 요약에서 점검 줄을 뺐다.
- **DB `202612240007_goal_verdict_push.sql`:** 알림 종류를 바꾼다. 두 번 실행해도 된다.
- **아이콘:** `scripts/goal-keeper-icon.mjs`로 그린 청사진 계단(임시).
- **의존성:** `@fontsource/ibm-plex-sans-kr`(OFL).

## 배포 순서

1. 원격 DB에 `202612240007_goal_verdict_push.sql`을 적용한다. `202612240006_meta_wallet_report_push.sql`이 먼저 적용되어 있어야 한다.
2. `npx supabase functions deploy send-execution-reminders`로 발송 함수를 배포한다.
3. 웹을 배포한다.

알림 외의 기능은 마이그레이션 없이도 동작한다.

## 확인

- `npm run check` 통과, `npm run test:access` 통과(새 마이그레이션 두 번 실행)
- Playwright 전체 327개 통과. 그 뒤 저장과 기기 충돌 테스트 1개를 더해 관련 파일만 다시 돌렸다. 옛 화면의 테스트는 화면과 함께 없앴다
- 1440px·400px에서 상태별 캡처 15장씩 확인, `npm run ui:audit`(20261224-0654)에서 이 앱의 결함 후보 0건
- 확인하지 못함: 실제 기기의 푸시 수신, 실제 계정의 옛 기록이 초안으로 옮겨지는 모습(테스트 데이터로만 확인)
