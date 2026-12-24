# 포스트잇 러너: 주제 상태, 멈춤 알림 한 번, 책거리 보드, 새 예시 보드

- 변경일 2026-12-24 (Asia/Seoul)
- 대상 포스트잇 러너(`src/modules/post-it-learner/`), 알림(`supabase/functions/`, `src/shell/NotificationsPage.tsx`), DB 마이그레이션 2개
- 근거 [서비스 카드](../development/post-it-learner/service-card.md) 6항 지시자, 7항 상태, [회의록](../meetings/2026-12-23-post-it-learner-r2-states.md), 로드맵 R2, 기준서 S7

## 변경 사항

- **주제 상태:** 진행, 멈춤(마지막 활동에서 서울 날짜로 14일), 해냈다, 내려놓음.
  - DB `202612230003_learning_topic_states.sql`: `outcome`, `closed_at`, `reopened_at`, `closing_note`(200자), `stall_reminded_at`. 닫은 때와 다시 연 때는 트리거가 적고, 사용자는 `outcome`과 `closing_note`만 바꿀 수 있습니다.
  - 목록은 **붙이는 중**(멈춘 보드는 맨 뒤, 제목에 "멈춤 N")과 **완성한 보드** 두 선반입니다.
  - 주제 카드는 설명 대신 마지막 장면("마지막 포스트잇 · 2일 전"과 첫 줄)을 보여 줍니다.
- **멈춤 알림:** 보드 위에 조용한 메모 한 줄과 **여기서 닫기**가 있습니다. 알림 일정에 "포스트잇 러너 멈춘 보드"(기본 19:00)를 더했고, 주제마다 한 번만 보냅니다.
  - DB `202612230004_postit_stall_push.sql`: 알림 종류 `postit-stall`.
  - `claim_learning_stalls`(서비스 역할 전용)가 멈춘 주제를 읽으면서 알린 때를 표시합니다. 다시 붙이거나 다시 연 뒤 또 멈춰야 다시 잡힙니다.
  - Edge Function `send-execution-reminders`가 이 알림을 보냅니다. 말은 "『포케로그』 마지막 포스트잇은 14일 전이에요. ‘…’"입니다.
  - 고침: 서비스 워커(`public/execution-reminders-sw.js`)의 앱 허용 목록에 포스트잇 러너가 빠져 알림이 와도 표시되지 않던 것을 더했습니다.
- **닫기와 책거리 보드:** **보드 관리 → 주제 닫기**에서 해냈다 / 여기까지와 한 줄 소감을 고르면, 포스트잇들이 롤링페이퍼 한 장으로 모여 붙습니다.
  - 가운데에는 도장, 기간, 장수, 붙인 날 수, 소감, 처음과 끝, 사진 흐름이 놓입니다.
  - 움직임 줄이기 설정을 존중합니다.
  - 닫은 보드에서는 새 포스트잇과 붙여넣기가 막히고, **다시 열기**로 이어 갈 수 있습니다.
- **예시 보드:** 따로 있던 미리보기 화면(`PreviewLearner`, `board-layout.ts`, `learner.module.css`)을 없앴습니다. 로컬 체험에서 실제 화면에 예시 보드 네 개를 넣습니다: 『월든』 천천히 읽기, 스타듀밸리 1년차(멈춤), 포케로그 클래식런(해냈다), 기타 독학(내려놓음). 표지 그림 4장도 새로 그렸습니다. **빈 보드로 시작하기**로 빈 체험을 엽니다.
- **둥글기:** 앱 안 7단계를 종이 3px · 컨트롤 10px · 판 16px 세 단계로 정리했습니다.

## 확인

- `npm run check` 통과
- `npm run test:access` 통과(`supabase/tests/learning-topic-states.sql`: 닫기·다시 열기 기록, 잘못된 결과 거절, `closed_at` 직접 쓰기 거절, 소감 200자, 회원의 claim 호출 거절, 멈춤 한 번만 잡기)
- Playwright: `learner`(예시 선반, 멈춘 보드 닫기 → 책거리 보드 → 다시 열기, 모바일 넘침, 체험, 붙여넣기), `learner-cloud`, `learner-states`, `today-push`, `notifications`, `hub`, `auth`, `exp-essay` 등 관련 82개 통과
- 1440px·400px 화면으로 S7 재판정(회의록), `npm run ui:audit`(20261223-1515)
- **배포 전에 할 일:** 원격 DB에 `202612230003`, `202612230004` 적용, Edge Function `send-execution-reminders` 재배포. 마이그레이션 전에 앱을 배포하면 주제 목록을 불러오지 못합니다.
