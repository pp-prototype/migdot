# yokai(월하 요괴담) 그림 프롬프트 (ChatGPT 이미지 생성)

월하 요괴담(`yokai`)의 그림 프롬프트입니다. 결정 배경은 [새 스타일 회의록](../../meetings/2026-12-13-rec-obs-yokai-style.md)에 있습니다.

- 그림체 목표: 오보로 무라마사·오딘 스피어·드래곤즈 크라운(바닐라웨어)처럼 손으로 칠한 2D 그림체와 동양풍. 프롬프트에는 회사·게임 이름을 넣지 않고 특징을 풀어 씁니다.
- **지금 방식 (세 번째 시안 판정 뒤)**: 패널 UI는 CSS로 이미 만들었습니다. 이미지 생성은 캐릭터와 장면만 합니다.
- 캐릭터: 새 오리지널 캐릭터. 원작 캐릭터를 닮지 않게 합니다.

## 캐릭터 시트 (지금 방식)

### 진행 방식

1. ChatGPT **새 대화**를 엽니다. 그림 하나에 대화 하나가 좋습니다(앞 그림의 화풍이 섞이지 않게).
2. 가지고 계신 원작 공식 일러스트 1~2장을 그림체 참고로 첨부하고, **그림체 문장**과 그림별 문장을 이어 붙입니다. 참고 이미지는 저장소에 넣지 않습니다.
   - 생성기가 화풍 모방을 거절하면 참고 이미지를 빼고 **그림체 문장**만으로 생성합니다.
   - 마스코트가 나오는 그림은 `public/_rec-obs/watermark.png`도 첨부합니다.
3. 결과를 `art/rec-obs/yokai/characters/`에 넣어 주세요. 이름은 제가 정리합니다.
4. 배경 제거용 단색 배경(초록)은 완벽히 평평하지 않아도 됩니다. 자르기는 제가 합니다. 다만 캐릭터 안에 같은 초록을 쓰지 않아야 합니다.

| 파일 | 오버레이 자리 | 크기(16:9 / 4:3) | 구도 |
|---|---|---|---|
| `chara-head` | 상단 바 왼쪽 끝 | 300×126 / 160×70 | 허리 위, 오른쪽(게임 쪽)을 향해 휘두름. 아래는 평평하게 잘림 |
| `chara-peek` | 채팅 창 위 | 280×150 / 300×160 | 가슴 위, 아래 가장자리에 팔을 걸치고 내려다봄 |
| `chara-foot` | 하단 바 오른쪽 끝 | 262×140 / 172×100 | 허리 위, 왼쪽(게임 쪽)을 향해 칼을 뽑음. 아래는 화면 밖으로 |
| `scene-portrait` | 초상 창 | 약 360×300 / 600×240 | 주인공 허리 위가 가운데, 배경까지 칠한 가로 그림 |
| `break-cutin` | 휴식 화면 오른쪽 아래 | 480×740 안쪽 | 마스코트 허리 위 |
| `break-scene` | 휴식 화면 전체 | 1488×837 | 찻집에서 쉬는 일행, 얼굴은 가운데 60% 안 |

### 그림체 문장

```
Attached: reference art for the painting style I want. Copy only the painting technique — shading, line, colour and
proportions. Do not copy any character, costume, face or composition from it.

Style: hand-painted 2D game character art, like the painted sprite characters of classic Japanese 2D action RPGs.
- soft, matte painted shading with smooth gradients and very little texture; big simple colour shapes;
- line art almost invisible, drawn in a darker shade of each local colour, never black;
- a limited, harmonious palette per character;
- stylised anatomy: small soft faces, large gentle eyes, small chin and nose, long limbs, slightly heroic proportions;
- hair, sleeves, scarves and ribbons as big smooth flowing ribbon-like shapes;
- it should look like a cut-out paper puppet made of separate parts, ready to animate;
- an East Asian fairy-tale feeling, feudal Japan with yokai.
Avoid: glossy highlights, bloom, glow, sparkles, heavy gold jewellery, rim light, realistic skin or muscle detail,
thin black anime line art, gacha splash-art rendering, chibi.
```

### chara-head: 승병

```
One character, alone, on a flat solid green (#00b140) background with nothing else: no shadow on the ground, no effects
outside the body, no text. Do not use that green anywhere on the character.
A broad-shouldered warrior monk: shaved head, thick eyebrows, kind but fierce eyes, a long saffron and brown robe with
one shoulder bare, big prayer beads, swinging a long iron staff to the right. Waist-up, body turned to the right,
the staff and sleeves sweeping right. Wide landscape image, the character fills the height; cut flat at the waist.
```

### chara-peek: 무녀

```
One character, alone, on a flat solid green (#00b140) background with nothing else: no text, no effects outside the body.
Do not use that green anywhere on the character.
A shrine maiden with long black hair tied low with a white paper ribbon, a white and red miko outfit, a few paper
talismans floating near her hands, and a small round paper-lantern yokai with a sleepy face at her shoulder.
Chest-up, leaning forward and looking down with a gentle smile, both forearms resting on a straight horizontal edge at
the bottom of the image, as if peeking over a wall. Wide landscape image; cut flat along the bottom edge.
```

### chara-foot: 마스코트 떠돌이 무사

```
The attached PlayREC logo's mascot (a boxy cream robot with a camera-screen head, cyan corner brackets, a red recording
dot, a red siren light, a tiny satellite-dish antenna, orange round side lenses) as a wandering swordsman:
a wide straw hat over its head, a short indigo haori coat, a red scarf. Alone, on a flat solid green (#00b140)
background with nothing else; do not use that green anywhere on the character.
Waist-up, turned to the left, drawing a katana toward the left in a low stance. Keep its head a camera screen, no face.
Wide landscape image; cut flat at the waist.
```

### scene-portrait: 주인공 초상

```
A wide painted portrait, background included: a young swordswoman, silver-white hair in a high ponytail, a white fox
mask on the side of her head, a crimson and black kimono with long flowing sleeves, holding a katana across her body,
looking slightly to the side with calm eyes. Waist-up, centred, filling the height.
Background: a moonlit night with dark indigo mountains, a band of flat gold cloud and falling red maple leaves.
Landscape 3:2. No text, no frame, no UI.
```

### break-cutin: 쉬는 마스코트

```
The attached PlayREC mascot as the wandering swordsman above (straw hat, indigo haori, red scarf), sitting relaxed and
raising a small cup of green tea, steam rising. Alone, on a flat solid green (#00b140) background, nothing else;
do not use that green anywhere on the character. Waist-up, facing slightly left. Portrait 2:3.
```

### break-scene: 찻집의 밤

```
A wide painted scene, 16:9, no text, no UI: the band resting at a small mountain teahouse at night under a huge full
moon and red maples. The swordswoman (silver ponytail, fox mask, crimson kimono) sipping tea; the warrior monk eating a
big steaming bowl of noodles; the shrine maiden dozing with her lantern yokai; a fox spirit with blue flames and a tanuki
joining in. Keep every face inside the middle 60% of the width and the upper two thirds of the height
(a dialogue box covers the lower left and a character covers the lower right).
```

### 판정 기준

- 매트한 칠, 큰 색 덩어리, 검지 않은 선, 리본처럼 흐르는 머리카락·옷자락인가. 반짝임·빛 번짐·가챠 일러스트 느낌이 없는가.
- 원작 캐릭터를 닮지 않았는가.
- 초록 배경이 캐릭터 몸에 섞이지 않았는가.

## 배경판 (2026-12-14, 사용자 시안 play-5 적용)

사용자가 직접 생성한 `art/rec-obs/yokai/concepts/play-5.png`의 패널 그림을 오버레이에 쓰려면, **글자와 캐릭터가 없는 배경판**이 필요합니다. 글자와 숫자는 방송 중에 바뀌므로 HTML로 그 위에 씁니다. 캐릭터는 위의 캐릭터 시트를 따로 얹습니다.

1. ChatGPT에서 `play-5.png`를 만든 대화를 이어 가거나, 새 대화에 `play-5.png`와 템플릿(`art/rec-obs/yokai/templates/wide.png`)을 함께 첨부합니다.
2. 아래 문장으로 16:9판을 생성합니다. 4:3판은 `retro.png` 템플릿을 첨부하고 같은 문장의 `16:9`만 `4:3 layout (the second template)`로 바꿉니다.
3. 결과를 `art/rec-obs/yokai/concepts/plate-wide.png`, `plate-retro.png`로 넣어 주세요(이름은 제가 정리해도 됩니다).

```
Attached: (1) my overlay design, (2) a 1920x1080 layout template.
Repaint the design as an empty background plate on the template's exact layout, 16:9.
Keep the same art style, frames, gold-leaf clouds, maple leaves, moon, mountains, temple and colours.

Remove everything that is not decoration:
- all text, numbers and letters anywhere (title, goal, counts, timecode, PLAY, ON AIR, LIVE CHAT, notes, logo);
- the blue soul flames and the red seal;
- every character (the monk, the swordswoman, the mascot).
Leave the empty plaques, ribbons and scroll paper where those texts were: the red badge plaque, the paper notes scroll,
the LIVE CHAT ribbon, so text can be written on them later.

The two grey (#808080) rectangles of the template must stay flat grey, exactly in place and size, with nothing over
them: no maple leaves, clouds or frame ornaments inside the big one or the small one. Frames may surround them.
Inside the record panel, keep a plain dark area for text (title, goal, a row of icons, one more line).
```

현황: 16:9판(`plate-wide.png`)은 적용했습니다. 4:3판(`plate-retro.png`)만 남았습니다.

### 판정 기준

- 글자·숫자·불꽃·낙관·캐릭터가 하나도 없는가(남으면 오버레이 글자와 겹칩니다).
- 회색 두 칸이 템플릿과 같은 자리·크기이고, 그 안에 장식이 들어오지 않았는가.

---

아래는 오버레이 전체를 한 장으로 생성하던 지난 방식입니다. 세 번째 시안 판정 뒤 중단했고, 기록으로 남깁니다.

## 지난 방식: 오버레이 전체 시안 (중단)

### 템플릿

journal·fancy와 같은 템플릿입니다(`art/`의 템플릿 폴더는 git에 올리지 않습니다).

```
node local/rec-obs/concept-template.mjs art/rec-obs/yokai/templates
```

| 색 | 구역 | 이 테마에서 |
|---|---|---|
| 회색 `#808080` | 게임 칸, 채팅 소스 | 그대로 둡니다 |
| 흰색 | 상단 바, 하단 바, 기록판, 채팅 창 | 구름·용·모란을 새긴 금박 액자와 비단·화지 |
| 연두 `#9fd39a` | 디오라마 | 주인공 초상 칸(캐릭터 선택 화면처럼) |
| 분홍 `#ff4fd8` | 캐릭터 자리 | 패널 가장자리에 걸친 회화 캐릭터 |
| 베이지 `#e8d9b5` | 바탕 | 짙은 남색과 금박 구름 몇 줄 |

### 진행 방식

1. ChatGPT **새 대화**에서 `art/rec-obs/yokai/templates/wide.png`와 `public/_rec-obs/watermark.png`(PlayREC 로고와 마스코트)를 첨부합니다.
2. **공통 문장**에 **시안 1·2·3** 가운데 하나를 이어 붙여 생성합니다. 시안마다 2~3번 생성합니다.
3. 결과를 `art/rec-obs/yokai/concepts/`(templates 폴더가 아닌)에 `play-1.png`, `break-1.png`, `event-1.pn## 바뀐 점 (2026-12-13, 첫 시안 판정 뒤)

첫 시안(`art/rec-obs/yokai/concepts/play-1.png`)은 무라마사보다 "일본 축제 테마 오버레이"에 가까웠습니다. 판정은 [회의록](../../meetings/2026-12-13-rec-obs-yokai-style.md)의 "첫 시안 판정"에 있습니다. 그래서 공통 문장과 시안 문장을 모두 다시 썼습니다.

- **풍경 중심**: 노점 거리 대신 겹겹이 펼쳐지는 달밤의 산·단풍 계곡·폭포·대숲. 요괴와 도깨비불은 유지합니다.
- **회화 렌더링**: 부드러운 그라데이션 채색, 테두리 빛, 바람에 흩날리는 머리카락과 옷자락, 짙은 색과 금박. 귀여운 셀 채색을 금지합니다.
- **흰 스티커 외곽선 없음**: 캐릭터는 그림의 일부처럼 패널 가장자리에 걸쳐 그립니다. 오버레이에 쓸 캐릭터는 나중에 단색 배경의 캐릭터 시트로 따로 생성합니다.
- **UI는 장식을 줄입니다**: 나무 현판과 등롱 줄 대신 검은 옻칠 판, 얇은 금박 테두리, 화지, 붓글씨, 주홍 낙관.
- 진행 칸은 등롱 대신 푸른 도깨비불(혼불) 10개입니다. 혼이 차는 칼의 문법을 빌려 옵니다.

### 바뀐 점 (2026-12-13, 두 번째 시안 판정 뒤)

두 번째 시안(`play-2.png`)도 사용자 판정에서 탈락했습니다. 사용자가 원한 것은 오보로 무라마사·오딘 스피어·드래곤즈 크라운의 그림체(바닐라웨어)와 동양풍이었습니다. 그런데 시안은 풍경이 주인공이고 캐릭터는 가장자리 장식이었으며, 그림체도 흔한 가챠풍 애니였습니다. 그래서 세 번째로 다시 썼습니다.

- **그림체를 구체적으로 풀어 씁니다**: 채도가 높고 부드러운 에어브러시식 그라데이션, 또렷한 실루엣, 머리카락·비단·금속의 윤기 있는 하이라이트. 체형은 조금 과장합니다(어깨 넓은 남자, 굴곡 있는 여자, 크고 표정 있는 눈, 둥글고 부드러운 얼굴). 수놓은 비단과 술, 금장식의 화려한 의상, 리본처럼 크게 흐르는 머리카락과 옷자락. 살아 움직이는 그림책 같은 인상입니다. 프롬프트에는 회사·게임 이름을 넣지 않습니다.
- **캐릭터가 주인공입니다**: 디오라마 칸을 풍경 대신 **주인공 초상 칸**으로 바꿉니다. 액션 게임의 캐릭터 선택 화면처럼 허리 위 초상이 칸을 꽉 채웁니다. 가장자리 캐릭터도 더 크게 그립니다.
- **UI는 그림책 액자처럼**: 금박 액자에 구름·용·모란·파도를 새기고 보석을 박습니다. 채색된 비단과 화지, 리본 배너, 초상 메달리온. 지난번처럼 밋밋한 옻칠 판이 아닙니다.
- **바탕은 최소한으로**: 짙은 남색에 금박 구름 몇 줄. 풍경 묘사는 휴식 화면에만 씁니다.

### 공통 문장

```
Two images are attached.
1) The PlayREC logo. Its mascot is my own character: a small boxy cream-coloured robot whose head is a camera screen
(dark screen, cyan corner brackets, a red recording dot), a red siren light on top, a tiny satellite-dish antenna, orange round side lenses.
2) A 1920x1080 layout template. Keep its layout exactly: same positions and sizes for every block. Paint over it following these colour rules:
- Flat grey (#808080) rectangles: leave them exactly as they are, flat grey, nothing drawn on or over them, no frame around them.
  The big one shows the live game, the small one shows live chat.
- White boxes: UI panels in the same place and size (style below).
- Green block: a character portrait frame (see below), not a landscape.
- Pink ovals: places where a character may appear, overlapping the panel edge. Do not paint pink.
  A character may overlap a panel or bar, but never the big grey rectangle or the small grey rectangle.
- Beige background: plain deep indigo with a few flat bands of gold-leaf cloud. Nothing else: no landscape.

THE MOST IMPORTANT PART, the art style. The characters are the star of this image, painted in the lavish style of a
hand-painted 2D fantasy action game that looks like a living illustrated storybook:
- rich, saturated colour; smooth airbrush-like soft gradients inside crisp, clean silhouettes; very little line art;
- glossy painted highlights on hair, lips, eyes, silk, lacquer and metal; warm glowing light and soft bloom;
- slightly exaggerated, sculpted anatomy: broad heroic men, curvy women, large expressive eyes, soft rounded faces, small noses;
- luxurious ornate costumes: embroidered silk kimono and armour, tassels, cords, gold fittings, layered fabric;
- hair, sleeves and ribbons drawn as big flowing ribbon-like shapes, as if the character were an animated paper puppet;
- an East Asian fairy-tale feeling: feudal Japan with Chinese-style ornament, yokai and gods.
Not modern gacha anime: no thin uniform line art, no flat cel shading, no generic anime faces, no chibi.

UI style: ornate like the menus of that kind of storybook action game. Gilded frames with carved clouds, dragons, peonies
and waves, small jade and coral jewels at the corners, painted silk and washi inlays, ribbon banners, a round gold
portrait medallion. Headings in bold brush calligraphy, vermilion seal stamps. High contrast and readable.

The panels:
- Top bar: a gilded frame holding a painted silk banner. One bold brush title and a vermilion seal-stamp badge "ON AIR".
  No HP, SP or other gauges, no row of icon buttons.
- The upper white box on the right: an ornate status scroll in a gilded frame.
  One big brush title, one short line under it, a small jade tag "EP.12",
  a row of 10 small blue soul flames where 7 burn brightly and 3 are dim, with "7 / 10" beside it,
  a vermilion seal "BEST" with one short line next to it. No paragraphs.
- Green block, the portrait frame: an ornate gilded frame filled edge to edge by a waist-up portrait of the heroine
  (below), like a character select screen; a small ribbon banner at its bottom edge. The portrait is the most detailed
  painting on the screen.
- Chat window: a gilded frame with a small "LIVE CHAT" ribbon banner. Its inside stays plain near-black so white chat
  text is easy to read.
- Bottom bar: a long gilded frame with a small blue soul-flame icon, "PLAY", and a timecode like "01:23:45".
  No stop, pause, rewind or fast-forward buttons.

Characters: new characters of my own, a band of yokai hunters. They must not copy any existing game's character designs.
- The heroine (portrait frame): a young swordswoman, silver-white hair in a high ponytail, a white fox mask on the side of
  her head, a crimson and black embroidered kimono with long flowing sleeves, a glowing katana.
- Top-left, large: a broad-shouldered monk warrior with a huge iron staff, prayer beads, a flowing saffron robe.
- Above the chat window, peeking over its edge: a shrine maiden with paper talismans swirling around her and a small
  paper-lantern yokai at her side.
- Bottom-right, large: the mascot as a travelling swordsman: a straw hat over its camera head, a short haori coat, a katana.
Characters overlap the panel edges, painted with soft edges, no white sticker outline.
Effects: long glowing crescent sword trails, sparks of gold leaf, blue soul flames, falling petals.
Never paint numbers on or near the characters.

Output: a 1920x1080 overlay concept, 16:9, front view of the screen (not a photo of a monitor).
```

### 시안 1: 플레이 화면

```
This is the screen during play, as described. Make the heroine's portrait and the two large characters the focus.
```

### 시안 2: 휴식(BREAK) 화면

```
This is the "on a break" screen. Exception to the colour rules: the big grey game rectangle is covered during a break, so paint it.
Inside the big grey rectangle only: the band resting at a teahouse at night under a huge full moon and red maples:
the heroine sipping tea, the monk eating a big bowl of steaming food painted lusciously, the shrine maiden asleep,
yokai (a paper-lantern yokai, a fox spirit with blue flames, a tanuki) joining in. Keep the faces inside the middle 60% of the width.
Lower left an ornate gilded subtitle box with a short bracketed speaker name; lower right a large waist-up cut-in of the
mascot in its straw hat and haori, raising a cup of tea.
No numbers, no gauges. Keep the small grey chat rectangle flat grey.
```

### 시안 3: 이벤트 순간

```
This is the moment progress goes up by one.
Exception to the colour rules: a thin black strip, 72 pixels tall, runs along the very top edge inside the big grey rectangle.
Inside the strip only: one long glowing crescent sword trail with gold sparks, and one bold brush line "CLEAR +1".
The rest of the big grey rectangle stays flat grey. Nothing else goes inside it.
On the status scroll, the eighth soul flame flares up blue. In the portrait frame the heroine finishes a slash,
her sleeves and ponytail whipping round, petals bursting.
```

### 판정 기준

- 캐릭터가 화면의 주인공인가. 그림체가 화려한 그림책 액션 게임풍(채도 높은 부드러운 그라데이션, 윤기, 과장된 체형, 화려한 의상, 리본처럼 흐르는 머리카락)인가. 가챠풍 애니가 아닌가.
- 동양풍(일본 + 중국풍 장식, 요괴와 신)으로 읽히는가.
- 게임 칸과 채팅 소스가 회색 그대로이고, 스티커와 이펙트가 그 안으로 들어가지 않는가.
- 채팅 창 안쪽이 충분히 어두운가.
- 그림에 숫자와 HP·SP 막대가 없는가.
- 캐릭터에 흰 스티커 외곽선이 없는가.
- 특정 게임 캐릭터(특히 레퍼런스 게임의 주인공들)를 닮지 않았는가.
