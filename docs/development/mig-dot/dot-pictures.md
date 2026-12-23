# 오늘의 점 그림 제작 기준

[사용 안내의 오늘의 점](../../documentations/mig-dot/getting-started.md)에서 매달 모으는 그림을 만드는 기준입니다. 규칙과 결정 배경은 [회의록](../../meetings/2026-12-22-daily-dots.md)에 있습니다.

## 그림이 쓰이는 방식

- 그림 한 장을 6 × 6 격자로 나눠 보여 줍니다. 파일을 잘라 둘 필요는 없습니다.
- 그림이 그려진 30칸이 조각입니다. 기록할 때마다 무작위 칸에 한 조각씩 들어오고, 한 달 30번 이용이면 완성됩니다.
- 빈 6칸은 처음부터 채워 둡니다.
- 아직 받지 않은 조각은 그림의 모양을 따라 어두운 그림자로 보입니다.
- 어두운 카드(`#15130f` 근처) 위에 300px 크기로 놓입니다. 지난달 그림 띠에는 60px 썸네일로 들어갑니다.

## 제한 조건

1. **정지 그림 한 장**입니다. 애니메이션은 쓰지 않습니다.
2. **정사각형 PNG**이고, 배경은 **완전히 투명**해야 합니다(알파 채널).
3. **크기는 384 × 384px을 권장**합니다. 6의 배수여야 칸 경계가 픽셀 사이에 걸리지 않습니다.
   - 도트 그림이면 48 × 48 도트를 8배로 키우면 칸 하나가 8 × 8 도트로 딱 떨어집니다.
4. **36칸 중 정확히 30칸에 그림**이 있어야 합니다.
   - 나머지 6칸은 픽셀 하나 없이 비웁니다.
   - **네 모서리 칸은 반드시 비웁니다.** 남은 빈 칸 2개는 가장자리 어디든 됩니다.
   - 주인공을 가운데 두고 모서리 쪽으로 팔다리, 옷자락, 소품이 뻗는 둥근 구도가 맞습니다.
5. **그림 칸마다 칸 면적의 15% 이상**이 그려져 있어야 합니다. 조각 하나하나가 받았을 때 무엇인지 보이는 보상이어야 합니다. 가장자리에 픽셀 몇 개만 걸친 칸이 없게 합니다.
6. **주인공은 하나**입니다. 얼굴처럼 알아보는 부분이 여러 칸에 걸칠 만큼 크게 그립니다. 그래야 무작위로 몇 조각만 모여도 무슨 그림인지 짐작됩니다.
7. **배경, 바닥 그림자, 테두리, 글자, 서명, 워터마크를 넣지 않습니다.** 배경이 있으면 빈 칸이 생기지 않고 그림자 모양도 사각형이 됩니다.
8. **어두운 배경에서 읽히게** 그립니다. 외곽선이나 밝은 면으로 형태를 분명히 하고, 아주 어두운 큰 면은 피합니다.

## 프롬프트에 넣을 문장

이미지 생성기에 주제와 함께 붙여 넣습니다. `[SUBJECT]`를 바꿉니다.

```text
Pixel art of [SUBJECT], one main character, centered, full body, still image.
Square canvas, 48x48 pixel grid scaled up 8x to 384x384, crisp pixel edges, no blur.
Fully transparent background (PNG with alpha): no background, no floor shadow, no frame, no text, no signature, no watermark.
Composition for a 6x6 grid: the subject fills the middle so that 30 of the 36 cells contain part of the drawing.
The four corner cells and two more edge cells stay completely empty.
Every cell that has drawing should show a recognizable part of the subject, at least 15% of the cell, never just a few stray pixels.
Draw the face large enough to span several cells.
Bright, readable colors with a clear outline, so the shape reads on a very dark background.
```

한국어 생성기용:

```text
[주제]를 그린 도트 그림, 주인공 하나, 가운데 배치, 전신, 정지 그림.
정사각형 캔버스, 48x48 도트를 8배 키운 384x384, 선명한 픽셀 경계, 흐림 없음.
완전히 투명한 배경(알파 있는 PNG): 배경, 바닥 그림자, 테두리, 글자, 서명, 워터마크 없음.
6x6 격자에 맞춘 구도: 36칸 중 30칸에 그림이 걸치도록 가운데를 채움.
네 모서리 칸과 가장자리 칸 2개는 완전히 비움.
그림이 있는 칸은 모두 주인공의 알아볼 만한 부분을 칸 면적의 15% 이상 담고, 픽셀 몇 개만 걸친 칸은 없음.
얼굴은 여러 칸에 걸칠 만큼 크게.
어두운 배경에서도 형태가 보이도록 밝고 분명한 색과 외곽선.
```

생성기는 격자를 정확히 지키지 못하는 일이 많습니다. 만든 뒤에는 반드시 아래 검사를 돌립니다. 칸 수가 맞지 않으면 그림을 조금 줄이거나 옮겨서(캔버스 여백 조정) 맞춥니다.

## 검사하고 등록하기

1. 파일을 `src/shared/dots/art/<그림 id>.png`로 둡니다.
2. 검사를 돌립니다. 결과는 세 가지로 나옵니다.
   - **격자 숫자:** 칸마다 그림이 차지한 비율(%)입니다. `.`은 빈 칸입니다.
   - **주의와 문제:** 주의는 고치면 좋은 것, 문제는 등록하면 안 되는 것입니다.
   - **`pieces` 목록**

   ```sh
   npm run dots:picture -- src/shared/dots/art/<그림 id>.png
   ```

3. 문제가 없으면 `src/shared/dots/pictures.ts`에 `{ id, title, from, grid: 6, pieces }`를 더합니다. `from`은 이 그림을 쓰기 시작할 달(`2027-01`)입니다.
4. `src/shared/dots/art.ts`에 이미지를 연결합니다.
5. `npx playwright test tests/daily-dots.spec.ts`로 30조각인지 확인합니다.

그림은 `from` 달부터 다음 그림의 `from` 달 전까지 쓰입니다(`pictureFor`). 새 그림은 앞으로 올 달로 넣습니다. 지난달 띠에 남은 그림은 바뀌지 않습니다. 새 그림이 없는 달은 마지막 그림이 이어집니다.

지난 달의 `from`을 고치면 그달에 모은 조각이 다른 그림 위에 보이게 됩니다. 이미 지난 달은 고치지 않습니다.

## 지금 그림

| id | 제목 | 시작 달 | 크기 | 비고 |
|---|---|---|---|---|
| `snow-lute` | 눈꽃 연주자 | 2026-01 | 313 × 313 | 개발자 제공 예시. 기준 이전 그림이라 크기가 6의 배수가 아니고, 그림이 적은 조각이 4개 있습니다. |
