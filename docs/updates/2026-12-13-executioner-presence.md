# 익스큐셔너: 감시받는 동안만 흐르는 집행 시간

- 변경일 2026-12-13 (Asia/Seoul)
- 대상 익스큐셔너
- 기록 브랜치 `feature/executioner-presence`
- 설계 [회의록](../meetings/2026-12-13-executioner-presence.md)

## 바뀐 점

- 집행 창(PiP)을 닫으면 집행 시간이 멈춘다. 과업은 집중 대상으로 남고, ‘집행 창 열기’로 다시 열면 이어서 흐른다.
- ‘자리 비움 감지 켜기’(Idle Detection API, Chrome·Edge)로 권한을 주면, 3분 무입력이나 화면 잠금을 자리 비움으로 보고 입력이 끊긴 시각부터 시간을 뺀다.
- 자리를 비운 동안 집행관이 돋보기를 들고 창 안을 튀어 다니며 찾는다(크게, 흔들리며, 붉은 테두리). 컴퓨터를 쓰는 동안에는 돋보기 감시가 나오지 않고, 돌아오면 스스로 진정한다. 감지가 꺼져 있으면 기존 30분 규칙을 쓴다.
- 집행 창은 45초마다 하트비트를 보낸다. 창이 소리 없이 꺼진 세션은 마지막 하트비트까지만 기록한다.
- PiP가 없는 브라우저(Safari, Firefox, 모바일)에서는 같은 집행 창이 페이지 구석에 뜨고, 탭이 화면에 보이는 동안만 시간이 흐른다.

## 서버

`supabase/migrations/202612130001_execution_presence.sql`

- `execution_tasks`에 `last_seen_at`, `held_step_id` 열 추가
- 새 RPC `mark_execution_presence(task_id, present, since)`: 시계 멈춤·재개·하트비트. 작업 공간 revision은 올리지 않는다.
- 트리거 `reset_execution_presence`: 새로 시작하면 이전 하트비트를 지운다.
- `claim_execution_overrun_batch` 재정의: 자동 정지 기록 상한에 `last_seen_at + 150초`를 더했다. 이 파일도 함수를 재정의하므로, 이후 마이그레이션이 같은 함수를 바꾼 뒤에는 다시 실행하면 안 된다.

**적용 필요(사용자 작업)**: 배포 전에 SQL Editor에서 위 파일을 실행한다. 적용 전에는 새 RPC 호출이 실패하고, 화면은 기존처럼 시간이 계속 흐른다(오류 문구 없이 조용히 무시).

## 검증 결과

- `npm run check` 통과
- `tests/execution-presence.spec.ts` 14개 통과(PGlite로 SQL, 시계 판단 규칙)
- `tests/executioner-watch.spec.ts` 33개 통과(창 닫기, 자리 비움·화면 잠금, 30분이 지나도 자리에 있으면 감시 안 함, PiP 없는 화면)
- `tests/execution-cloud.spec.ts` 10개 통과, 1개 실패: `기기 알림을 켜고 새로고침한 뒤 끄면 구독이 해제된다`. 변경 전 main에서도 같은 테스트가 실패한다.
- `tests/execution-overrun.spec.ts` 23개 통과
- 화면 확인: 집행 창 수색 장면(320×220), PiP 없는 화면 1440px·400px
- 실제 Chrome의 Idle Detection 권한 팝업과 문서 PiP는 테스트 대역(stub)으로만 확인했다. 실제 브라우저 확인이 남아 있다.
