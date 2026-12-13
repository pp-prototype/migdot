-- Executioner presence: the clock runs only while the watch window is open and the user is at the computer.
-- Design: docs/meetings/2026-12-13-executioner-presence.md
-- Needs 202612120003_execution_overrun_fixes.sql applied first.
-- Do not run this file again after a later migration redefines claim_execution_overrun_batch: a re-run would roll it back.
begin;

-- last_seen_at: the last heartbeat from an open watch window. held_step_id: the step that was running when the clock was held,
-- so it resumes with the task.
alter table public.execution_tasks
  add column last_seen_at timestamptz,
  add column held_step_id uuid;

-- A (re)start without an explicit heartbeat clears the old one, so a stale value from an earlier session never cuts the new one short.
create function public.reset_execution_presence() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.running_since is not null and new.running_since is distinct from old.running_since
    and new.last_seen_at is not distinct from old.last_seen_at then
    new.last_seen_at := null;
  end if;
  return new;
end $$;
create trigger reset_execution_presence before update of running_since on public.execution_tasks
  for each row execute function public.reset_execution_presence();

-- Hold or resume the clock of the active task, or record a heartbeat. The task stays active while held.
-- present=false holds at `since` (clamped to the running span); present=true resumes a held clock or, if running, records a heartbeat.
-- Does not bump the workspace revision: it changes only the clock, and other commands read it fresh.
create function public.mark_execution_presence(task_id uuid, present boolean, since timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  u uuid := auth.uid(); today date := (now() at time zone 'Asia/Seoul')::date;
  tick timestamptz := clock_timestamp(); active uuid; t public.execution_tasks; stop_at timestamptz; held uuid;
begin
  if u is null or not public.can_access_module('execution-tracker') then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  select w.active_id into active from public.execution_workspaces w where w.owner_id=u for update;
  select * into t from public.execution_tasks x where x.id=task_id and x.owner_id=u for update;
  -- A stale request (task no longer active, finished, or the day closed) changes nothing.
  if active is distinct from task_id or not found or t.status<>'open' or t.scheduled_date>today
    or exists(select 1 from public.execution_days d where d.owner_id=u and d.day=today and d.closed) then
    return public.get_execution_workspace();
  end if;
  if present then
    if t.running_since is not null then
      update public.execution_tasks x set last_seen_at=tick where x.id=t.id;
      return public.get_execution_workspace();
    end if;
    held := case when exists(select 1 from jsonb_array_elements(t.steps) item
      where item->>'id'=t.held_step_id::text and not (item->>'completed')::boolean) then t.held_step_id end;
    update public.execution_tasks x
      set running_since=tick, last_seen_at=tick, first_started_at=coalesce(x.first_started_at,tick),
          active_step_id=held, step_started_at=case when held is not null then tick end, held_step_id=null
      where x.id=t.id returning * into t;
    insert into public.execution_task_events(owner_id,task_id,action,snapshot) values(u,t.id,'resume_clock',to_jsonb(t));
  else
    if t.running_since is null then return public.get_execution_workspace(); end if;
    stop_at := least(tick, greatest(t.running_since, coalesce(since, tick)));
    held := t.active_step_id;
    if t.step_started_at is not null then
      perform public.stop_execution_step(t.id, greatest(t.step_started_at, stop_at));
    end if;
    update public.execution_tasks x
      set elapsed_ms=x.elapsed_ms + greatest(0, floor(extract(epoch from stop_at - x.running_since)*1000)::bigint),
          running_since=null, held_step_id=held
      where x.id=t.id returning * into t;
    insert into public.execution_task_events(owner_id,task_id,action,snapshot) values(u,t.id,'hold_clock',to_jsonb(t));
  end if;
  return public.get_execution_workspace();
end $$;
revoke all on function public.mark_execution_presence(uuid,boolean,timestamptz) from public, anon;
grant execute on function public.mark_execution_presence(uuid,boolean,timestamptz) to authenticated;

-- Same as 202612120003, except an auto-stop also never records past the last heartbeat (+150 s grace):
-- a watch window that died without saying so is not counted as focus time.
create or replace function public.claim_execution_overrun_batch(check_at timestamptz default now())
returns table (owner_id uuid, task_id uuid, kind text, title text, minutes integer, elapsed_ms bigint)
language plpgsql security definer set search_path='' as $$
declare
  t public.execution_tasks;
  deadline timestamptz;
begin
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
    deadline := greatest(t.running_since, least(public.execution_overrun_deadline(t), t.overrun_warned_at,
      coalesce(t.last_seen_at + interval '150 seconds', 'infinity'::timestamptz)));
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
