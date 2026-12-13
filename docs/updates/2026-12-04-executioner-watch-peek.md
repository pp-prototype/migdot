# 익스큐셔너 집행 창 돋보기 감시

- 변경일 2026-12-04 (Asia/Seoul)
- 대상 익스큐셔너
- 기록 브랜치 `feature/executioner-overrun`
- 관련 문서: [설계](../meetings/2026-12-04-executioner-watch-peek-design.md) · [구현 계획](../meetings/2026-12-04-executioner-watch-peek-plan.md)

## 변경 사항

집행 창을 열거나 마지막으로 진정시킨 뒤 30분(`PEEK_AFTER_MS`)이 지나면 집행관이 평소 동작을 멈추고 돋보기로 기웃거린다. 터치할 때까지 계속하며, 집행관을 클릭하거나 키보드로 「집행관 진정시키기」를 누르면 돋보기를 내리고 끄덕인 뒤 평소 동작으로 돌아간다. 완료 도장과 「아직 집행 중인가?」가 감시보다 먼저 보인다. 움직임 줄이기 설정에서는 정지 컷 하나로 감시한다.

마우스를 올렸을 때 나타나는 제목·버튼 오버레이가 집행관 클릭을 가로채지 않도록 오버레이 영역은 클릭을 통과시키고 버튼만 받게 했다.

그림은 사용자가 생성한 시트 `src/modules/execution-tracker/executioner_watch_peek.png`(7프레임)를 `scripts/executioner-watch-sprites.mjs`로 54×63·기존 16색에 맞춰 정리했다(`public/executioner/peek-raise·left·center·right·glint·lower.png`, `calm-nod.png`). 원본의 「!」 효과선은 정리 과정에서 대부분 지워졌다. 격자에 뭉개진 `peek-glint`의 반짝임은 스크립트의 보정 단계(`touchUps`)에서 다시 그렸다: 떨어진 노란 점을 지우고, 렌즈 테 오른쪽 위에 크림·금색 십자 반짝임과 두 눈의 하이라이트를 찍는다. 스크립트를 다시 돌려도 같은 결과가 나온다. 빠진 그림이 생기면 `WatchStage.tsx`의 대체 표시(`glare`, `ledger-2`)가 쓰인다.

## 검증 결과

`tests/executioner-watch.spec.ts`에 단위 테스트 1개와 집행 창 테스트 8개(29분/30분 경계, 감시 유지, 진정 뒤 재감시, 키보드, 오버레이 너머 클릭, 넘침 확인 우선, 과업 변경 시 초기화, 움직임 줄이기)를 추가했다. `tests/executioner-watch.spec.ts`와 `tests/execution-cloud.spec.ts` 39개를 통과했다. 220×170 창에서 기웃거리기(왼쪽·오른쪽)·번뜩임·진정 프레임과 키보드 포커스를 스크린샷으로 확인했고, 새 프레임을 기존 포즈와 한 줄로 놓아 발 높이와 색을 비교했다.
