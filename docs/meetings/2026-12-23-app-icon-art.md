# 허브와 앱 아이콘을 그림으로: 항적 화풍 기준 생성 안내서

- 논의일 2026-12-23 (Asia/Seoul)
- 기록 상태 AI 작성, 개발자 선택 반영
- 관련 문서 [항적 사진 항해](2026-12-16-hangjeok-photo-voyage.md) · [오늘 알림 설계](2026-12-13-today-push-design.md) · [익스큐셔너 캐릭터 제작 안내서](2026-12-03-executioner-character-art-brief.md)

## 배경

허브(MIG DOT)의 파비콘은 초록 바탕의 흰 점이고, 앱 12개 중 10개는 `src/shared/Icon.tsx`의 선 글리프를 색 타일에 올린 단순 아이콘이다(`scripts/app-icons.mjs`). 예외는 둘이다. 익스큐셔너는 픽셀아트 캐릭터, 항적은 외부에서 생성한 일러스트(`public/icons/hangjeok_profile.png`)를 잘라 쓴다. 개발자는 단순 아이콘 대신 생성한 그림으로 허브와 모든 앱의 아이콘을 정립하길 원했다.

## 검토

- **그림 출처:** Claude에는 이미지 생성 도구가 없다. 코드로 그린 픽셀아트나 SVG는 표현 폭이 좁다. 항적처럼 외부 도구로 생성하고 스크립트로 크기를 만드는 방식이 이미 검증돼 있다.
- **화풍 통일:** 글로만 화풍을 지정하면 앱마다 다르게 나온다. 기준 그림을 함께 첨부해야 시리즈로 보인다. 항적 일러스트는 단색 배경에 사물 하나, 높은 3/4 시점, 적은 색, 크림색 하이라이트라 기준으로 쓰기 좋다.
- **소재:** 캐릭터는 32px 탭 크기에서 뭉개진다. 앱을 상징하는 사물 하나가 작은 크기에서도 읽힌다(항적의 배와 같은 방식).
- **적용 위치:** 브라우저 탭, PWA·홈 화면(manifest, apple-touch-icon), 푸시 알림 아이콘, 허브 앱 타일·앱 소개·앱 전환기. 안드로이드 상태바 배지는 단색 마스크라 그림이 보이지 않으므로 선 글리프를 유지한다.

## 결정

1. 원본 그림은 개발자가 외부 도구(ChatGPT, Midjourney 등)로 생성하고, Claude는 공통 지침과 앱별 프롬프트, 변환 스크립트를 맡는다.
2. **공통 화풍은 항적 일러스트다.** 생성할 때 `public/icons/hangjeok_profile.png`를 기준 이미지로 첨부한다. 항적 아이콘은 지금 그림을 그대로 쓴다.
3. 소재는 앱마다 상징 사물 하나. 익스큐셔너도 이 화풍의 그림으로 바꾼다(앱 안 캐릭터는 그대로).
4. 원본은 `art/icons/<앱 id>.png`(허브는 `mig-dot.png`)에 둔다. `node scripts/app-art.mjs`가 탭·타일·알림·PWA 크기를 만들고 앱 목록에 반영한다. 원본이 없는 앱은 지금 아이콘을 유지한다.

### 원본 그림 규칙

| 항목 | 규칙 |
|---|---|
| 크기·형식 | 정사각형 1024×1024 이상, PNG |
| 배경 | 가장자리까지 한 가지 색으로 꽉 채운다. 둥근 모서리, 테두리, 그림자 액자 없음 |
| 구도 | 사물 하나를 가운데에, 화면의 약 70%를 차지하게. 높은 3/4 시점 |
| 색 | 배경 한 색 + 사물 2~3색 + 크림색(#efe6d2 근처) 하이라이트. 포인트 색은 작게 한 군데 |
| 금지 | 글자, 로고, 사람 얼굴, 사진 질감, 네온·광택 효과 |
| 작은 크기 검사 | 32px로 줄여도 사물의 윤곽이 알아보여야 한다. 세부 장식보다 실루엣이 먼저 |

### 생성 방법

1. 새 대화에 `public/icons/hangjeok_profile.png`를 첨부한다.
2. 아래 **공통 프롬프트** 뒤에 앱별 **소재 문장**을 붙여 보낸다.
3. 마음에 들지 않으면 같은 대화에서 "same style, simpler shapes, bigger subject"처럼 고쳐 달라고 한다. 같은 대화를 이어 쓰면 앱끼리 화풍이 더 잘 맞는다.
4. 저장 이름은 표의 파일명으로 맞춰 `art/icons/`에 넣는다.

**공통 프롬프트**

```
Use the attached illustration only as a style reference: same flat, calm editorial illustration style,
same limited palette approach, cream highlights, soft painterly texture, high three-quarter view.
Make a square app icon artwork, 1024x1024. One single object, centered, filling about 70% of the frame.
Solid flat background colour that reaches every edge. No text, no letters, no logo, no border,
no rounded corners, no people. Simple bold shapes that still read when shrunk to 32 pixels.
Subject:
```

### 앱별 소재

배경색은 지금 타일 색을 이어받아, 탭에서 앱을 구분하던 기억을 유지한다.

| 파일명 | 앱 | 소재 | 소재 문장(공통 프롬프트 뒤에 붙임) |
|---|---|---|---|
| `mig-dot.png` | MIG DOT 허브 | 크림색 구슬 하나 | a single smooth cream-white marble resting on deep green felt, a soft round shadow beneath it. Background deep forest green (#196847). |
| `post-it-learner.png` | 포스트잇 러너 | 포스트잇 묶음과 연필 | a small stack of yellow sticky notes with the top note's corner curling up, a short pencil lying beside it. Background warm mustard (#a87510). |
| `execution-tracker.png` | 익스큐셔너 | 손잡이 달린 큰 도장 | a large wooden rubber stamp with a round handle, its stamp face marked with a simple circle-and-dot pattern, one small gold glint. Background near-black plum (#1f1b24). |
| `habit-ninja.png` | Habit Ninja | 표적에 꽂힌 수리검 | a steel ninja throwing star stuck in the centre of a small round wooden target. Background deep slate navy (#2c3e50). |
| `meta-wallet.png` | 메타 월렛 | 살짝 열린 지갑과 동전 | a folded leather wallet slightly open, one gold coin standing in front of it. Background deep teal (#0f7a6c). |
| `resolve-launch.png` | 결심 출격 관제실 | 발사대 위 로켓 | a small cream rocket standing on a launch pad, a gentle plume of steam at its base, ready to lift off. Background cool graphite (#4a5260). |
| `stilla.png` | 스틸라 | 유리병에 떨어지는 물방울 | a single clear water drop falling into a small glass vial that is a quarter full. Background muted indigo blue (#5b6fb5). |
| `exp-essay.png` | exp=essay | 펼친 노트 위 게임 컨트롤러 | a game controller resting on an open notebook with a few handwritten-looking lines (no readable letters). Background dusky violet (#6d4c9a). |
| `wear-and-out.png` | 웨어 앤 아웃 | 옷걸이에 걸린 셔츠 | a neatly hung shirt on a wooden hanger. Background warm brown (#8a5a3b). |
| `goal-keeper.png` | 골. 키퍼 | 공을 막은 골키퍼 장갑 | a goalkeeper glove catching a football, seen from slightly above. Background strong blue (#1d64ad). |
| `galpi.png` | 갈피 | 접힌 지도에 꽂힌 핀 | a folded paper map with one round map pin pushed into it and a small ribbon bookmark trailing from the fold. Background burnt orange (#c4601f). |
| `rec-obs.png` | REC-OBS | 빨간 REC 불이 켜진 방송 카메라 | a compact broadcast camera on a short tripod with a small glowing red recording light. Background deep red (#c0392b). |
| — | 항적 | 물살을 가르는 배 | 지금 그림(`hangjeok_profile.png`)을 그대로 쓴다. |

### 원본 반영 (같은 날)

개발자가 8개 앱의 원본을 생성했다. 안내서의 '사물 하나'가 아닌 **따뜻한 회화풍 장면 그림**이다(사람, 손, 창가 배경 포함). 이 화풍을 그대로 받아들이고, 작은 크기에서는 장면 전체가 읽히지 않으므로 `scripts/app-art.mjs`의 `crops`에 앱별로 핵심 부분을 자르는 영역을 둔다.

- 원본은 `public/icons/<앱>_profile.png`로 들어왔고, 장당 2~2.6MB라 배포에서 빼려고 `art/icons/<앱>.png`로 옮겼다. 항적 원본만 앞선 스크립트가 읽으므로 `public/icons/`에 남는다.
- 골. 키퍼와 웨어 앤 아웃 원본은 모서리가 둥글게 검은색으로 칠해져 있다(투명 아님). 자르기 영역이 그 모서리를 피한다.
- 남은 셋은 개발자가 따로 정했다. 아래 '남은 세 앱' 참고.

| 앱 | 자른 부분 |
|---|---|
| 갈피 | 지도 앱이 열린 휴대폰과 가리키는 손 |
| 골. 키퍼 | 노트의 체크 표시와 진행 카드 |
| Habit Ninja | 닌자의 눈과 내민 손 |
| 메타 월렛 | 자물쇠 달린 주머니와 동전 |
| 포스트잇 러너 | 꽂고 있는 포스트잇 한 장 |
| 결심 출격 관제실 | 손끝과 날아가는 로켓 |
| 스틸라 | 병에 떨어지는 물방울 |
| 웨어 앤 아웃 | 옷걸이에 걸린 재킷 |

### 남은 세 앱 (같은 날)

개발자 결정으로 셋은 장면 화풍 대신 각자의 그림을 쓴다. 앞의 결정 3(익스큐셔너도 새 화풍으로)은 이것으로 바뀐다.

- **익스큐셔너: 자체 아이콘.** 32×32 픽셀 얼굴(`public/executioner/favicon.png`)을 정수배로 키워 타일·512 크기를 만든다. 원본 모서리가 투명해서 기존 192 아이콘의 배경색 `#17161a`를 깐다. 탭은 원래 `favicon.png`, 알림은 원래 `icon-192.png`를 그대로 쓴다.
- **exp=essay: 코드로 그린 픽셀아트.** `scripts/exp-essay-icon.mjs`가 32×32로 그린다. 보라 바탕에 펼친 노트와 그 위에 뜬 게임 컨트롤러, 경험치 반짝임 두 개. 외곽선은 모양을 따라 자동으로 그린다.
- **REC-OBS: 자체 로고.** 방송 오버레이의 PlayREC 로고(`public/_rec-obs/watermark.png`)에서 왼쪽의 카메라 로봇만 자른다. 오른쪽 글자 띠는 빼고, 투명 배경에는 로고 띠의 남색 `#2b2e38`를 깐다.

### 허브와 리버스프레임 다이버 (같은 날)

- **허브(MIG DOT):** 유리구슬 속 시계탑 마을. 구슬 전체를 자른다. 탭 파비콘은 `favicon-64.png`, 홈 화면은 PWA 192/512와 마스커블 512, iOS는 `apple-touch-icon.png`. 마스커블의 여백은 원본 오른쪽 벽의 짙은 녹색 `#26331d`로 채운다. `favicon.svg`는 더 이상 쓰지 않는다.
- **리버스프레임 다이버:** main에서 들어온 모듈. 같은 장면 화풍으로 그린 황동 잠수 헬멧에서 헬멧만 자른다.
- 알림 설정 화면의 알림별 아이콘도 그림(128)으로 바꿨다.

## 후속

| # | 할 일 | 상태 |
|---|---|---|
| 1 | `scripts/app-art.mjs`: 원본 → 64(탭)·128(타일)·192(알림)·512, 허브는 PWA 192/512·마스커블·apple-touch 180까지 생성, 원본이 있는 앱 목록 `src/shared/app-art.ts` 갱신 | 완료 |
| 2 | 허브 앱 타일·앱 소개·앱 전환기·탭 파비콘이 그림이 있으면 그림을 쓰게 연결 | 완료 |
| 3 | 앱별 원본: 장면 그림 8개 + 항적, 익스큐셔너·REC-OBS 자체 그림, exp=essay 픽셀아트 | 완료 |
| 4 | 허브 원본이 들어오면 `index.html`·`manifest.webmanifest`를 새 파비콘으로 전환 | 완료 |
