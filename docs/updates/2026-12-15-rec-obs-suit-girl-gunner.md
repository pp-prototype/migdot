# REC-OBS 캐릭터 추가: 슈트 소녀 건너

- **날짜** 2026-12-15
- **관련** [REC-OBS 안내](../documentations/rec-obs/overview.md)

## 바뀐 점

- 내장 캐릭터 목록에 **슈트 소녀 건너**(`suit-girl-gunner`)를 넣었습니다. 걸어 들어와 총을 겨누고 쏜 뒤 멈추는 10칸 시트를, 역순으로 되감아 18프레임(110ms) 반복 동작으로 만들었습니다.
- `sprite-strip.mjs`에 `--pingpong` 옵션을 더했습니다. 정방향 뒤에 역순 프레임을 붙이고, 양 끝 프레임은 겹치지 않게 한 번씩만 넣습니다.
- 원본 시트(`art/rec-obs/journal/concepts/suit_girl_gunner.png`)는 회색 배경이어서, 칸 테두리에서 밝은 무채색 영역을 채워 지우고 몸 주변의 푸른 빛 번짐을 몇 px 더 걷어낸 `suit_girl_gunner_cut.png`를 입력으로 썼습니다. 다리 옆에 옅은 빛 번짐이 조금 남아 있습니다.
- 닌텐도 캐릭터와 닮은 그림이라 개인 방송에만 쓰고, 판매·공유하는 테마에는 넣지 않습니다(`catalog.json`의 note).

## 확인

- `npm run check`, `node --test local/rec-obs/rec-obs.test.mjs` 통과.
- 만든 스트립을 어두운 배경에 합성해 18프레임 순서와 배경 제거 결과를 눈으로 확인.
