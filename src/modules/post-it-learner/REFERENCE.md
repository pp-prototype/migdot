# 최소 이식 출처와 경계

- 원본: `/Users/migdracios/overmind/apps/post-it-learner`
- 기준 커밋: `f304de0` (참조 및 이식 시 원본 작업 트리 변경 없음)
- 기본 표지 일러스트: 원본 `public/images/design.svg`(사진을 고르지 않은 주제의 표지)
- 상세 다이얼로그: 원본 Dialog의 네이티브 dialog 및 포커스 복원 방식을 참고

원본 루트 엔트리, 전역 CSS, Supabase 클라이언트, 저장 훅, 저장소 클래스, SQL, 실제 환경 변수는 가져오지 않았다. 원본 계정이나 localStorage에 자동 접근하거나 이관하지 않는다.

## 2026-12-23 정리 (로드맵 R2)

원본에서 옮겨 온 예시 화면(`PreviewLearner`, `board-layout.ts`, 공부 예시 데이터와 `react`·`english` 일러스트)은 지웠다. 로컬 미리보기는 이제 실제 화면에 `sample-data.ts`의 예시 기록(게임 실패 기록, 책 구절, 게임 성장, 내려놓은 주제)을 넣어 보여 준다. 예시 표지 `run`·`walden`·`farm`·`guitar.svg`는 원본 일러스트의 화풍을 레퍼런스로 새로 그렸다. 근거: [R2 회의록](../../../docs/meetings/2026-12-23-post-it-learner-r2-states.md)
