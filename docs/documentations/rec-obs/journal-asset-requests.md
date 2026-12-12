# journal 테마 에셋 생성 요청서 (ChatGPT 이미지 생성)

journal 오버레이는 고른 콘셉트 시안(`art/rec-obs/journal/concepts/a-3.png`, `b-3.png`, `c-3.png`)에서 잘라 낸 **임시 그림**으로 돌아가고 있습니다. 이 문서는 그 그림을 한 장씩 다시 생성해 정식본으로 바꾸기 위한 목록입니다. 배경은 [REC-OBS Remastered 방향](../../meetings/2026-12-11-rec-obs-remastered.md)에 있고, 에셋 목록의 원본은 `public/_rec-obs/styles/journal/assets/manifest.json`입니다.

## 지금 상태

- `node local/rec-obs/journal-art.mjs`가 시안에서 사각형을 잘라 `public/_rec-obs/styles/journal/assets/`에 넣습니다. 스티커는 흰 외곽선 바깥을 지웁니다.
- 매니페스트의 `status`가 `placeholder`이면 임시본, `final`이면 정식본, `missing`이면 파일이 없는 것입니다. 파일이 없으면 CSS 그림으로 대신하거나 숨깁니다.
- 시안 해상도(1672×941)를 1920×1080으로 늘려 쓰므로 약간 흐립니다. 정식본은 아래 크기 이상으로 생성합니다.

## 정식본 반영 (2026-12-12)

| 원본 | 잘라 낸 그림 |
|---|---|
| `concepts/sticker_set.png` (스티커 5개 시트) | 마법사 마스코트 → `sticker-wizard.png`, 기사 마스코트 → `sticker-knight.png`, 사제 마스코트 → `sticker-priest.png`, 고글 모험가 위쪽 절반 → `sticker-peek.png`, 보라 머리 마법사 소녀 → `break-cutin.png` |
| `concepts/break-scene.png` (대화 상자·컷인 없는 휴식 시안) | 게임 칸 안쪽 1112×625 → `break-scene.png` |

- 시트는 배경(253~254)과 흰 외곽선(255)의 색이 거의 같다. 그래서 스크립트는 외곽선 바깥의 얇은 회색 테두리에서 배경 채우기를 멈추는 `sheet` 방식으로 자른다.
- 휴식 시안은 전체 화면이라 게임 칸 모서리에 스티커가 걸쳐 있다. 스티커를 피해 안쪽만 잘랐고, 1920×1080에서 약 1.3~1.5배로 늘어난다.
- 컷인은 사제 대신 마법사 소녀로 했다. 손을 흔드는 자세이고, 하단 바의 사제 스티커와 같은 캐릭터가 한 화면에 두 번 나오지 않는다.
- 남은 임시본은 `scene-town.png`, `scene-levelup.png`, 아이템 4개, 버튼 5개, `emblem.png`이다. 게임 칸 바깥 바닥은 사용자 요청으로 단색 검정이 되어 `ground.png`는 만들지 않는다.

## 다시 생성할 그림

| 파일 | 내용 | 화면 크기(16:9) | 배경 |
|---|---|---|---|
| `sticker-wizard.png` | 마법사 모자·지팡이 마스코트, 손 흔들기 | 161×120 | 투명, 흰 외곽선 |
| `sticker-priest.png` | 금발 가발·사제 모자 마스코트, 컨트롤러 | 156×128 | 투명, 흰 외곽선 |
| `sticker-knight.png` | 기사 투구·망토 마스코트, 점프 | 122×128 | 투명, 흰 외곽선 |
| `sticker-peek.png` | 고글 모험가가 아래에서 빼꼼 | 198×87, 아래쪽은 잘린 모양 | 투명, 흰 외곽선 |
| `scene-town.png` | 낮 마을 모퉁이, 기사 마스코트와 마법사 모험가, 간판 | 360×230 이상, 가운데가 중요 | 불투명 |
| `scene-levelup.png` | 같은 장면, 기사 마스코트 주위에 금빛 고리와 `!` | 위와 같음 | 불투명 |
| `break-scene.png` | 저녁 마을, 벤치의 사제 마스코트와 상인 모험가. **컷인은 빼고** 배경만 | 1900×936 이상. 가운데 기준으로 잘리므로 인물은 가운데 60% 안에 | 불투명, **대화 상자 없이** |
| `break-cutin.png` | 손 흔드는 사제 마스코트 컷인(허리 위) | 16:9는 480×740, 4:3은 600×674 안에 맞춤. 아래쪽은 잘린 모양 | 투명, 흰 외곽선 |
| `item-best.png` 외 3개 | 금색 카드, 물약, 두루마리, 보석 아이템 칸 | 68×56 | 칸 테두리 포함 |
| `button-*.png` 5개 | 사람, 가방, 칼, 지도, 톱니 캡슐 버튼 | 52×34 | 캡슐 포함 |
| `emblem.png` | 칼 문양 원형 엠블럼 | 40×40 | 투명 |

## 캐릭터 스프라이트

하단 바 왼쪽 위의 캐릭터 애니메이션은 공용 카탈로그 `public/_rec-obs/sprites/catalog.json`에서 고릅니다. 지금은 `pipa-girl`(비파 소녀, 16프레임·120ms)과 `angelic-buster`(엔젤릭버스터, 16프레임·140ms), `blue-hair-dancer`(파란 머리 댄서, 5×2 시트 10프레임·120ms), `blue-hair-turn`(파란 머리 회전, 5×2 시트 10프레임·150ms), `naya-hat-dance`(나야 햇 댄스, GIF 18프레임·100ms)가 있습니다. 엔젤릭버스터는 메이플스토리 캐릭터라 본인 방송에서만 쓰고, 판매·배포하는 테마에는 넣지 않습니다(카탈로그의 `note`).

- 투명 배경 GIF로 만듭니다. 대기 동작 하나를 끊김 없이 반복하고, 8~16프레임, 프레임당 100~150ms면 충분합니다. 화면에는 높이 144px(4:3은 112px)로 그립니다.
- `node local/rec-obs/sprite-strip.mjs <파일.gif> --id <id> --name "<이름>"`이 프레임을 가로로 이어 붙여 `<id>.png`를 쓰고, 카탈로그에 프레임 수·간격·크기를 적습니다.
- 투명 PNG 스프라이트 시트도 됩니다. `--grid <열>x<행> --frame-ms <ms>`를 붙이면 칸마다 어긋난 캐릭터 위치를 맞춘 뒤 같은 방식으로 등록합니다.

## 생성 방법

1. 시안을 만든 ChatGPT 대화에서 이어서 생성합니다. 화풍을 맞추기 위해 `a-3.png`를 첨부합니다.
2. 스티커는 한 장에 4개를 함께 생성합니다. "white background, each character as a separate die-cut sticker with a thick white outline, evenly spaced, no overlap"을 넣습니다.
3. 휴식 장면은 두 장으로 나눠 생성합니다. `break-scene.png`는 "without the dialogue box, without the large cut-in character"를 넣은 배경이고, `break-cutin.png`는 스티커와 같은 방식의 컷인입니다. 오버레이가 화면비마다 배경은 가운데 기준으로 자르고 컷인은 대화 상자 오른쪽 아래에 따로 놓습니다. 컷인 파일이 있어야 이 배치로 바뀌고, 없으면 지금 임시본처럼 한 장 그림을 오른쪽 아래 기준으로 씁니다.
4. 아이템과 버튼은 한 장에 격자로 생성합니다.
5. 결과를 `art/rec-obs/journal/`에 저장하고, 잘라낼 사각형을 `local/rec-obs/journal-art.mjs`에 적은 뒤 다시 실행합니다. 정식본이 되면 매니페스트의 `status`를 `final`로 바꿉니다.

이미지 안에 한글을 넣지 않습니다. 글자는 HTML과 갈무리 글꼴로 그립니다. 특정 게임의 캐릭터·몬스터·지명처럼 보이는 것이 나오면 다시 생성합니다.
