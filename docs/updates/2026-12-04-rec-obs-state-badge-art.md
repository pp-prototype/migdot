# REC-OBS 방송 상태 배지와 BREAK/AFK 그림

- **변경일** 2026-12-04 (KST)
- **대상** REC-OBS 오버레이 7종 스타일
- **버전** REC-OBS 0.1.0 · 브랜치 `feature/rec-obs`

방송 상태(PLAYING·BREAK·AFK)가 하단 바의 작은 글자로만 보여서 시청자가 알아채기 어려웠다. 모든 스타일의 상단 바에 큰 상태 배지를 달고, BREAK/AFK 화면에는 게임 화면 대신 상태를 보여 주는 픽셀 그림을 넣었다.

## 상태 배지

- 모든 스타일의 상단 바에 `.state-badge`를 넣었다. 기본 색은 PLAYING 빨강·BREAK 노랑·AFK 회색이고, 스타일마다 팔레트에 맞춰 바꿨다(사이버 RTS는 초록·호박·빨강, 고전 MMO는 초록 그라데이션, 관측 기록지는 남색·형광펜·빨강).
- 모양은 `base.css`의 공통 규칙을 `--badge-*` 변수로 스타일마다 바꾼다(글꼴, 높이, 모서리, 테두리, 잘린 모서리 등).
- PLAYING일 때 점이 천천히 깜빡이고, 상태가 바뀌면 배지가 한 번 크게 튄다(`flash`). 페이지를 처음 열 때는 튀지 않는다.
- Tape REC의 REC 표시와 팬시 유니버스의 LIVE 태그는 배지로 바꿨다. 다른 스타일의 하단·기록판 상태 표시는 그대로 둔다.

| 스타일 | PLAYING / BREAK / AFK 문구 |
|---|---|
| Pixel Journal, 도트 해피니스 | 플레이 중 / 쉬는 중 / 자리 비움 |
| Tape REC | REC / PAUSE / STOP |
| 고전 MMO | 접속 중 / 휴식 중 / 자리 비움 |
| 관측 기록지 | 관측 중 / 휴식 / 부재 |
| 사이버 RTS | ENGAGED / STANDBY / OFFLINE |
| 팬시 유니버스 | LIVE / BREAK / AWAY |

## BREAK/AFK 그림

- BREAK는 김이 나는 머그컵, AFK는 컨트롤러가 놓인 빈 게이밍 의자다. 40×40 픽셀아트를 스타일 팔레트로 칠해 14장(`public/_rec-obs/state/<스타일>-break.png`, `-afk.png`)을 만들었고, 오버레이가 `image-rendering:pixelated`로 키워 보여 준다.
- 그림은 `local/rec-obs/state-art.mjs`가 Node 기본 모듈만으로 그린다. 그림이나 팔레트를 고치면 `npm run rec-obs:art`로 다시 만든다. `npm run test:rec-obs`가 저장된 PNG와 생성 결과가 같은지 확인한다.
- 고전 MMO의 알림 화면 배경이 반투명이라 게임 화면이 비쳐 보였는데, 불투명하게 바꿨다. 이제 모든 스타일에서 BREAK/AFK 화면이 게임 칸을 완전히 덮는다.

## 검토한 대안

- OBS 이미지 소스를 따로 두고 Advanced Scene Switcher 플러그인 매크로로 게임 캡처를 숨기는 방법도 검토했다. OBS 쪽 설정이 필요하고 지금 오버레이 덮기로 충분해서 쓰지 않았다. 게임 소리는 그대로 나가므로, 쉬는 동안 소리를 끄려면 OBS에서 직접 음소거한다.

## 적용

- 방송 컴퓨터는 저장소를 갱신하고 CMD를 다시 실행한다. 오버레이가 스스로 다시 불러온다. DB 변경은 없다.
