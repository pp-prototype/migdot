# REC-OBS 오버레이 스타일 4종

- **변경일** 2026-12-04 (KST)
- **대상** REC-OBS 모듈, 로컬 서버, 오버레이
- **버전** REC-OBS 0.1.0 · 브랜치 `feature/rec-obs`

방송 오버레이를 스타일 템플릿 구조로 바꾸고 스타일 4종을 만들었다. 결정 배경은 [회의록](../meetings/2026-12-04-rec-obs-overlay-styles.md)에 있다.

## 변경 사항

| 스타일 | 개념 | 진행 | BREAK / AFK |
|---|---|---|---|
| Pixel Journal | 기존 PlayREC 종이·나무 일지 | 픽셀 진행 막대 | 종이 카드 "잠시 쉬는 중" |
| Tape REC | 캠코더 화면 + 카세트 라벨, 깜빡이는 REC, 타임코드, 날짜 도장 | 테이프 카운터 | VCR 파란 화면 `❚❚ PAUSE` / `■ STOP` |
| 고전 MMO | 2000년대 온라인게임 창(청동 테두리, 굴림·돋움, 검은 외곽선) | 하단 EXP 바 | "알림" 대화 상자 |
| 관측 기록지 | 모눈종이 연구 노트, 눈금자·재단선, 형광펜 최고 기록 | 눈금 막대와 퍼센트 | 빨간 도장 INTERMISSION / AWAY |

- **구조**: `public/_rec-obs/runtime.js`(데이터 반영·경과 시간·글자 크기 맞춤·스타일 전환), `base.css`(Studio 좌표와 같은 배치 칸), `styles/<id>/overlay.html·style.css·chat.css`.
- **선택과 전환**: MIG DOT에서 스타일을 고르고 저장하면, OBS는 같은 `/overlay` 주소에서 몇 초 안에 새 스타일로 다시 불러온다. `/chat.css`도 현재 스타일의 채팅 CSS를 준다.
- **경과 시간**: `/data`에 로컬 서버 시작 시각(`liveSince`)을 넣어 Tape·MMO·기록지의 타임코드에 쓴다.
- **값이 바뀔 때만 움직임**: 회차·최고 기록·진행 수치가 바뀌면 짧게 커졌다 돌아온다. 계속 움직이는 것은 Tape의 REC 표시뿐이다.
- **Pixel Journal 수정**: 4:3 상·하단 바 글자가 잘리던 문제를 고쳤다(17px·16px로 축소).
- **Pixel Journal 기록판 구분선**: SESSION과 BEST 사이 세로선이 BEST 글자 위를 지나던 문제를 고쳤다. 선을 BEST 칸 왼쪽 테두리로 옮겼다.
- **Pixel Journal 채팅 위 로고**: 로고 설정과 관계없이 항상 표시한다. 로고 설정은 상단 바와 기록판의 로고만 바꾼다.
- **MIG DOT 화면**: 스타일 선택 카드, 고른 스타일로 바뀌는 미리보기(타임코드는 1시간 42분 경과로 표시).
- **로컬 체험**: `npm run rec-obs -- --demo --style tape` 처럼 스타일을 지정할 수 있다.
- 기존 `public/_rec-obs/overlay.html`, `theme.css`, `fit.js`는 Pixel Journal 폴더와 공통 런타임으로 옮겼다.

## 데이터와 배포 조건

- 마이그레이션 `202612040002_rec_obs_styles.sql`을 적용해야 한다. `rec_obs_overlays.style` 열(기본 `journal`, 4종만 허용)을 추가한다. 적용 전에는 MIG DOT 저장이 실패한다.
- 로컬 서버는 저장소의 새 파일을 읽으므로 방송 컴퓨터에서 저장소를 갱신하고 CMD를 닫았다가 다시 Launch해야 한다.

## 검증 결과

| 항목 | 결과 |
|---|---|
| `npm run build` | 통과 |
| `npm run test:access` | 통과. 스타일 저장, 허용 목록 밖 스타일 거부, 기기 조회에 스타일 포함 |
| `npm run test:rec-obs` | 12건 통과. 스타일 목록과 폴더·DB 제약 일치, 스타일별 `/overlay`·`/chat.css`, `liveSince`, 하위 폴더 경로 이탈 차단 |
| `tests/rec-obs.spec.ts` | 3건 통과. 스타일 선택 시 미리보기 전환과 값 유지, BREAK 화면, 저장 값에 스타일 포함 |
| `tests/rec-obs-studio.spec.ts` | 3건 통과. 데이터의 스타일이 바뀌면 같은 OBS 주소의 오버레이가 스스로 새 스타일로 전환 |
| 화면 확인 | 4종 × 16:9·4:3 × PLAYING·BREAK, MIG DOT 화면 1440px·400px |

## 알려진 제약

- 채팅 글자색은 OBS 채팅 소스의 CSS라서 스타일을 바꿔도 자동으로 바뀌지 않는다. Studio에서 자동 배치를 다시 적용해야 한다.
- 고전 MMO는 Windows 기본 글꼴 굴림·돋움을 쓴다. 다른 OS에서는 맑은 고딕으로 대체된다.
- 실제 유튜브 송출 화질에서의 가독성은 아직 확인하지 않았다.

[사용 안내](../documentations/rec-obs/overview.md)
