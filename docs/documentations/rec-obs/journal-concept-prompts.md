# journal 콘셉트 시안 프롬프트 (ChatGPT 이미지 생성)

에셋을 만들기 전에 오버레이 전체 시안을 먼저 생성합니다. 이 그림이 "상품이 될 만한 느낌인가"를 먼저 판정하기 위해서입니다. 시안을 고른 뒤에 부품으로 나눠 에셋 요청서를 다시 씁니다. 배경은 [REC-OBS Remastered 방향](../../meetings/2026-12-11-rec-obs-remastered.md)의 "방향 수정"과 "방향 수정 2" 절에 있습니다.

## 바뀐 점 (2026-12-12)

첫 시안 A·B·C(`art/rec-obs/journal/concepts/`)에서 생성기가 게임 칸을 화면의 약 46%로 줄였습니다. 그래서 다음처럼 바꿨습니다.

- **배치는 템플릿이 정합니다.** 생성기에 글로 배치를 설명하지 않고, Studio 좌표로 만든 구역 색 템플릿을 첨부합니다.
- **게임 칸은 비워 둡니다.** 플레이 중 테마는 사이드 디오라마, 바탕, 캐릭터 스티커로만 표현합니다.
- **캐릭터는 스티커입니다.** 흰 외곽선이 있는 스티커 모양으로 패널 가장자리에 걸칩니다.

두 번째 시안(a-2·b-2·c-2) 피드백에 따라 다음도 바꿨습니다.

- 상태 창과 상단 바를 HP/SP/EXP 막대, Lv, 아이템 칸, 캡슐 아이콘 버튼이 있는 게임 HUD로 그리게 했습니다.
- 마스코트에 모험가 차림을 입히고, 새로 그린 2등신 모험가 캐릭터를 함께 넣었습니다.
- 제목 줄의 빨강·파랑 버튼을 빼고, 이벤트 연출이 게임 칸 가운데로 들어오지 않게 했습니다.

**선택 (2026-12-12)**: 세 번째 시안 a-3(플레이)·b-3(휴식)·c-3(레벨업)을 골라 오버레이에 적용했습니다. 적용 내용은 [REC-OBS Remastered 방향](../../meetings/2026-12-11-rec-obs-remastered.md)의 "세 번째 시안 적용" 절에 있습니다.

## 템플릿

`node local/rec-obs/concept-template.mjs`로 만듭니다. Studio 프리셋(`local/rec-obs/studio/layout.mjs`)을 읽으므로, 프리셋을 바꾸면 다시 실행합니다.

| 파일 | 용도 |
|---|---|
| `art/rec-obs/journal/templates/wide.png` | 16:9 프리셋. 생성기에 첨부합니다 |
| `art/rec-obs/journal/templates/retro.png` | 4:3 프리셋. 생성기에 첨부합니다 |
| `wide-labeled.png`, `retro-labeled.png` | 구역 이름과 이벤트 띠를 적은 사람용 그림. 첨부하지 않습니다 |

| 색 | 구역 | 생성기에 하는 말 |
|---|---|---|
| 회색 `#808080` | 게임 칸, 채팅 소스 | 그대로 둔다 |
| 흰색 | 상단 바, 하단 바, 상태 창, 채팅 창 | 같은 자리·크기의 밝은 게임 창으로 그린다 |
| 연두 `#9fd39a` | 디오라마 | 작은 장면, 마스코트 스프라이트, 간판 |
| 분홍 `#ff4fd8` | 스티커 자리 | 캐릭터 스티커를 패널 가장자리에 걸쳐 놓는다 |
| 베이지 `#e8d9b5` | 바탕 | 차분한 바닥 텍스처, 세부 묘사를 줄인다 |

## 진행 방식

1. ChatGPT 새 대화에서 템플릿(`wide.png`)과 `public/_rec-obs/watermark.png`(PlayREC 로고와 마스코트)를 함께 첨부합니다.
2. **공통 문장**과 **시안 1·2·3** 가운데 하나를 이어 붙여 생성합니다. 시안마다 2~3번 생성합니다.
3. 결과를 `art/rec-obs/journal/concepts/`에 `play-1.png`, `break-1.png`, `event-1.png`처럼 저장합니다.
4. **판정 기준**으로 고르고, 고칠 점은 같은 대화에서 "이 부분만 바꿔서"로 다듬습니다.

시안은 판정용입니다. 글자가 깨져도 괜찮습니다. 한글은 깨지기 쉬우니 짧은 영어 자리표시 글자만 씁니다.

## 공통 문장

```
Two images are attached.
1) The PlayREC logo. Its mascot is my own character: a small boxy cream-coloured robot whose head is a camera screen
(dark screen, cyan corner brackets, a red recording dot), a red siren light on top, a tiny satellite-dish antenna, orange round side lenses,
a brown satchel, holding a dark game controller.
2) A 1920x1080 layout template. Keep its layout exactly: same positions and sizes for every block. Paint over it following these colour rules:
- Flat grey (#808080) rectangles: leave them exactly as they are, flat grey, nothing drawn on or over them, no frame around them.
  The big one shows the live game, the small one shows live chat.
- White boxes: light game UI windows in the same place and size. Off-white panels, thin soft blue-grey borders, small rounded corners,
  thin white-to-pale-blue title bars with only a small icon and a short title. No close or minimise buttons, no red or blue dots.
- Green block: a small painterly diorama, like a window into a tiny game world.
- Pink ovals: places where a character sticker may sit, overlapping the panel edge. Do not paint pink.
  A sticker may overlap a panel or bar, but never the big grey rectangle or the small grey rectangle.
- Beige background: a calm, low-detail ground texture so it does not pull attention from the game.

The upper white box on the right is a classic fantasy MMORPG "character info" window, packed like a real game HUD:
- a name line with a small round class emblem, and "Lv 12" on the right,
- two slim rounded gauges stacked: a red-to-pink HP gauge and a blue SP gauge, each with small "HP 7 / 10" style numbers,
- a slim yellow EXP gauge with a percentage,
- a row of 4 square item slots with a thin inset frame, like an inventory; the first slot holds a golden card icon (the best record),
  the others hold small RPG item icons (potion, scroll, gem); one short label under the slots, no paragraphs,
- a column or row of small rounded capsule buttons, each with a tiny pictogram (character, bag, sword, map, gear); one of them glows as active.
The top bar works like a collapsed version of the same window: a tiny emblem, one short title, mini HP and SP gauges with numbers,
and a few capsule icon buttons. The bottom bar is a chat input line with a small speech-bubble icon.

Output: a 1920x1080 overlay concept, 16:9, front view of the screen (not a photo of a monitor).
Art direction: the cozy feel of a late-1990s / early-2000s Korean 2D fantasy MMORPG. Chibi characters about two heads tall,
warm sunlight, cobblestones, grass, flowers, wooden signs.
Characters: the mascot always wears fantasy adventurer gear, a different outfit in each appearance, for example
a small knight helmet, red cape and short sword; a pointy wizard hat and wooden staff; a long blonde wig with a ribbon and a priest's robe;
an archer's hood and small bow; a merchant's apron with a tiny pushcart. Also add one or two original chibi adventurers
(two heads tall, generic fantasy classes such as a swordsman, a mage or a merchant) who hang around the mascot.
They are new characters: they must not copy any existing game's character designs.
Character stickers: die-cut sticker look with a thick white outline and a small soft drop shadow, as if stuck on the screen.
Original art only: no existing game characters, monsters, logos or maps.
Text: only short English placeholder words (PLAY LOG, LIVE CHAT, BEST, HP, SP, EXP, Lv). No Korean, no long sentences.
```

## 시안 1: 플레이 화면

```
This is the screen during play.
Diorama: a tiny sunny town corner; the mascot in knight gear stands on cobblestones next to a small wooden shop sign that holds the game title,
with an original chibi mage adventurer chatting beside it.
Stickers: one per pink oval, each about the size of the oval, overlapping the edge of the panel or bar it sits on:
the mascot in wizard gear waving, the mascot in a blonde wig cheering with the controller, an original chibi adventurer peeking over the edge.
```

## 시안 2: 휴식(BREAK) 화면

```
This is the "on a break" screen. Exception to the colour rules: the big grey game rectangle is covered during a break, so paint it.
Inside the big grey rectangle only: a cozy evening town corner, the mascot sprite sitting on a small wooden bench with a steaming teacup,
a "zzz" emote bubble above it, warm lamp light. Over the lower part of that scene, a white NPC dialogue box with a short bracketed
speaker name, and beside it a large waist-up portrait of the mascot in a priest's robe and blonde wig, waving (NPC cut-in style).
An original chibi merchant adventurer sits at the other end of the bench.
Everything outside the big rectangle stays like the play screen; add a small yellow pause badge in the top bar.
Keep the small grey chat rectangle flat grey.
```

## 시안 3: 이벤트 순간

```
This is the moment the progress gauge reaches a new level.
Exception to the colour rules: a thin translucent dark strip, 72 pixels tall, runs along the very top edge inside the big grey rectangle,
with one line of bright yellow system announcement text ("LEVEL UP!"). The rest of the big grey rectangle stays flat grey.
Nothing else goes inside the big grey rectangle: no character, no sparkles, no light ring below the strip.
The level-up effect happens in the diorama instead: the mascot there is surrounded by golden sparkles and a ring of light,
with an exclamation-mark emote bubble. One sticker shows the mascot in knight gear jumping with joy, still outside the grey rectangle.
```

## 판정 기준

- **게임 칸**: 회색 칸이 템플릿과 같은 자리·크기로 비어 있는가. `wide-labeled.png`와 겹쳐 보고, 줄었거나 무언가 올라가 있으면 탈락입니다(시안 2의 게임 칸, 시안 3의 이벤트 띠는 예외).
- **첫인상**: 썸네일 크기로 줄여도 "그 시절 온라인게임 화면" 같은 느낌이 바로 드는가. 곡선형 창만으로는 부족하고, HP/SP 막대·Lv·아이템 칸·캡슐 아이콘 버튼 같은 게임 HUD 요소가 보여야 합니다.
- **캐릭터**: 마스코트가 모험가 차림(투구·망토·검, 마법사 모자, 금발 가발 등)을 하고 있는가. 그냥 로봇이면 탈락입니다.
- **장식 버튼**: 창 제목 줄에 의미 없는 빨강·파랑 점 버튼이 없는가.
- **스티커**: 캐릭터가 화면에 붙은 스티커처럼 보이는가. 가장자리에 걸쳐 있되 게임과 채팅을 가리지 않는가.
- **과밀**: 바탕과 디오라마가 게임 화면보다 시선을 끌지 않는가.
- **모바일**: 400px 폭으로 줄였을 때 게임 칸이 충분히 크고, 스티커와 디오라마가 알아볼 만한가.
- **원본성**: 특정 게임의 캐릭터·몬스터·지명처럼 보이는 것이 있는가. 있으면 그 부분을 빼고 다시 생성합니다.

## 다음 단계

시안을 고르면 다음 순서로 진행합니다.

1. 시안을 부품으로 나눕니다. 예상 부품은 마스코트 스티커(포즈별), 디오라마 장면, 디오라마 스프라이트, 간판, 휴식 장면과 컷인 일러스트, 아이템 아이콘, 이모티콘, 레벨업 이펙트입니다.
2. [journal 에셋 생성 요청서](journal-asset-requests.md)와 매니페스트를 다시 씁니다.
3. 오버레이에 디오라마 칸과 스티커 자리를 만듭니다. 게임 칸과 채팅 칸 좌표는 바꾸지 않습니다.
