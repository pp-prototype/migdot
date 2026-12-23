# 첫 화면 번들 줄이기와 테스트 실패 두 건 고침

- 변경일 2026-12-22 (Asia/Seoul)
- 대상 공통 셸, 문서 조회(`reports`), 가을 편지(`autumn-letter`), REC-OBS 요괴 스타일, 테스트
- 브랜치 `feature/hangjeok`

## 배경

시스템 점검에서 메인 화면을 열 때 받는 JS가 1,471KB(gzip 476KB)로 나왔다. 원인은 두 가지였다.

- `shared/documents/catalog.ts`가 `docs/`의 Markdown 157개(약 855KB)를 본문째 메인 번들에 넣었다. 메인은 최근 기록 4개의 제목과 날짜만 쓴다.
- `main.tsx`가 가을 편지 화면을 정적으로 가져와 그 코드와 CSS가 모든 방문자에게 실렸다.

## 변경 사항

- `scripts/vite-doc-index.ts`: 문서의 경로·분류·제목·날짜만 담은 `virtual:doc-index`를 만든다. 개발 서버에서는 문서를 더하거나 지우거나 고치면 다시 읽는다.
- `shared/documents/index.ts`(목록, 최신순)와 `catalog.ts`(본문 포함, 기록 화면 전용)로 나눴다. 메인은 목록만 쓰고, 본문 검색은 기록 화면이 열릴 때만 받는다.
- 최상위 경로를 `shell/Root.tsx`로 옮기고 가을 편지를 지연 로딩한다. 주소와 동작은 그대로다.
- REC-OBS 요괴 스타일: retro 모드에서 긴 게임 이름의 마지막 줄 아래가 몇 px 잘렸다. 명조 글꼴의 획이 1.2 줄 높이 밖으로 나오는데 `overflow:hidden`이 이를 잘랐다. wide 모드처럼 제목에 `padding-bottom:3px`를 줬다.
- `tests/tracker.spec.ts`: Habit Ninja의 실천 기록으로 넘어가는 순간 같은 문구가 두 군데 보여 가끔 실패했다. 기록 영역 안에서 찾도록 고쳤다. 앱 동작은 바뀌지 않았다.

## 결과

| 파일 | 전 | 후 |
|---|---|---|
| 메인 JS | 1,471KB (gzip 476KB) | 540KB (gzip 157KB) |
| 메인 CSS | 90KB | 38KB |

기록 화면 번들(`ReportsPage`)은 문서 본문을 담아 1,045KB(gzip 347KB)가 됐다. 회의록·업데이트·문서를 열 때만 받는다.

## 검증 결과

- `npm run check` 통과.
- `npm run test:ui` 364개 통과.
- 로컬 체험 서버에서 `/`, `/meetings`, `/documentations`, `/autumn-letter`가 오류 없이 열리고 메인의 최근 기록 4개가 그대로 나오는 것을 확인했다.
