# Habit Ninja와 결심 출격 관제실 숨김

- 변경일 2026-12-23 (Asia/Seoul)
- 대상 공통 셸(`src/shell`), 알림 계산(`supabase/functions/_shared/today-push.ts`), 테스트
- 브랜치 `feature/hangjeok`
- 결정 [Habit Ninja와 결심 출격 관제실 내리기](../meetings/2026-12-23-retire-habit-ninja-resolve-launch.md)

## 변경 사항

- `src/shell/modules.ts`의 모듈에 `retired` 표시를 더했습니다. 두 앱에 붙였고, `liveApps`가 숨긴 앱을 뺀 목록입니다.
- 숨긴 앱은 홈의 내 앱, 앱 전환기, 앱 둘러보기, 사용 안내 목록, 오늘 보드, 다른 앱 소개의 "함께 쓰면 좋아요"에 나오지 않습니다.
- `/habit-ninja`, `/resolve-launch` 주소와 데이터는 그대로 열립니다.
- 알림 설정에서 "Habit Ninja 루틴 실천"을 뺐습니다. 루틴 알림은 보내지 않고, 아침 요약에서 "루틴 ○개"를 뺐습니다.

## 배포 전 할 일

**Edge Function `send-execution-reminders`를 다시 배포해야 합니다.** 배포 전에는 루틴 알림을 켜 둔 계정에 21시 알림이 계속 갑니다.
