# fancy 콘셉트 시안 프롬프트 (ChatGPT 이미지 생성)

팬시 유니버스(`fancy`) 리마스터의 첫 단계입니다. journal과 같이 오버레이 전체 시안을 먼저 생성해 방향을 판정하고, 고른 시안을 부품으로 나눠 에셋 요청서를 씁니다. 결정 배경은 [팬시 유니버스 리마스터 회의록](../../meetings/2026-12-13-rec-obs-fancy-remaster.md)에 있습니다.

- 기준 게임: 젠레스 존 제로. 프롬프트에는 게임 이름을 넣지 않고 UI 문법을 말로 풀어 씁니다.
- 중심 모티프: 동네 비디오 대여점과 CRT TV. 채팅 칸은 휴대폰 메신저 틀, 레벨업은 만화 컷 연출을 빌려 옵니다.
- 캐릭터: 점원 차림에 스트리트 패션을 섞은 마스코트와 새로 그린 원작 캐릭터(단골 손님, 아르바이트 동료, 배달 라이더).
- 메뉴·HUD 실제 화면은 아직 확인하지 못했습니다. 그래서 UI 문법 부분은 시안을 보고 판정하면서 다듬습니다.

## 바뀐 점 (2026-12-13)

첫 시안 4장(`art/rec-obs/fancy/concepts/play-1`, `play-2`, `break-1`, `event-1`) 판정에 따라 다음처럼 바꿨습니다. 판정 내용은 [회의록](../../meetings/2026-12-13-rec-obs-fancy-remaster.md)의 "첫 시안 판정"에 있습니다.

- **화풍은 break-1·event-1 쪽으로 정했습니다.** 회색 콘크리트 바탕, 밝은 외곽선 패널, 형광 연두 강조입니다. 공통 문장의 바탕과 패널 설명을 이에 맞췄습니다.
- **캐릭터는 2등신 치비를 유지합니다.**
- 상단 바의 HP/SP 막대와 아이콘 버튼 줄, 하단 바의 재생 조작 버튼을 금지하는 문장을 공통 문장에 넣었습니다. journal 프롬프트에서 섞여 들어온 것으로 보입니다. **새 대화에서 생성하세요.**

## 템플릿

journal과 같은 템플릿을 씁니다. 구역 색의 뜻도 같습니다.

```
node local/rec-obs/concept-template.mjs art/rec-obs/fancy/templates
```

| 파일 | 용도 |
|---|---|
| `art/rec-obs/fancy/templates/wide.png` | 16:9 프리셋. 생성기에 첨부합니다 |
| `art/rec-obs/fancy/templates/retro.png` | 4:3 프리셋. 생성기에 첨부합니다 |
| `wide-labeled.png`, `retro-labeled.png` | 구역 이름을 적은 사람용 그림. 첨부하지 않습니다 |

| 색 | 구역 | 이 테마에서 |
|---|---|---|
| 회색 `#808080` | 게임 칸, 채팅 소스 | 그대로 둡니다 |
| 흰색 | 상단 바, 하단 바, 기록판, 채팅 창 | 검정 바탕에 굵은 흰 외곽선 패널 |
| 연두 `#9fd39a` | 디오라마 | 비디오 가게 카운터 |
| 분홍 `#ff4fd8` | 스티커 자리 | 원작 캐릭터 스티커 |
| 베이지 `#e8d9b5` | 바탕 | 어둡고 차분한 거리 벽 질감 |

## 진행 방식

1. ChatGPT 새 대화에서 템플릿(`wide.png`)과 `public/_rec-obs/watermark.png`(PlayREC 로고와 마스코트)를 함께 첨부합니다.
2. **공통 문장**에 **시안 1·2·3** 가운데 하나를 이어 붙여 생성합니다. 시안마다 2~3번 생성합니다.
3. 결과를 `art/rec-obs/fancy/concepts/`에 `play-1.png`, `break-1.png`, `event-1.png`처럼 저장합니다.
4. **판정 기준**으로 고르고, 고칠 점은 같은 대화에서 "이 부분만 바꿔서"로 다듬습니다.

시안은 판정용입니다. 글자가 깨져도 괜찮습니다. 짧은 영어 자리표시 글자만 씁니다.

## 공통 문장

```
Two images are attached.
1) The PlayREC logo. Its mascot is my own character: a small boxy cream-coloured robot whose head is a camera screen
(dark screen, cyan corner brackets, a red recording dot), a red siren light on top, a tiny satellite-dish antenna, orange round side lenses.
2) A 1920x1080 layout template. Keep its layout exactly: same positions and sizes for every block. Paint over it following these colour rules:
- Flat grey (#808080) rectangles: leave them exactly as they are, flat grey, nothing drawn on or over them, no frame around them.
  The big one shows the live game, the small one shows live chat.
- White boxes: UI panels in the same place and size (style below).
- Green block: a small diorama, like a window into a tiny shop.
- Pink ovals: places where a character sticker may sit, overlapping the panel edge. Do not paint pink.
  A sticker may overlap a panel or bar, but never the big grey rectangle or the small grey rectangle.
- Beige background: a calm, low-detail mid-grey concrete texture with faint halftone dots, so it does not pull attention from the game.

UI style: a stylish mid-2020s urban action game interface mixed with 1990s home-video culture.
Dark charcoal panels with chunky light outlines, corners cut at a slant, small parallelogram labels, bold condensed italic sans-serif headings,
one acid yellow-green accent colour, yellow-and-black caution-tape stripes used sparingly, halftone dot shading,
small sticker and spray-paint decals on the panel edges. Flat, crisp, high contrast, no glossy gradients, no glow.

The panels are things from a neighbourhood video rental shop:
- Top bar: a shop signboard. A short "NOW SHOWING" label, one bold title, and a tape-label badge reading "ON AIR". Nothing else:
  no HP, SP or other gauges, no row of icon buttons.
- The upper white box on the right: a VHS tape case with a rental card clipped on.
  A spine-style label with one big bold title and a small "EP.12" tag,
  a grid of 10 tiny CRT TV screens where 7 are switched on (acid yellow-green) and 3 are dark, with "7 / 10" beside it,
  a paper rental card with a red rubber stamp reading "BEST" and one short line next to it. No paragraphs.
- Chat window: framed like a smartphone messenger screen: a thin phone bezel, a header bar with a small contact avatar and "LIVE CHAT".
- Bottom bar: the front display of a VCR: a play triangle, "PLAY", and a segment-digit timecode like "01:23:45".
  No stop, pause, rewind or fast-forward buttons.

Output: a 1920x1080 overlay concept, 16:9, front view of the screen (not a photo of a monitor).
Art direction: clean anime cel shading with bold outlines, urban street fashion, late-night city colours
(teal shadows, caution yellow, sign red, acid yellow-green accent).
Characters are chibi, about two heads tall. The mascot works at the video shop: a shop apron with a name tag over a hoodie, headphones around its neck,
a bomber jacket or sneakers, a different street outfit in each appearance.
Also add original human characters in the same anime style: a regular customer browsing tapes, a part-time coworker holding a phone,
a delivery rider with a helmet and an insulated bag. They are new characters: they must not copy any existing game's character designs.
No rabbit-eared robots and no small rabbit-like companion robots.
Character stickers: die-cut sticker look with a thick white outline and a small soft drop shadow, as if stuck on the screen.
Original art only: no existing game characters, logos or brand names.
Text: only short English placeholder words (NOW SHOWING, ON AIR, EP.12, BEST, PLAY, LIVE CHAT, RENTAL). No Korean, no long sentences.
```

## 시안 1: 플레이 화면

```
This is the screen during play.
Diorama: a tiny video shop counter seen from the front. The mascot in its shop apron stands behind the counter,
shelves of colourful VHS tapes behind it, a small CRT TV on the counter showing colour bars, a little chalkboard sign.
Stickers: one per pink oval, each about the size of the oval, overlapping the edge of the panel or bar it sits on:
top-left the regular customer holding up a VHS tape, above the chat window the part-time coworker peeking over the edge with a phone,
bottom-right the delivery rider giving a small wave.
```

## 시안 2: 휴식(BREAK) 화면

```
This is the "on a break" screen. Exception to the colour rules: the big grey game rectangle is covered during a break, so paint it.
Inside the big grey rectangle only: the inside of the video shop at night, a wall of stacked CRT TVs all showing colour bars
and the words "PLEASE STAND BY", the mascot sitting on a stool in front of them with a soda can.
Keep the important figures inside the middle 60% of the width, because the sides may be cropped on a 4:3 screen.
Two diagonal strips of yellow-and-black caution tape cross the lower corners with "BE RIGHT BACK".
Over the lower part, a black subtitle box with a white outline and a short bracketed speaker name,
and in the lower right a large waist-up cut-in portrait of the mascot in its hoodie and apron, holding up a VHS tape.
Everything outside the big rectangle stays like the play screen; the top bar badge reads "BREAK".
Keep the small grey chat rectangle flat grey.
```

## 시안 3: 이벤트 순간

```
This is the moment progress goes up by one.
Exception to the colour rules: a thin black strip, 72 pixels tall, runs along the very top edge inside the big grey rectangle.
Inside the strip only: two or three slanted comic panels with speed lines and one bold italic line "CLEAR +1" in acid yellow-green.
The rest of the big grey rectangle stays flat grey. Nothing else goes inside it: no character, no burst, no light below the strip.
In the diorama, the mascot slams a big rubber stamp onto a rental card, with comic speed lines and an exclamation mark.
On the right panel, the 8th tiny CRT TV has just switched on.
The delivery rider sticker gives a thumbs up, still outside the grey rectangle.
```

## 시안 1 다시 생성 (2026-12-13)

첫 플레이 시안은 화풍이 휴식·이벤트 시안과 달랐습니다. 새 대화에서 `wide.png`, `watermark.png`, `art/rec-obs/fancy/concepts/break-1.png` 세 장을 첨부하고, **공통 문장**과 **시안 1** 뒤에 아래를 붙입니다. 결과는 `play-3.png`부터 저장합니다.

```
A third image is attached: a break screen from the same overlay. Match its style exactly
(grey concrete background, light-outlined charcoal panels, acid yellow-green accents, the same chibi characters and sticker look).
Do not copy its break scene: the big grey rectangle stays flat grey during play.
Stickers must stay completely outside the big grey rectangle.
```

## 전투원판 시안 (2026-12-13)

오버레이로 조립한 뒤 사용자 피드백: "캐릭터가 젠레스 존 제로답지 않다. 전투원의 특성이 안 느껴진다. 총알이나 검격이 보이는 이펙트, 데미지 수치 스티커를 기대한다." 그래서 캐릭터와 연출을 바꿉니다. 화풍(회색 콘크리트, 밝은 외곽선 패널, 형광 연두)과 비디오 가게 모티프, 패널 구성은 그대로 둡니다.

- **캐릭터**: 가게를 거점으로 일하는 전투 팀입니다. 2등신 치비 대신 실제 비율(6~7등신)의 애니 체형을 쓰고, 스티커 자리에는 허리 위 액션 구도로 넣습니다.
- **이펙트**: 검격 궤적, 총알 궤적과 총구 불꽃, 충격 버스트를 캐릭터 스티커에 함께 그립니다.
- **데미지 수치**: 시안에서는 모양(굵은 기울임 숫자, 두꺼운 외곽선, 치명타는 노랑)만 봅니다. 오버레이에서는 HTML로 그리고, 진행이 올라갈 때처럼 실제 값이 바뀔 때만 터집니다. 그림에 숫자를 넣지 않고 가짜 수치를 띄우지 않기 위해서입니다.
- 앞의 **공통 문장** 가운데 `Characters ...`부터 `... no small rabbit-like companion robots.`까지를 아래 문단으로 바꿔 붙입니다. 첨부는 `wide.png`, `watermark.png`, 화풍 기준 `play-3.png` 세 장입니다. 결과는 `combat-play-1.png`, `combat-break-1.png`, `combat-event-1.png`처럼 저장합니다.

### 캐릭터 문단 (공통 문장에서 바꿔 넣기)

```
Characters: a small combat squad that uses the video shop as its base. Slim anime proportions (six to seven heads tall),
sharp confident or fierce expressions, dynamic slanted action poses. Streetwear layered with tactical gear:
harnesses, straps, holsters, fingerless gloves, ear-pieces, goggles, one mechanical prosthetic arm. Each carries an oversized signature weapon.
- A blade fighter: a long single-edged sword drawn from a guitar case slung on the back.
- An operator: a headset, a holographic tablet, small drones; the hacker of the team.
- A heavy courier: a delivery box backpack that unfolds into a rotary cannon or rocket launcher.
- The mascot (the camera-head robot from the logo) is the shop owner: a tactical vest over its shop apron, swinging a huge hammer shaped like a VHS cassette.
They are new characters: they must not copy any existing game's character designs.
No rabbit-eared robots and no small rabbit-like companion robots.
Combat effects drawn with the characters: sharp angular sword-slash arcs (white core, coloured rim, ink-like tapered ends),
bright bullet tracers with muzzle flashes and spark bursts, comic-style impact stars, halftone speed lines.
Damage-number stickers: bold slanted numerals with a thick dark outline, white for normal hits and yellow-orange with a small star for critical hits,
as if stuck on the screen next to the effects (in the concept only; keep them small and few).
Character stickers: die-cut sticker look with a thick white outline and a small soft drop shadow; effects may stick out past the outline.
```

### 시안 1: 플레이 화면

```
This is the screen during play.
Diorama: the video shop counter at night; the mascot owner leans on the counter with its VHS-cassette hammer on its shoulder,
weapon cases and tapes on the shelves behind it, a small CRT TV showing colour bars.
Stickers, one per pink oval, waist-up, overlapping the edge of the panel or bar they sit on, never the big grey rectangle:
top-left the blade fighter mid-draw with a white-and-lime slash arc and one damage number;
above the chat window the operator peeking over the edge with the holographic tablet glowing;
bottom-right the heavy courier with the cannon unfolding from the delivery box, a short burst of tracers flying away from the game area.
```

### 시안 2: 휴식(BREAK) 화면

```
This is the "on a break" screen. Exception to the colour rules: the big grey game rectangle is covered during a break, so paint it.
Inside the big grey rectangle only: the shop after a fight, at night. A wall of CRT TVs showing colour bars (no words on the screens),
weapons leaning against the counter, the squad resting: the blade fighter sitting on the counter cleaning the sword, the operator asleep on a stool
with the tablet on her lap, the courier eating instant noodles. Keep them inside the middle 60% of the width.
Two diagonal strips of yellow-and-black caution tape cross the lower corners.
Lower left a black subtitle box with a white outline and a short bracketed speaker name; lower right a large waist-up cut-in of the mascot
holding the VHS-cassette hammer, giving a thumbs up.
Keep the small grey chat rectangle flat grey.
```

### 시안 3: 이벤트 순간

```
This is the moment progress goes up by one: a finishing hit.
Exception to the colour rules: a thin black strip, 72 pixels tall, runs along the very top edge inside the big grey rectangle.
Inside the strip only: slanted comic panels, a sword-slash arc cutting across the strip, and one bold italic line "CLEAR +1".
The rest of the big grey rectangle stays flat grey. Nothing else goes inside it.
In the diorama, the mascot slams the VHS-cassette hammer onto the counter with an impact burst and a big yellow critical damage number.
The blade fighter sticker finishes a slash; the courier sticker fires a burst of tracers upward, away from the game area.
```

### 판정 기준 (전투원판)

- 썸네일로 줄여도 "비디오 가게를 거점으로 한 전투 팀"으로 읽히는가. 무기, 전술 장비, 액션 자세가 보이는가.
- 이펙트(검격, 총알 궤적, 충격)가 캐릭터 옆에 있고, 게임 칸과 채팅 칸 안으로 들어가지 않는가.
- 데미지 수치가 작고 적은가. 화면을 숫자로 덮지 않는가.
- 특정 게임 캐릭터를 닮지 않았는가. 토끼 귀 로봇이 없는가.

## 판정 기준

- **게임 칸**: 회색 칸이 템플릿과 같은 자리·크기로 비어 있는가. `wide-labeled.png`와 겹쳐 보고, 줄었거나 무언가 올라가 있으면 탈락입니다(시안 2의 게임 칸, 시안 3의 이벤트 띠는 예외).
- **첫인상**: 썸네일 크기로 줄여도 "도시 액션 게임 UI + 비디오 가게"로 읽히는가. 검정 패널과 흰 외곽선만으로는 부족하고, 테이프 케이스, TV 칸, 대여 카드 도장, VCR 표시창 같은 사물이 보여야 합니다.
- **journal과의 거리**: 판타지, 도트, 밝은 창의 느낌이 섞이지 않았는가.
- **불필요한 HUD**: 상단 바에 HP/SP 막대나 아이콘 버튼 줄, 하단 바에 재생 조작 버튼이 없는가.
- **캐릭터**: 2등신 치비인가. 마스코트가 점원 차림과 스트리트 패션을 하고 있는가. 원작 캐릭터가 특정 게임 캐릭터를 닮지 않았는가. 토끼 귀 로봇이 나오면 탈락입니다.
- **스티커**: 캐릭터가 화면에 붙은 스티커처럼 보이는가. 가장자리에 걸쳐 있되 게임과 채팅을 가리지 않는가.
- **과밀**: 경고 테이프, 하프톤, 낙서가 게임 화면보다 시선을 끌지 않는가. 강조색은 한 가지로 지켜졌는가.
- **모바일**: 400px 폭으로 줄였을 때 게임 칸이 충분히 크고, 스티커와 디오라마가 알아볼 만한가.

## 다음 단계

1. 시안을 고르면 부품으로 나눕니다. 예상 부품은 스티커(손님, 동료, 라이더, 포즈별), 디오라마 장면, 휴식 배경과 컷인, 도장, TV 칸 켜짐·꺼짐, 경고 테이프입니다.
2. fancy 에셋 요청서와 `public/_rec-obs/styles/fancy/assets/manifest.json`을 씁니다.
3. 글꼴을 확정하고 오버레이를 조립합니다. 게임 칸과 채팅 칸 좌표는 바꾸지 않습니다.
