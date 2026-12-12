# 익스큐셔너 과업 등록 실패 복구

- 변경일 2026-12-12 (Asia/Seoul)
- 대상 익스큐셔너 (운영 DB)
- 기록 브랜치 `feature/executioner-overrun`

## 증상

rec-obs PR(#43)을 머지·배포한 뒤 배포 사이트에서 과업 등록이 실패했다. 화면에는 "저장 결과를 확인하지 못했습니다…"가 떴고, `change_execution_workspace` 요청은 400 `{"code":"22023","message":"Unknown command"}`로 돌아왔다.

## 원인

운영 DB의 `change_execution_workspace`가 `202611270002_habit_ninja_day_independence.sql` 버전으로 되돌아가 있었다. 이 버전은 `create_tasks`(빠른 등록), 실행 단위 명령(`add_step` 등), 회고, overrun 명령(`confirm_running`, `dismiss_auto_stop`)을 모른다.

이 함수를 정의하는 마이그레이션은 여섯 개다. 그중 `202611170002`, `202611220001`, `202611220002`는 트랜잭션 안에 `create table`이나 `add column`이 있다. 이미 적용된 DB에서 다시 실행하면 오류가 나고 전부 롤백된다. `202611270002`는 `create or replace function` 하나만 있어서 다시 실행해도 오류 없이 성공하고, 그 결과 최신 함수를 조용히 덮어쓴다. 배포 중 SQL Editor에서 이 파일이 다시 실행된 것으로 판단했다.

rec-obs 코드와 마이그레이션(`202612120001_rec_obs_sprite.sql`)은 익스큐셔너 객체를 건드리지 않는다. `0003`, `0004`가 만든 다른 함수(`get_execution_workspace`, `stop_execution_step`, `claim_execution_overrun_batch` 등)는 예전 파일에 정의가 없어서 영향을 받지 않았다.

## 복구

`supabase/migrations/202612120002_execution_workspace_restore.sql`을 추가했다. 함수 본문은 `202612040004_execution_overrun_guard.sql`의 것과 같다. 운영에 `0004`가 이미 적용되어 있었으므로(`execution_tasks.checked_at` 존재 확인) `0003`이 아닌 `0004` 버전으로 되돌렸다. `create or replace`만 있어 테이블과 데이터는 바뀌지 않고 다시 실행해도 안전하다.

- **적용(사용자 작업, 완료)**: SQL Editor에서 위 파일을 실행했다.
- 파일 번호를 main의 `202612120001` 다음으로 두어, 새 DB에 순서대로 적용해도 마지막에 최신 함수가 남는다.
- 이 파일은 overrun 컬럼(`checked_at`, `auto_stopped_at` 등)을 쓰므로 `0004`와 같은 브랜치에 둔다.

## 검증 결과

함수 본문이 `0004`의 32~210줄과 같은 것을 diff로 확인했다. 실행 후 배포 사이트에서 과업 등록이 정상 동작하는 것을 사용자가 확인했다. 로컬 Supabase에서는 실행해 보지 않았다.

## 재발 방지

- 이미 적용한 마이그레이션은 다시 실행하지 않는다. 새 파일만 번호 순서대로 실행한다. 함수 하나만 담은 파일은 다시 실행해도 오류가 나지 않아 특히 위험하다.
- 이 브랜치를 머지할 때 `202612040004`는 운영에 이미 적용되어 있으므로 다시 실행하지 않는다. 이 복구 파일도 이미 적용됐다.
