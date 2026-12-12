# journal 테마 에셋 생성 요청서 (ChatGPT 이미지 생성)

journal 오버레이는 고른 콘셉트 시안(`art/rec-obs/journal/concepts/a-3.png`, `b-3.png`, `c-3.png`)에서 잘라 낸 **임시 그림**으로 돌아가고 있습니다. 이 문서는 그 그림을 한 장씩 다시 생성해 정식본으로 바꾸기 위한 목록입니다. 배경은 [REC-OBS Remastered 방향](../../meetings/2026-12-11-rec-obs-remastered.md)에 있고, 에셋 목록의 원본은 `public/_rec-obs/styles/journal/assets/manifest.json`입니다.

## 지금 상태

- `node local/rec-obs/journal-art.mjs`가 시안에서 사각형을 잘라 `public/_rec-obs/styles/journal/assets/`에 넣습니다. 스티커는 흰 외곽선 바깥을 지웁니다.
- 매니페스트의 `status`가 `placeholder`이면 임시본, `final`이면 정식본, `missing`이면 파일이 없는 것입니다. 파일이 없으면 CSS 그림으로 대신하거나 숨깁니다.
- 시안 해상도(1672×941)를 1920×1080으로 늘려 쓰므로 약간 흐립니다. 정식본은 아래 크기 이상으로 생성합니다.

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
| `ground.png` | 게임 칸 바깥 돌바닥 | 256×256 이음매 없는 타일 | 불투명 |

## 생성 방법

1. 시안을 만든 ChatGPT 대화에서 이어서 생성합니다. 화풍을 맞추기 위해 `a-3.png`를 첨부합니다.
2. 스티커는 한 장에 4개를 함께 생성합니다. "white background, each character as a separate die-cut sticker with a thick white outline, evenly spaced, no overlap"을 넣습니다.
3. 휴식 장면은 두 장으로 나눠 생성합니다. `break-scene.png`는 "without the dialogue box, without the large cut-in character"를 넣은 배경이고, `break-cutin.png`는 스티커와 같은 방식의 컷인입니다. 오버레이가 화면비마다 배경은 가운데 기준으로 자르고 컷인은 대화 상자 오른쪽 아래에 따로 놓습니다. 컷인 파일이 있어야 이 배치로 바뀌고, 없으면 지금 임시본처럼 한 장 그림을 오른쪽 아래 기준으로 씁니다.
4. 아이템과 버튼은 한 장에 격자로 생성합니다.
5. 결과를 `art/rec-obs/journal/`에 저장하고, 잘라낼 사각형을 `local/rec-obs/journal-art.mjs`에 적은 뒤 다시 실행합니다. 정식본이 되면 매니페스트의 `status`를 `final`로 바꿉니다.

이미지 안에 한글을 넣지 않습니다. 글자는 HTML과 갈무리 글꼴로 그립니다. 특정 게임의 캐릭터·몬스터·지명처럼 보이는 것이 나오면 다시 생성합니다.
