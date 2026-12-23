# 리버스프레임 다이버를 이 브랜치의 셸에 맞추기

- 변경일 2026-12-23 (Asia/Seoul)
- 대상 `src/shell/appIntros.ts`, `docs/documentations/reverse-frame-diver/`, `supabase/migrations/202612230001_reverse_frame_diver_activity.sql`, `scripts/test-access-db.mjs`, `tests/reverse-frame-diver.spec.ts`
- 브랜치 `feature/hangjeok` (main의 PR #50·#51 머지)

## 변경 사항

리버스프레임 다이버는 main에, 앱 둘러보기·오늘의 점·금색 점 런처는 이 브랜치에 따로 생겨서, 합친 뒤 비어 있던 곳을 채웠습니다.

- **앱 소개:** 리버스프레임 다이버가 앱 둘러보기의 '배우고 남기기' 묶음에 보이고, 소개와 사용 안내가 열립니다. 함께 쓰면 좋은 앱은 exp=essay와 포스트잇 러너입니다.
- **처음 5분:** 다른 사용 안내처럼 첫 절에 처음 5분을 두었습니다.
- **오늘의 점:** 리버스프레임 다이버에 저장하면 그날 점이 찍힙니다. 새 마이그레이션이 워크스페이스 테이블에 활동 트리거를 겁니다. 워크스페이스 안의 답에는 믿을 만한 날짜가 없어서 지난 기록은 채우지 않습니다.
- **DB 테스트:** 두 브랜치가 같은 줄에 마이그레이션을 더해 충돌했던 `scripts/test-access-db.mjs`를 날짜순으로 합쳤고, 저장 시 점이 찍히는지 확인하는 `supabase/tests/reverse-frame-diver-activity.sql`을 더했습니다.
- **UI 테스트:** 홈의 '내 앱' 목록이 런처로 옮겨졌으므로 리버스프레임 다이버 테스트도 런처로 앱을 엽니다.
- 앱 아이콘은 아직 그림이 없어 선 글리프입니다.
