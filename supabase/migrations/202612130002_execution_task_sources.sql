-- Tasks another module sent to the executioner (Goal Keeper first) remember where they came from.
-- A separate function creates such tasks, so change_execution_workspace is not redefined here
-- (re-running a lone redefinition is what broke production on 2026-12-12).
-- Needs the executioner migrations applied first. Safe to re-run: columns, constraint and index are guarded,
-- and send_execution_task is defined only in this file.
begin;
alter table public.execution_tasks
  add column if not exists source_module text check (source_module is null or source_module ~ '^[a-z][a-z0-9-]{1,40}$'),
  add column if not exists source_ref text check (source_ref is null or length(source_ref) between 1 and 100),
  add column if not exists source_label text check (source_label is null or length(trim(source_label)) between 1 and 100);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'execution_tasks_source_pair') then
    alter table public.execution_tasks add constraint execution_tasks_source_pair check ((source_module is null) = (source_ref is null));
  end if;
end $$;
create index if not exists execution_tasks_source on public.execution_tasks(owner_id, source_module) where source_module is not null;

-- Creates one open task for today with its source; same rules as create_task (access, closed day, event, revision).
create or replace function public.send_execution_task(task_title text, source jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); today date := (now() at time zone 'Asia/Seoul')::date; t public.execution_tasks;
  s_module text := source->>'module'; s_ref text := source->>'ref';
  s_label text := nullif(trim(coalesce(source->>'label', '')), '');
begin
  if u is null or not public.can_access_module('execution-tracker') then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  if s_module is null or s_module !~ '^[a-z][a-z0-9-]{1,40}$' or s_module = 'execution-tracker'
    or s_ref is null or length(s_ref) not between 1 and 100 or length(s_label) > 100 then
    raise exception 'Invalid task source' using errcode = '22023';
  end if;
  if not public.can_access_module(s_module) then
    raise exception 'Source module access required' using errcode = '42501';
  end if;
  if task_title is null or length(trim(task_title)) not between 1 and 100 then
    raise exception 'Invalid task title' using errcode = '22023';
  end if;
  insert into public.execution_workspaces(owner_id) values(u) on conflict do nothing;
  perform 1 from public.execution_workspaces where owner_id = u for update;
  if exists(select 1 from public.execution_days where owner_id = u and day = today and closed) then
    raise exception 'Reopen today before editing' using errcode = '22023';
  end if;
  insert into public.execution_tasks(owner_id, title, original_date, scheduled_date, source_module, source_ref, source_label)
    values(u, trim(task_title), today, today, s_module, s_ref, s_label) returning * into t;
  insert into public.execution_task_events(owner_id, task_id, action, snapshot) values(u, t.id, 'create_task', to_jsonb(t));
  update public.execution_workspaces set revision = revision + 1 where owner_id = u;
  return t.id;
end $$;
revoke all on function public.send_execution_task(text, jsonb) from public, anon;
grant execute on function public.send_execution_task(text, jsonb) to authenticated;
commit;
