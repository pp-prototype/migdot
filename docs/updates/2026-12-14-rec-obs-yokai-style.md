# REC-OBS 새 스타일: 월하 요괴담

- **날짜** 2026-12-14
- **관련** [회의록](../meetings/2026-12-13-rec-obs-yokai-style.md), [REC-OBS 안내](../documentations/rec-obs/overview.md), [그림 프롬프트](../documentations/rec-obs/yokai-concept-prompts.md)

## 바뀐 점

- REC-OBS 오버레이 스타일이 8종이 됐습니다. 새 스타일 **월하 요괴담**(`yokai`)은 손그림 2D 동양풍 액션 게임의 단순한 UI 문법을 따릅니다.
  - 검은 옻칠 패널, 얇은 금박 테두리와 모서리 장식, 남색 밤하늘.
  - 굵은 명조 제목(나눔명조 ExtraBold, 영문·숫자는 시포리 명조), 본문은 고운바탕 Bold.
  - 진행은 푸른 혼불, 최고 기록은 주홍 낙관, 방송 상태는 낙관 모양 배지.
  - 진행이 오르면 붓 검격이 지나는 `CLEAR +1`, 상단 바 검격, 초상 창의 데미지 수치(`베기 N`, 목표에서 `필살`).
  - 휴식 화면은 큰 달이 뜬 산과 금박 구름, 대화 상자.
- 채팅 CSS는 처음부터 고대비입니다(거의 검정인 화면, 흰 굵은 글자, 금색 이름).
- 캐릭터 그림을 넣었습니다: 상단 바의 승병, 채팅 창 위의 무녀, 하단 바의 마스코트 무사, 초상 창의 여우 가면 검사, 휴식 화면의 달밤 찻집.
  - 초록 배경 시트를 `node local/rec-obs/yokai-art.mjs`가 지우고 줄입니다.
  - 그림이 없거나 깨지면 CSS 화면으로 돌아갑니다. 휴식 컷인은 아직 없습니다.

- 16:9 패널을 사용자가 그린 시안의 배경판으로 바꿨습니다. 금박 구름 액자, 단풍, 달밤 풍경, 두루마리, 리본 위에 글자를 씁니다. 4:3은 배경판이 생길 때까지 CSS 패널을 씁니다.

## 처음 쓰기 전에

Supabase SQL Editor에서 `supabase/migrations/202612140001_rec_obs_yokai_styles.sql`을 실행해야 이 스타일을 저장할 수 있습니다. 실행하지 않고 저장하면 MIG DOT이 이 파일을 실행하라고 안내합니다.

## 확인

- `npm run check`, `npm run test:rec-obs` 통과.
- Playwright `tests/rec-obs-yokai.spec.ts`(새로 추가)와 기존 REC-OBS 테스트 모두 43개 통과.
- 16:9·4:3의 플레이, CLEAR, BREAK 화면과 채팅 흉내를 스크린샷으로 확인.
