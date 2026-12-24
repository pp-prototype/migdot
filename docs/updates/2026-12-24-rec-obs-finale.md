# REC-OBS: 목표 달성 피날레, 모음판, OBS 방송 시계, 유튜브 챕터

- 변경일 2026-12-24 (Asia/Seoul)
- 대상 REC-OBS(`src/modules/rec-obs/`), 오버레이(`public/_rec-obs/runtime.js`, `base.css`, `styles/journal/`), 로컬 서버(`local/rec-obs/obs-watch.mjs`, `server.mjs`, `setup.mjs`, `core.mjs`), DB 마이그레이션 1개
- 근거 [서비스 카드](../development/rec-obs/service-card.md) 7·9항, [회의록](../meetings/2026-12-24-rec-obs-r3.md) 추가 대담, 로드맵 R3

## 변경 사항

- **방송 시계가 OBS를 따른다:** 지금까지 타임코드는 CMD(로컬 서버)를 켠 시각부터 셌다. CMD를 켜 둔 채 송출을 다시 시작해도 0으로 돌아가지 않았다. 이제 로컬 서버가 OBS WebSocket에 붙어, 송출이나 녹화 중 먼저 시작한 쪽부터 센다. 둘 다 멈췄다가 다시 시작하면 새 방송이다. 이미 송출 중이면 OBS가 알려 주는 송출 시간으로 시작 시각을 맞춘다. 연결하지 못하면 예전처럼 CMD 시작 기준이고, 상태 페이지에 기준이 보인다. 비밀번호 저장은 `npm run rec-obs:setup -- --obs-password <비밀번호>`, 끄기는 `--no-obs`.
- 새 방송이 시작돼도 오버레이는 새로 고쳐지지 않는다(서버 재시작 표시 `serverSince`를 따로 둠).
- **방송 끝 보고(고침):** 방송 중에 CMD 창을 먼저 닫으면 MIG DOT에 계속 "방송 중"으로 남았다. 이제 로컬 서버는 켜진 뒤 OBS의 첫 상태를 "송출 안 함"이나 "OBS 꺼짐"이어도 한 번 보고해, 다음 Launch 때 지난 방송이 끝난 것으로 바뀐다.
- **목표 달성 찍기:** 진행이 최종 목표에 닿으면 버튼이 앞으로 나온다. 찍으면 "목표 달성 · 목표" 마일스톤이 붙고 게임이 "★ 클리어"가 된다. 다시 열 수 있다.
- **QUEST CLEAR 피날레:** 찍는 순간 방송 화면 게임 칸에 24초 뜬다(회차·업적 수·최고 기록, 최근 마일스톤 8개가 하나씩). Journal은 자기 창 문법으로, 팬시·요괴는 공통 기본판으로 그린다. 90초 지난 피날레는 다시 열어도 뜨지 않고, 모음판의 **피날레 다시 띄우기**로 다시 띄운다.
- **모음판:** 달성한 게임을 고르면 MIG DOT에 회차, 마일스톤 수, 걸린 날, 최고 기록과 모은 마일스톤 전체가 나온다.
- **유튜브 챕터:** 접힌 칸에 "00:00 방송 시작"과 이번 방송 중 붙인 마일스톤(모든 게임)을 시각 순으로 적고 복사한다. 10초 안에 붙은 둘은 뒤의 것만 남기고, 3개 미만이면 유튜브가 보여 주지 않는다고 알린다.
- **DB `202612240003_rec_obs_clear_and_live.sql`:** `rec_obs_overlays.finale_at/live_since/live_active`, `rec_obs_games.cleared_at`, 연결 키로 부르는 `rec_obs_report_live`. 두 번 실행해도 된다. 적용 전에는 이 기능만 빼고 저장하고 파일 이름을 안내한다.

## 확인

- `npm run check` 통과
- `npm run test:access` 통과(`202612240003` 두 번 실행, 방송 시작 보고·멈춤·미래 시각과 모르는 키 거절, 익명 직접 쓰기 거절, 달성·다시 열기)
- `npm run test:rec-obs` 19개 통과(가짜 OBS로 인증, 송출 중 연결, CMD를 끄지 않은 새 송출, OBS 종료, 비밀번호 틀림, 서버 시계 이동과 보고)
- Playwright 67개 통과: `rec-obs`(달성 권유·피날레·모음판·다시 띄우기·다시 열기, 챕터, 0003 없을 때, 체험 모음판 포함 14개), `rec-obs-journal`(피날레 16:9·4:3이 게임 칸 안, 오래된 피날레 안 뜸, 팬시·요괴 기본판), `rec-obs-fancy`, `rec-obs-yokai`, `rec-obs-studio`, `hub`
- 1440px·400px 캡처로 S7 재판정, `npm run ui:audit -- --only rec-obs`(20261223-1631) 결함 후보 0
- **배포 전에 할 일:** 원격 DB 마이그레이션은 적용됨(2026-12-24 확인). 방송 컴퓨터 OBS에서 WebSocket 서버 켜기
