# 익스큐셔너 집행 창

- 변경일 2026-12-04 (Asia/Seoul)
- 대상 익스큐셔너
- 기록 브랜치 `feature/executioner-watch`

## 변경 사항

과업이나 실행 단위를 시작하면 Document Picture-in-Picture 집행 창(320×220)이 열린다. 창에는 과업 이름, 진행 중인 실행 단위, 집행 시간, 멈춤·완료 버튼과 움직이는 집행관이 있다. 집행관의 동작은 달리기·점프·도장 닦기·입김·째려보기·명부 확인·허공 도장이며, 25분과 50분을 넘기면 더 분주해진다. 체험 모드와 실제 저장 모드가 같은 창을 쓴다.

새 스프라이트 10장(`run-1~4`, `polish-1~2`, `breathe`, `glare`, `ledger-1~2`)을 `public/executioner/`에 추가했다. 원본 시트는 `src/modules/execution-tracker/executioner_watch_*.png`, 정리 스크립트는 `scripts/executioner-watch-sprites.mjs`다.

메인 탭이 가려지면 Chrome이 그 탭의 타이머를 늦추므로, 시계와 동작은 집행 창 자체의 타이머로 돌린다.

## 검증 결과

`tests/executioner-watch.spec.ts` 16개와 `tests/execution-cloud.spec.ts`의 집행 창 테스트 2개를 포함해 관련 테스트 24개를 통과했다. 테스트는 PiP를 같은 출처의 팝업으로 바꿔 확인하며, 저장 실패 시 창 유지, 직접 닫은 뒤 다시 열기, 새로고침 뒤 자동으로 열리지 않음, 메인 타이머를 멈춘 상태에서도 창 시계가 흐름, 움직임 줄이기, 미지원 브라우저를 다룬다. 320×220 창과 1440px·400px 과업 카드를 스크린샷으로 확인했다.

실제 Chrome에서 창이 다른 앱 위에 뜨는지, 메인 창을 6분 이상 내려 두어도 움직이는지는 사용자 확인이 남아 있다.
