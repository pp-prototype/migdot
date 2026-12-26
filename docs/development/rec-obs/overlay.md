# REC-OBS 스타일 화면 구성과 개발

사용 방법은 [REC-OBS 방송 오버레이 사용 안내](../../documentations/rec-obs/overview.md)에 있습니다. 이 문서는 스타일별 화면 배치, 캐릭터 추가, 오버레이 코드 구조를 다룹니다.

## 처음 적용할 서버 설정

- 캐릭터 애니메이션: Supabase SQL Editor에서 `supabase/migrations/202612120001_rec_obs_sprite.sql`을 실행합니다.
- 게임별 기록판(R3): `supabase/migrations/202612240001_rec_obs_games.sql`. 테이블 `rec_obs_games`(계정 + 게임명이 키, 기록 필드와 `next_note` 200자)를 만들고, 그때 방송 중인 게임을 첫 기록판으로 옮깁니다.
- 마일스톤(R3): `supabase/migrations/202612240002_rec_obs_milestones.sql`(앞 파일 다음에). `rec_obs_overlays`와 `rec_obs_games`에 `milestones`(jsonb 배열 `{ id, text 1~40자, at }`, 최대 300개, `app_private.rec_obs_milestones_valid`로 검사)를 더합니다. 두 번 실행해도 됩니다. `rec_obs_pull`과 로컬 서버는 그대로 `rec_obs_overlays`만 읽습니다. 다음 방송 메모는 오버레이로 나가지 않습니다.

- 목표 달성과 방송 시계(R3): `supabase/migrations/202612240003_rec_obs_clear_and_live.sql`(앞 파일 다음에, 두 번 실행해도 됨). `rec_obs_overlays`에 `finale_at`(피날레를 띄운 시각), `live_since`·`live_active`(OBS 송출·녹화 시작), `rec_obs_games`에 `cleared_at`을 더한다. `rec_obs_report_live(device_key, since, active)`는 연결 키로만 부르는 함수로, 로컬 서버가 OBS 상태가 바뀔 때 부른다(미래 5분 넘거나 7일보다 오래된 시각은 거절).

## 방송 시계 (로컬 서버)

`local/rec-obs/obs-watch.mjs`가 OBS WebSocket v5에 연결해(`Outputs` 이벤트 구독, 처음 연결 때 `GetStreamStatus`·`GetRecordStatus`) `LiveClock`으로 시작 시각을 정한다. 송출이나 녹화 중 먼저 시작한 쪽이 시작, 둘 다 멈춰야 끝, OBS 연결이 끊기면 끝. 실패하면 10초마다 다시 붙고, 비밀번호가 틀리면(4009) 멈춘다. `/data`는 `liveSince`(방송 시계)와 `serverSince`(서버 재시작 표시)를 따로 보낸다. 런타임은 `serverSince`가 바뀔 때만 다시 불러오므로, 새 방송이 시작돼도 오버레이가 새로 고쳐지지 않는다.

## 비율 전환 (로컬 서버)

`local/rec-obs/obs-layout.mjs`. `LayoutSync`는 가져온 `mode`가 마지막으로 OBS에 적용한 값(`%APPDATA%\rec-obs\layout.json`, 없으면 `wide`)과 다를 때만 `applyLayout`을 부른다. OBS 연결은 방송 시계의 `watchObs` 하나를 같이 쓴다(`request`, `onConnected`). 서버를 다시 켠 뒤 첫 연결에서는 기록만 믿지 않고 `layoutDiffers`로 송출 장면을 한 번 읽어, 오버레이 비율이 다르거나 게임 칸에 검은 띠가 남아 있으면 다시 옮긴다. 비밀번호는 `readObsPassword`가 OBS 설정 파일에서 읽고, 거절되면 `config.json`에 저장된 값을 쓴다.

- 먼저 모든 장면을 읽어 계획을 세우고, 소스를 알아볼 수 없으면 아무것도 바꾸지 않는다. 중간에 OBS가 거절하면 앞 단계를 되돌린다.
- 게임: 두 프리셋의 게임 칸 안에서 폭이나 높이를 채우는 비브라우저 소스 전부. 없으면 켜진 캡처 소스가 하나일 때만. 채팅: 채팅 칸의 브라우저 소스, 없으면 주소에 `chat`이 든 하나.
- 대상 장면: 송출 중인 장면의 오버레이 소스를 쓰는 장면. 송출 중인 장면에 오버레이가 없으면 오버레이가 있는 장면 전부.
- 크롭: 캡처 소스가 4:3보다 넓으면 `retro`에서 좌우만 잘라 4:3으로 만들고(`sideCrop`), `wide`에서 푼다. 그 밖의 크롭은 보내지 않는다(창 제목을 잘라 둔 값 유지).
- 4:3 배치 규칙을 바꾸면 `LAYOUT_VERSION`을 올린다. 이미 4:3인 컴퓨터도 다음 Launch 때 한 번 다시 적용된다. Studio의 자동 배치는 전처럼 크롭을 지운다.
- `/status`의 `layout`은 `{ status: idle|waiting|applied|failed, message }`. MIG DOT로는 보내지 않는다.

4:3 프리셋(2026-12-26): 기록판 608px, 채팅 패널 400px. 캐릭터는 `#sprite`(하단 바) 대신 오른쪽 칸의 `.sprite-side`에 그린다. 새 스타일에 캐릭터를 넣으면 두 자리를 모두 둔다.

## 피날레 (QUEST CLEAR)

`runtime.js`가 `finale_at`이 바뀔 때마다 `#stage.finale-on`을 24초 붙이고 `#finale`을 채운다(`[data-finale=game|goal|run|count|best]`, `.finale-list`에 최근 8개). `count`는 로컬 서버가 붙이는 `milestoneCount`(방송으로 나가는 20개가 아닌 전체 수). 처음 불러올 때는 90초 안에 찍힌 피날레만 튼다. 스타일이 `#finale`을 직접 그리지 않으면 런타임이 기본판(`.finale-plain`, `base.css`의 `--finale-*` 변수)을 붙인다. Journal은 상태창과 같은 창 문법(SYSTEM 창, 금색 QUEST CLEAR 배너, 칸 세 개, ACHIEVEMENTS 목록)으로 그리고, 피날레 동안 QUEST LOG와 LEVEL UP 띠를 숨긴다. 게임 칸 안에 들어간다(16:9·4:3 테스트).

## 캐릭터 추가

- 캐릭터 추가: 투명 배경 GIF를 `art/`에 넣고 `node local/rec-obs/sprite-strip.mjs <파일.gif> --id <영문-소문자-id> --name "<보일 이름>"`을 실행합니다. `public/_rec-obs/sprites/`에 `<id>.png`가 생기고 `catalog.json`에 등록되어, 배포하면 편집 화면 목록에 나타납니다. 같은 id로 다시 실행하면 교체됩니다. 시험만 하려면 `--id` 대신 `--out <파일.png>`를 씁니다.
- 스프라이트 시트(투명 PNG, 격자 배치)도 넣을 수 있습니다: `node local/rec-obs/sprite-strip.mjs <시트.png> --grid <열>x<행> --frame-ms <ms> --id <id> --name "<이름>"`. 칸은 왼쪽에서 오른쪽, 위에서 아래 순서로 읽고, 끝의 빈 칸은 `--frames <개수>`로 뺍니다. 생성기로 만든 시트는 칸마다 캐릭터 위치가 조금씩 달라서, 각 프레임을 첫 프레임과 실루엣이 가장 많이 겹치도록 가로로 맞춥니다. 칸 배치를 그대로 쓰려면 `--no-align`을 붙입니다.

## 스타일별 화면 구성

- **Pixel Journal 화면 구성** (2026-12 리마스터, 결정 배경은 [REC-OBS Remastered 방향](../../meetings/2026-12-11-rec-obs-remastered.md))
  - 상단 바: 게임명, EXP 막대(진행 `7 / 10`), 회차, 방송 상태 배지, 장식 버튼.
  - 상태창: 제목 줄의 `Lv`가 회차입니다. 게임명, 목표, EXP 막대와 퍼센트, 아이템 칸 4개(첫 칸이 최고 기록), 최고 기록 설명, 장식 버튼이 이어집니다.
  - 마을 장면: 상태창 아래 남는 칸을 채웁니다. 메모는 장면 위 말풍선으로 두 줄까지 보이고, 메모가 비면 말풍선을 숨깁니다. 글이 길면 상태창이 늘어나고 장면이 줄어듭니다.
  - 진행 개수가 올라가면 4초 동안 게임 칸 위쪽 72px에 `LEVEL UP!` 띠가 뜨고, 장면과 하단 바 스티커가 레벨업 그림으로 바뀝니다. 처음 불러온 값과 진행이 줄어든 경우에는 뜨지 않습니다.
  - 같은 게임에서 최고 기록 글이 바뀌면 같은 자리에 `NEW RECORD!` 띠가 4초 뜹니다(진행이 오른 때는 LEVEL UP이 우선). 다른 게임으로 바꿔 기록판을 복원한 경우에는 뜨지 않습니다.
  - 마일스톤(R3): `#questLog`는 게임 칸 오른쪽 위(14px 안쪽, 16:9 460px · 4:3 420px)에 최근 3개를 보여 준다. 개발자가 게임 칸 구석을 골랐으므로 "게임 칸을 가리지 않는다" 규칙의 유일한 예외다. 새 id가 들어오면(같은 게임일 때만) `#questPop`이 게임 칸 위쪽에 3.6초 뜨고(쾅 → 머묾 → 로그 쪽으로 줄어듦), 진행·최고 기록 연출보다 우선한다. 로컬 서버는 최근 20개만 넘긴다(`MILESTONES_ON_AIR`). 쉬는 화면에서는 숨긴다.
  - 창 문법(R3, 레퍼런스 `temp/journal_ref_1~3`): 1px 선과 부드러운 그림자, 둥글기 6(작은 칸 4), 제목 줄은 영문 제목 + 한글 부제 + 작은 창 버튼(그림일 뿐 누를 수 없음), 상태창 칸 사이 1px 구분선, 아이템 칸은 옅은 회색 칸과 숫자 배지, 최고 기록은 말풍선 대신 "최고 기록 · BEST" 라벨 줄.
  - 모든 스타일 공통: `data-bump`가 붙은 값(회차, 최고 기록, 진행)은 바뀔 때 1.8초 동안 커졌다 돌아오며 노랗게 빛납니다(`base.css`).
  - 스티커는 게임 칸과 채팅 소스를 가리지 않습니다. 플레이 중 게임 칸을 가리는 것은 레벨업 띠뿐입니다.
  - 그림은 지금 콘셉트 시안에서 잘라 낸 임시본입니다(`node local/rec-obs/journal-art.mjs`로 자릅니다). 그림이 없거나 깨지면 창·막대·칸은 CSS로 그리고 스티커는 숨깁니다. 휴식 장면이 없으면 예전 픽셀 그림(머그컵·빈 의자)을 대화 상자 위에 보여 줍니다.
  - 채팅 소스는 YouTube 페이지라 갈무리 글꼴을 불러올 수 없어 맑은 고딕으로 표시됩니다.
- **팬시 유니버스 화면 구성** (2026-12 리마스터, 결정 배경은 [팬시 유니버스 리마스터](../../meetings/2026-12-13-rec-obs-fancy-remaster.md))
  - 캐릭터: 가게를 거점으로 일하는 전투 팀. 상단 바 왼쪽에 칼을 휘두르는 검사, 채팅 창 머리 줄에 노트북 든 핑크 머리 여자애, 하단 바 오른쪽에 회전포를 쏘는 중화기 운반책. 디오라마와 휴식 컷인은 VHS 해머를 든 로봇 가게 주인입니다.
  - 상단 바: 가게 간판. `NOW SHOWING` 태그, 게임명, 방송 상태 배지(`ON AIR`·`BREAK`·`AWAY`).
  - 기록판: VHS 케이스의 라벨에 게임명과 목표, 케이스 위쪽에 `EP.`회차 태그. 그 아래 CRT TV 칸(진행), 대여 카드(빨간 `BEST` 도장과 최고 기록).
  - TV 칸: 최종 목표가 20 이하면 한 칸이 한 개입니다. 20을 넘으면 20칸을 퍼센트로 채웁니다. 최종 목표가 없으면 칸과 숫자를 숨깁니다.
  - 가게 디오라마: 기록판 아래 남는 칸. 메모는 위쪽 칠판에 두 줄까지(4:3은 세 줄) 보이고, 메모가 비면 칠판을 숨깁니다.
  - 채팅 창: 휴대폰 화면 틀. 여자애가 머리 줄에 앉아 화면 윗변에 손을 걸치고, `LIVE CHAT` 태그는 패널 윗변에 붙습니다. 디오라마는 여자애와 겹치지 않게 그 위에서 끝납니다. 하단 바: VCR 표시창으로, 상태에 따라 `PLAY`·`PAUSE`·`STANDBY`, 경과 시간 타임코드, 게임명과 회차를 보여 줍니다.
  - 진행 개수가 올라가면 4초 동안 게임 칸 위쪽 72px에 `CLEAR +1` 띠가 뜨고, 새로 켜진 TV 칸이 깜빡입니다. 처음 불러온 값과 진행이 줄어든 경우에는 뜨지 않습니다.
  - 같은 순간 전투 연출이 붙습니다: `CLEAR +1` 띠와 상단 바를 가르는 검격, 하단 바를 따라 날아가는 총알 궤적과 총구 불꽃, 디오라마에 터지는 데미지 수치. 데미지 수치는 새 진행 개수(`7 HIT`)이고, 최종 목표에 닿으면 노란 `★ CRITICAL`이 됩니다. 이펙트는 바 위에만 그려 게임 칸과 채팅 소스를 가리지 않습니다.
  - BREAK/AFK 화면이 열릴 때 게임 칸을 대각선으로 가르는 검격이 한 번 지나갑니다. 기록판 아래 테두리와 채팅 탭 옆에 탄흔 장식이 있습니다.
  - BREAK: TV 벽 아래에서 쉬는 팀, 경고 테이프 `BE RIGHT BACK`, 자막 상자, VHS 해머를 든 가게 주인 컷인. AFK: 같은 장면을 어둡게 하고 `NO SIGNAL`.
  - 글꼴: Paperlogy(한글), Barlow Condensed(영문 라벨·숫자), DSEG7 Classic(타임코드). 모두 SIL OFL 1.1이고 원본 파일과 라이선스를 `public/_rec-obs/fonts/`에 둡니다.
  - 그림은 콘셉트 시안에서 잘라 낸 임시본입니다(`node local/rec-obs/fancy-art.mjs`). 정식본 목록은 [fancy 에셋 생성 요청서](fancy-asset-requests.md)에 있습니다. 그림이 없거나 깨지면 패널은 CSS로 그리고 스티커는 숨기며, 휴식 장면이 없으면 픽셀 그림을 보여 줍니다.

- **월하 요괴담 화면 구성** (2026-12 새 스타일, 결정 배경은 [새 스타일 회의록](../../meetings/2026-12-13-rec-obs-yokai-style.md))
  - 그림체 참고: 손그림 2D 동양풍 액션 게임(오보로 무라마사 등)의 단순한 UI 문법. 원작 캐릭터·로고·이름은 쓰지 않습니다.
  - 패널(16:9): 사용자가 그린 시안(`concepts/play-5.png`)에서 글자와 캐릭터를 뺀 배경판입니다. 금박 구름 액자, 단풍, 상단 바의 달·산·절, 빨간 명판, 메모 두루마리, 달밤 풍경 창, `LIVE CHAT` 리본이 그려져 있고, 글자는 그 위에 HTML로 씁니다. 배경판은 `node local/rec-obs/yokai-art.mjs`가 네 조각으로 잘라 게임 칸을 피해 깝니다.
  - 패널(4:3, 또는 배경판을 못 불러올 때): CSS로 그린 검은 옻칠 바탕, 얇은 금박 테두리, 모서리 금장식.
  - 16:9 기록판은 그려진 칸이 작아서 혼불 한 줄 10개(10걸음을 넘으면 퍼센트), 제목 두 줄, 목표 한 줄, 최고 기록 두 줄까지 보입니다.
  - 상단 바: 로고, 게임명, 붉은 낙관 모양 방송 상태 배지(`ON AIR`·`BREAK`·`AWAY`).
  - 기록판: 게임명(붓 명조), 위 테두리에 걸친 `EP.`회차 태그, 목표, 푸른 혼불(진행), 주홍 `최고` 낙관과 최고 기록.
  - 혼불: 최종 목표가 20 이하면 한 개가 한 걸음, 20을 넘으면 20개를 퍼센트로 채웁니다. 최종 목표가 없으면 숨깁니다.
  - 초상 창: 기록판 아래 남는 칸에 여우 가면 검사의 초상. 그림이 없거나 깨지면 CSS로 그린 달밤(달, 산, 금박 구름, 도리이)을 보여 줍니다. 메모는 아래쪽 화지 두루마리에 두 줄까지(4:3은 왼쪽에 세 줄) 보여 초상의 얼굴을 가리지 않습니다. 목표는 `◇ … ◇`로 감쌉니다.
  - 채팅 창: 거의 검정인 안쪽 화면. 무녀가 화면 윗변에 팔을 걸치고, 화지 리본 `LIVE CHAT`은 패널 윗변에 붙습니다. 초상 창은 무녀와 겹치지 않게 그 위에서 끝납니다. 채팅 CSS는 처음부터 고대비(흰 굵은 글자, 금색 이름, 검은 외곽선)입니다.
  - 하단 바: 혼불 아이콘과 `PLAY`·`BREAK`·`AWAY`, 경과 시간, 게임명과 회차.
  - 진행 개수가 올라가면 4초 동안 게임 칸 위쪽 72px에 붓 검격이 지나는 `CLEAR +1` 띠, 상단 바를 가르는 검격, 새 혼불의 번쩍임, 초상 창의 데미지 수치가 뜹니다. 데미지 수치는 새 진행 개수(`베기 7`)로 초상 창 위쪽(4:3은 오른쪽)에 뜨고, 최종 목표에 닿으면 금색 `필살`이 됩니다.
  - BREAK/AFK: 달밤 찻집에서 쉬는 일행 그림과 대화 상자 「PlayREC」. AFK는 같은 그림을 어둡게 합니다. 그림이 없으면 CSS로 그린 달밤과 픽셀 그림을 보여 줍니다.
  - 글꼴: 제목·라벨·숫자는 나눔명조 ExtraBold(한글)와 시포리 명조 B1 ExtraBold(영문·숫자), 본문은 고운바탕 Bold. 모두 SIL OFL 1.1이고 `public/_rec-obs/fonts/`에 둡니다.
    - 나눔명조는 예약 글꼴 이름이 있어 원본 TTF를 그대로 둡니다(3.1MB). 잘라 내거나 woff2로 바꾸면 수정본이 되어 그 이름을 쓸 수 없습니다.
    - 시포리 명조는 영문·숫자와 「」만, 고운바탕은 한자를 뺀 한글·라틴만 woff2로 잘랐습니다. 한자는 시스템 글꼴로 표시됩니다.
  - 캐릭터: 상단 바 왼쪽에 쇠지팡이를 휘두르는 승병, 하단 바 오른쪽에 삿갓 쓴 마스코트 무사, 채팅 창 위에 등롱 요괴를 데린 무녀. 그림은 `art/rec-obs/yokai/characters/`의 초록 배경 시트를 `node local/rec-obs/yokai-art.mjs`로 지우고 줄인 것이고, `assets/manifest.json`에 등록된 그림만 그립니다. 생성 방법은 [그림 프롬프트](yokai-concept-prompts.md)의 "캐릭터 시트"에 있습니다. 휴식 컷인은 아직 없습니다.

## 코드 구조와 테스트


- 오버레이 원본: `public/_rec-obs/`. 공통 `runtime.js`(데이터 반영·`data-field` 채우기·스타일 전환)와 `base.css`(Studio 좌표와 같은 배치 칸), 스타일별 `styles/<id>/overlay.html·style.css·chat.css`.
- 스타일 추가: 폴더를 만들고 `overlay.html`에 `data-style="<id>"`를 적은 뒤, `local/rec-obs/core.mjs`의 `STYLES`, `src/modules/rec-obs/store.ts`의 `styles`, DB check 제약(새 `*_rec_obs_*styles.sql` 마이그레이션)을 함께 고칩니다. 날짜는 `data-format="vhs"`(DEC. 4 2026)나 `"ko"`(12월 4일 (금))로 표시할 수 있습니다. `npm run test:rec-obs`가 세 곳이 맞는지 확인합니다.
- 상태 배지는 상단 바에 `<div class="state-badge"><i></i><b data-field="broadcast" data-labels='…'></b></div>` 형태로 넣고(`span`도 됨), 모양은 스타일 CSS에서 `--badge-*` 변수로 바꿉니다. BREAK/AFK 그림은 상태 화면 안에 `<img class="state-art" data-art="break|afk" src="/_rec-obs/state/<id>-break|afk.png">`로 넣습니다. 새 스타일은 `local/rec-obs/state-art.mjs`의 `PALETTES`에 팔레트를 추가하고 `npm run rec-obs:art`로 그림을 만듭니다.
- 그림 에셋: `<html data-assets="/_rec-obs/styles/<id>/assets/">`를 적으면 런타임이 그 폴더의 `manifest.json`을 읽고, 불러온 그림마다 `#stage`에 `asset-<id>` 클래스를 붙입니다. 스타일 CSS는 그 클래스가 있을 때만 그림을 쓰고, 없으면 CSS 그림을 그대로 둡니다. 파일이 없거나 깨져도 오버레이는 멈추지 않습니다. 요청서: [journal 에셋 생성 요청서](journal-asset-requests.md), 시안: [journal 콘셉트 시안 프롬프트](journal-concept-prompts.md)
- 글꼴: `public/_rec-obs/fonts/`에 둡니다(갈무리, SIL OFL 1.1, 라이선스 파일 동봉). 도트 글꼴은 `data-fit-sizes="36 24"`처럼 정수배 크기만 시도하게 합니다.
- 로컬 서버: `local/rec-obs/` (Node 22 기본 모듈만 사용, 외부 패키지 없음). Studio와 배치 좌표: `local/rec-obs/studio/` (`layout.mjs`가 좌표의 원본)
- 테스트: `npm run test:rec-obs`(로컬 서버와 가짜 Supabase), `npm run test:access`(DB 권한), `npx playwright test tests/rec-obs.spec.ts tests/rec-obs-studio.spec.ts tests/rec-obs-journal.spec.ts`(화면, 가짜 OBS WebSocket, journal 에셋 대체·글자 맞춤·레벨업·스티커가 게임과 채팅을 가리지 않는지)
