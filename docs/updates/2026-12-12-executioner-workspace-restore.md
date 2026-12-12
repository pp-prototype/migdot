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

`supabase/migrations/202612120002_execution_workspace_restore.sql`을 추가했다. 함수 본문은 `202612040004_execution_overrun_guard.sql`의 것과 같다. 운영에 `0004`가 이미 적용되어 있었으므로(`execution_tasks.checked_at` 존재 확인) `0003`이 아닌 `0004` 버전으로 되돌렸다. `create or replace`만 있어 테이블과 데이터는 바뀌지 않는다. 다만 이 파일도 함수 하나만 담고 있으므로, 이후 마이그레이션이 이 함수를 바꾼 뒤에는 다시 실행하면 안 된다.

- **적용(사용자 작업, 완료)**: SQL Editor에서 위 파일을 실행했다.
- 파일 번호를 main의 `202612120001` 다음으로 두어, 새 DB에 순서대로 적용해도 마지막에 최신 함수가 남는다.
- 이 파일은 overrun 컬럼(`checked_at`, `auto_stopped_at` 등)을 쓰므로 `0004`와 같은 브랜치에 둔다.

## 검증 결과

함수 본문이 `0004`의 32~210줄과 같은 것을 diff로 확인했다. 실행 후 배포 사이트에서 과업 등록이 정상 동작하는 것을 사용자가 확인했다. 로컬 Supabase에서는 실행해 보지 않았다.

## 재발 방지

- 이미 적용한 마이그레이션은 다시 실행하지 않는다. 새 파일만 번호 순서대로 실행한다. 함수 하나만 담은 파일은 다시 실행해도 오류가 나지 않아 특히 위험하다.
- 이 브랜치를 머지할 때 `202612040004`는 운영에 이미 적용되어 있으므로 다시 실행하지 않는다. 이 복구 파일도 이미 적용됐다.

## PR #44 리뷰 반영 (같은 날)

`supabase/migrations/202612120003_execution_overrun_fixes.sql`을 추가했다. `0004`를 운영에 이미 적용했으므로 그 파일은 고치지 않고 새 파일로 고쳤다.

- **자동 정지 과다 기록**: 경고를 받은 뒤 목표 시간을 늘리면, 자동 정지가 늘어난 마감 시각까지 기록했다. 목표 없이 경고를 받고 600분으로 바꾸면 실제 2시간 남짓에 15시간이 기록됐다. 이제 기록은 경고 시각을 넘지 않는다. 또 집행 중에 목표 시간을 바꾸면 경고가 풀려서, 카드의 질문과 서버 상태가 다시 맞는다.
- **권한 확인**: 비활성 회원, 꺼진 모듈, 권한이 없는 일반 회원은 경고와 자동 정지 대상에서 뺐다. 리마인더 푸시(`claim_execution_push_batch`)와 같은 기준이다.
- **집행 창 클릭 영역**: 집행관이 오른쪽 끝에서 감시할 때 아래쪽을 누르면 숨은 ‘완료’ 버튼이 눌렸다. 감시 중에는 집행관을 버튼 줄 위에 올렸다(`watch.module.css`).
- **문서**: 자동 정지 기록 시점을 실제 동작(질문이 나타나야 했던 시각)에 맞게 고쳤다(`docs/documentations/execution-tracker/overview.md`).
- **적용(사용자 작업)**: SQL Editor에서 `202612120003_execution_overrun_fixes.sql`을 한 번 실행한다. 웹 배포만으로는 서버 쪽 수정이 반영되지 않는다.

검증: `tests/execution-overrun.spec.ts`에 SQL 테스트 3개, `tests/executioner-watch.spec.ts`에 클릭 영역 테스트 1개를 추가했다. 수정 전에는 모두 실패했다(자동 정지 기록 54,000,000ms, 권한 없는 사용자 자동 정지, 클릭이 ‘완료’에 닿음). 수정 후 모두 통과했다.
