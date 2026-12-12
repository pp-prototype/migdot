-- Overrun guard fixes from the PR #44 review. Needs 202612040004 applied first.
-- 1. Changing target_minutes on a running task clears the warning, so the server and the card agree again.
-- 2. An auto-stop never records past the moment the warning was sent, even if the deadline moved later.
-- 3. Members who lost access to the executioner are neither warned nor auto-stopped (same rule as
--    claim_execution_push_batch).
-- Do not run this file again after a later migration redefines these functions: a re-run would roll them back.
begin;

create or replace function public.reset_execution_overrun() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.running_since is not null and new.running_since is distinct from old.running_since then
    new.checked_at := null; new.overrun_warned_at := null; new.auto_stopped_at := null;
  elsif new.step_started_at is not null and new.step_started_at is distinct from old.step_started_at then
    -- A step started inside a running task counts as a confirmation at that moment.
    new.checked_at := new.step_started_at; new.overrun_warned_at := null; new.auto_stopped_at := null;
  elsif new.running_since is not null and new.target_minutes is distinct from old.target_minutes then
    -- A new target moves the deadline; ask again against that deadline instead of the old warning.
    new.overrun_warned_at := null;
  end if;
  return new;
end $$;
drop trigger reset_execution_overrun on public.execution_tasks;
create trigger reset_execution_overrun before update of running_since, step_started_at, target_minutes on public.execution_tasks
  for each row execute function public.reset_execution_overrun();

create or replace function public.claim_execution_overrun_batch(check_at timestamptz default now())
returns table (owner_id uuid, task_id uuid, kind text, title text, minutes integer, elapsed_ms bigint)
language plpgsql security definer set search_path='' as $$
declare
  t public.execution_tasks;
  deadline timestamptz;
begin
  -- Lock the workspace row first, like change_execution_workspace does, so a user command
  -- racing the stop never deadlocks with it; a workspace busy with a user command is skipped
  -- and picked up by the next run.
  for t in
    select x.* from public.execution_workspaces w
    join public.execution_tasks x on x.owner_id = w.owner_id and x.id = w.active_id
    join public.app_members m on m.user_id = w.owner_id and m.active
    join public.app_modules a on a.module_id = 'execution-tracker' and a.enabled
    where x.running_since is not null and x.overrun_warned_at is not null
      and x.overrun_warned_at <= check_at - interval '30 minutes'
      and (m.role = 'owner' or exists (
        select 1 from public.app_module_grants g where g.user_id = w.owner_id and g.module_id = a.module_id))
    order by w.owner_id
    for update of w skip locked
  loop
    -- Record up to the deadline, but never past the warning: the deadline can move later
    -- after the warning (a raised target), and that time was never confirmed.
    deadline := greatest(t.running_since, least(public.execution_overrun_deadline(t), t.overrun_warned_at));
    if t.step_started_at is not null then
      perform public.stop_execution_step(t.id, greatest(t.step_started_at, deadline));
    end if;
    update public.execution_tasks x
      set elapsed_ms = x.elapsed_ms + greatest(0, floor(extract(epoch from deadline - x.running_since) * 1000)::bigint),
          running_since = null, auto_stopped_at = check_at
      where x.id = t.id returning * into t;
    update public.execution_workspaces w set active_id = null, revision = w.revision + 1
      where w.owner_id = t.owner_id and w.active_id = t.id;
    insert into public.execution_task_events(owner_id, task_id, action, snapshot)
      values (t.owner_id, t.id, 'auto_stop', to_jsonb(t));
    owner_id := t.owner_id; task_id := t.id; kind := 'auto_stopped'; title := t.title;
    minutes := null; elapsed_ms := t.elapsed_ms;
    return next;
  end loop;

  return query
    with due as (
      select x.id from public.execution_tasks x
      join public.execution_workspaces w on w.owner_id = x.owner_id and w.active_id = x.id
      join public.app_members m on m.user_id = x.owner_id and m.active
      join public.app_modules a on a.module_id = 'execution-tracker' and a.enabled
      where x.running_since is not null and x.overrun_warned_at is null
        and public.execution_overrun_deadline(x) <= check_at
        and (m.role = 'owner' or exists (
          select 1 from public.app_module_grants g where g.user_id = x.owner_id and g.module_id = a.module_id))
      order by x.id
      for update of x skip locked
    ), warned as (
      update public.execution_tasks x set overrun_warned_at = check_at
      from due where x.id = due.id
      returning x.owner_id, x.id, x.title, x.running_since, x.elapsed_ms
    )
    select warned.owner_id, warned.id, 'overrun'::text, warned.title,
      floor(extract(epoch from check_at - warned.running_since) / 60)::integer, warned.elapsed_ms
    from warned;
end $$;

revoke all on function public.claim_execution_overrun_batch(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_execution_overrun_batch(timestamptz) to service_role;

commit;
