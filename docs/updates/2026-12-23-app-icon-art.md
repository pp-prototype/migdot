# 앱 아이콘을 그림으로 바꾸는 흐름

- 변경일 2026-12-23 (Asia/Seoul)
- 대상 `scripts/app-art.mjs`, `scripts/app-icons.mjs`, `src/shared/AppIcon.tsx`, `src/shared/app-art.ts`, 공통 셸(허브 타일·앱 소개·사용 안내·앱 전환기·오늘 카드·탭 파비콘)
- 브랜치 `feature/hangjeok`
- 결정 [허브와 앱 아이콘을 그림으로](../meetings/2026-12-23-app-icon-art.md)

## 변경 사항

- **생성 안내서:** 항적 일러스트를 기준 화풍으로 삼는 공통 프롬프트와 앱 12개·허브의 소재 문장, 원본 그림 규칙을 정리했습니다.
- **변환 스크립트:** `node scripts/app-art.mjs`는 `art/icons/<앱 id>.png`를 읽어 아래 파일을 만듭니다.
  - `public/icons/<앱>-64.png`(탭, 둥근 모서리), `-128.png`(타일), `-192.png`(알림), `-512.png`
  - 허브 원본(`mig-dot.png`)이 있으면 `favicon-64.png`, `apple-touch-icon.png`, `pwa-icon-192/512.png`, `pwa-icon-maskable-512.png`(가운데 80% 안전 영역)
  - 그림이 있는 앱 목록 `src/shared/app-art.ts`
- **화면 연결:** 그림이 있는 앱은 허브 타일, 앱 소개, 사용 안내, 앱 전환기, 오늘 카드, 브라우저 탭에서 글리프 대신 그림을 씁니다. 없는 앱은 지금 아이콘 그대로입니다.
- **앱 12개 모두 그림 아이콘:** 익스큐셔너는 자체 픽셀 얼굴(탭·알림은 원래 파일 유지), exp=essay는 `scripts/exp-essay-icon.mjs`가 그린 32×32 픽셀아트, REC-OBS는 PlayREC 로고의 카메라 로봇입니다. 픽셀 원본(64px 이하)은 정수배로 키워 픽셀이 번지지 않습니다. 나머지 장면 그림은 9개입니다: 항적, 갈피, 골. 키퍼, Habit Ninja, 메타 월렛, 포스트잇 러너, 결심 출격 관제실, 스틸라, 웨어 앤 아웃.
  - 새 원본 8개는 장면 그림이라, 앱마다 32px에서도 읽히는 부분을 잘라 씁니다(`crops`, 자른 부분은 [안내서](../meetings/2026-12-23-app-icon-art.md) 참고).
  - 원본은 배포에서 빼려고 `art/icons/`에 둡니다. 항적 원본은 `public/icons/hangjeok_profile.png`에 그대로 있고, 탭 아이콘은 모서리가 둥글어졌습니다.
- `app-icons.mjs`는 그림이 있는 앱(`src/shared/app-art.ts`)의 타일 아이콘을 덮어쓰지 않고 배지만 만듭니다.
- 탭 파비콘은 선 글리프 SVG를 쓰던 앱만 그림으로 바뀝니다. 익스큐셔너처럼 자체 PNG 파비콘이 있으면 그대로 둡니다.
- 테스트: `tests/hub.spec.ts`에 그림 타일과 탭 파비콘 전환 확인을 더했고, `tests/notifications.spec.ts`·`tests/tracker.spec.ts`의 파비콘 기대값을 그림으로 바꿨습니다.

## 허브와 리버스프레임 다이버

- **허브:** 유리구슬 속 시계탑 마을 그림을 탭(`favicon-64.png`), 홈 화면(PWA 192/512, 마스커블 512), iOS(`apple-touch-icon.png`) 아이콘으로 씁니다. 앱에서 나오면 탭 아이콘이 이 구슬로 돌아옵니다. manifest는 SVG 대신 마스커블 아이콘을 싣습니다.
- **리버스프레임 다이버:** 황동 잠수 헬멧 그림을 씁니다.
- **알림 설정:** 알림마다 붙은 아이콘이 앱 그림입니다(아침 요약은 허브 구슬).
- **스크립트 버그 수정:** 자르기 영역 오른쪽 너머까지 그리던 문제를 고쳤습니다. 꽉 찬 아이콘에서는 캔버스 밖이라 보이지 않았고, 여백이 있는 마스커블 아이콘에서 드러났습니다. 다시 만들면서 일부 아이콘이 미세하게 바뀌었습니다.

## 남은 일

- 없음. 새 앱은 원본을 `art/icons/<앱 id>.png`에 넣고 `crops`에 자를 부분을 적은 뒤 `node scripts/app-art.mjs`를 실행합니다.
