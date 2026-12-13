-- The Goal Keeper → executioner link (202612130002) was dropped before release.
-- Removes send_execution_task and the source columns. Tasks keep their title and history;
-- event snapshots taken while the columns existed still mention them, which nothing reads.
-- Safe to re-run.
begin;
drop function if exists public.send_execution_task(text, jsonb);
drop index if exists public.execution_tasks_source;
alter table public.execution_tasks
  drop constraint if exists execution_tasks_source_pair,
  drop column if exists source_module,
  drop column if exists source_ref,
  drop column if exists source_label;
commit;
