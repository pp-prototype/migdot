# 갈래 그림 제작 요청서

갈피의 네 갈래(맛갈피 · 볼갈피 · 놀갈피 · 쉼갈피)를 나타내는 그림의 제작 기준이다. 새 갈래를 더하거나 그림을 바꿀 때, 사람이 그리든 이미지 도구로 만들든 이 문서를 따른다.

- 파일: `src/modules/galpi/assets/<갈래>_1.webp` (`mat`, `bol`, `nol`, `swim`). 원본은 같은 이름의 `.png`(1254px, 투명 배경)이고, 앱은 그림 둘레를 정사각형으로 잘라 256px로 줄인 WebP(장당 약 15KB)를 쓴다. 이전 SVG(`<갈래>.svg`)는 되돌릴 때를 위해 남겨 두었다
- 연결: `src/modules/galpi/kind-icons.ts`의 `KIND_ICON`
- 쓰이는 곳: 지도 마커(약 36px), 갈피 카드에서 사진이 없을 때의 대체 그림, 검색 결과, 코스의 들를 곳, 갈래 고르기(20px)

## 1. 왜 그림인가

갈피의 화면은 조용한 무채색이고 강조색은 빨간 책갈피 리본 하나뿐이다. 색이 들어가는 곳은 이 갈래 그림과 사진뿐이다. 그래서 그림은 지도 위에서 한눈에 갈래를 구별하게 해 주는 유일한 색 덩어리다. 네 장을 나란히 놓았을 때 한 사람이 같은 날 그린 것처럼 보여야 한다.

## 2. 세트 규칙

| 항목 | 기준 |
|---|---|
| 캔버스 | 48 × 48, 여백 약 3px. 배경 없음(투명) |
| 시점 | 정면 또는 아주 약한 3/4. 원근과 소실점은 쓰지 않는다 |
| 외곽선 | 먹색 `#221f1b`, 굵기 2(작은 부품 1.2–1.6), 끝과 모서리는 둥글게 |
| 채색 | 평면 채색. 그라디언트, 광택, 그림자 효과는 쓰지 않는다. 밝은 면은 같은 색의 한 단계 밝은 선 한 줄로 표현한다 |
| 주인공 | 물건 하나. 사람은 실루엣으로만, 글자는 넣지 않는다 |
| 읽힘 | 20px에서 실루엣만으로 무엇인지 알아볼 것. 세부는 36px 이상에서만 보여도 된다 |
| 형식 | SVG(`viewBox="0 0 48 48"`), 2KB 이하. 비트맵으로 만들면 512 × 512 PNG/WebP, 투명 배경 |

### 공용 팔레트

| 이름 | 값 | 쓰임 |
|---|---|---|
| 먹 | `#221f1b` | 외곽선, 가장 어두운 면 |
| 종이 | `#fffdf9` | 흰 면(그릇, 베개, 버튼) |
| 빨강 | `#d8432b` · `#c2412d` | 맛갈피의 주색, 무대 막 |
| 남색 · 파랑 | `#1f2a44` · `#2f5aa8` | 볼갈피의 주색 |
| 초록 | `#2e7d55` · `#5ea883` | 놀갈피의 주색 |
| 보라 | `#6a4c93` · `#8d72b8` | 쉼갈피의 주색 |
| 금색 | `#f3c64a` | 작은 빛(별, 달, 버튼) |
| 나무 | `#8a5a32` · `#a87346` | 젓가락, 무대 바닥, 침대 |
| 회색 | `#b3aa9d` | 김, 잠 기호 같은 보조 선 |

갈래마다 **주색 하나**가 그림 면적의 절반 가까이를 차지해 지도에서 색으로도 구별된다. 다른 갈래의 주색은 작은 포인트로만 쓴다.

## 3. 갈래별 요청

| 갈래 | 뜻 | 대상 | 주색 | 꼭 보일 것 |
|---|---|---|---|---|
| 맛갈피 `mat` | 먹고 마시는 곳 | 짬뽕 한 그릇과 젓가락 | 빨강 | 국물 위 면발 곡선, 피어오르는 김 두 줄 |
| 볼갈피 `bol` | 보러 가는 곳 | 불 켜진 작은 무대와 공연자 실루엣 | 남색·파랑 | 위의 빨간 막 주름, 가운데 빛 기둥 |
| 놀갈피 `nol` | 놀고 즐기는 곳 | 게임 패드 | 초록 | 십자 버튼과 색 버튼 네 개 |
| 쉼갈피 `swim` | 쉬어 가는 곳(휴식, 숙소) | 이불을 덮은 침대와 초승달 | 보라 | 머리판, 베개, 이불의 접힌 끝, 잠 기호 |

## 4. 이미지 도구용 프롬프트

비트맵으로 만들 때는 네 장을 **같은 대화(같은 시드)**에서 차례로 만든다. 공통 문장 뒤에 갈래 문장을 붙인다.

공통:

> Flat vector icon on a transparent background, 48 by 48 grid, a single object centered with small margins. Thick rounded dark-ink outline (#221f1b), flat fills only, no gradients, no gloss, no drop shadow, no text. Front view, no perspective. Warm, slightly playful Korean editorial illustration style. Palette: ink #221f1b, paper #fffdf9, gold #f3c64a, wood #8a5a32, plus one main color given below. Must read clearly at 20 pixels.

- 맛갈피: `A bowl of Korean jjamppong seen from the front, red broth (#d8432b) with curly noodles, a mussel and a little green onion, two wooden chopsticks resting on the rim, two short wisps of steam.`
- 볼갈피: `A small lit theatre stage, deep navy frame (#1f2a44), blue side curtains (#2f5aa8), scalloped red valance on top, a warm spotlight cone falling on a dark performer silhouette, wooden stage floor, one tiny gold star.`
- 놀갈피: `A rounded game controller in green (#2e7d55) with a white cross pad on the left, four round buttons on the right in gold, red, blue and white, a short cable rising from the top.`
- 쉼갈피: `A cozy made bed seen from the side, wooden headboard and frame, a white pillow, a plum blanket (#6a4c93) with a folded white edge over a sleeping shape, a gold crescent moon and two small grey "z" marks above.`

받은 그림은 다음을 확인한 뒤 넣는다.

1. 네 장을 20px, 36px로 줄여 나란히 놓고 갈래가 구별되는지
2. 배경이 투명한지, 외곽선 굵기가 네 장에서 같은지
3. 파일 이름을 `<갈래>.webp`로 바꾸고 `kind-icons.ts`의 import만 바꾼다(다른 코드는 그대로)

## 5. 기록

- 2026-12-07: 맛·볼·놀을 이 기준으로 점검했다. 세 장 모두 규칙을 지키고 있어서 그대로 둔다. 쉼갈피(`swim.svg`)를 같은 기준으로 새로 그렸다.
- 2026-12-07: 버전 1(`<갈래>_1.png`)로 바꿨다. 이미지 도구로 만든 네 장으로, 짬뽕 그릇, 불 켜진 무대, 게임 패드, 달 아래 침대다. 투명 배경을 확인했고, 1440px·400px 화면의 지도 마커와 갈래 고르기에서 네 갈래가 구별되는 것을 확인했다.
