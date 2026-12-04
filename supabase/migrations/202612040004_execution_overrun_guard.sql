begin;

-- Forgotten timers: warn after 90 minutes (or 1.5x the target), stop 30 minutes later.
-- Design: docs/meetings/2026-12-04-executioner-overrun-guard-design.md
alter table public.execution_tasks
  add column checked_at timestamptz,
  add column overrun_warned_at timestamptz,
  add column auto_stopped_at timestamptz;

-- Any (re)start of the task or a step is a response: clear the warning state.
create function public.reset_execution_overrun() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.running_since is not null and new.running_since is distinct from old.running_since then
    new.checked_at := null; new.overrun_warned_at := null; new.auto_stopped_at := null;
  elsif new.step_started_at is not null and new.step_started_at is distinct from old.step_started_at then
    -- A step started inside a running task counts as a confirmation at that moment.
    new.checked_at := new.step_started_at; new.overrun_warned_at := null; new.auto_stopped_at := null;
  end if;
  return new;
end $$;
create trigger reset_execution_overrun before update of running_since, step_started_at on public.execution_tasks
  for each row execute function public.reset_execution_overrun();

-- When a running task should be asked about: last confirmation (or start) + 1.5x target, else 90 minutes.
create function public.execution_overrun_deadline(t public.execution_tasks) returns timestamptz
language sql immutable set search_path='' as $$
  select coalesce(t.checked_at, t.running_since)
    + make_interval(mins => coalesce(round(t.target_minutes * 1.5)::integer, 90))
$$;

create or replace function public.change_execution_workspace(expected_revision bigint, command text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); today date := (now() at time zone 'Asia/Seoul')::date;
  current_revision bigint; target uuid; t public.execution_tasks; r public.execution_routines;
  tick timestamptz := clock_timestamp(); active uuid; step_index integer; step jsonb; titles jsonb;
  requested_day date; plan_changed boolean; v_request_id uuid := (payload->>'request_id')::uuid;
begin
  if u is null or not public.can_access_module('execution-tracker') then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  insert into public.execution_workspaces(owner_id) values(u) on conflict do nothing;
  select revision, active_id into current_revision, active from public.execution_workspaces where owner_id=u for update;
  if v_request_id is not null and exists(select 1 from public.execution_requests q where q.owner_id=u and q.request_id=v_request_id) then
    return public.get_execution_workspace() || '{"replayed":true}'::jsonb;
  end if;
  if expected_revision is distinct from current_revision then
    raise exception 'Workspace changed; reload before retry' using errcode = '40001';
  end if;
  if command not in ('close_day','reopen_day','reflect_task','dismiss_auto_stop','create_routine','edit_routine','archive_routine','check_routine') and exists(select 1 from public.execution_days where owner_id=u and day=today and closed) then
    raise exception 'Reopen today before editing' using errcode = '22023';
  end if;
  if command = 'create_tasks' then
    titles := payload->'titles';
    if jsonb_typeof(titles) is distinct from 'array' then raise exception 'Invalid task list' using errcode='22023'; end if;
    if jsonb_array_length(titles) not between 1 and 20 or exists (
      select 1 from jsonb_array_elements(titles) entry
      where jsonb_typeof(entry) <> 'string' or length(trim(entry #>> '{}')) not between 1 and 100
    ) then raise exception 'Invalid task titles' using errcode='22023'; end if;
    with inserted as (
      insert into public.execution_tasks(owner_id,title,original_date,scheduled_date)
      select u,trim(title),today,today from jsonb_array_elements_text(titles) with ordinality as draft(title,position)
      order by position returning *
    )
    insert into public.execution_task_events(owner_id,task_id,action,snapshot)
      select u,id,'create_task',to_jsonb(inserted) from inserted;
  elsif command = 'create_task' then
    requested_day := coalesce((payload->>'day')::date,today);
    if requested_day < today or requested_day > today + 3660 then raise exception 'Invalid planned day' using errcode='22023'; end if;
    insert into public.execution_tasks(owner_id,title,next_action,original_date,scheduled_date,completion_goal,target_minutes)
      values(u,trim(payload->>'title'),coalesce(trim(payload->>'next_action'),''),requested_day,requested_day,
        coalesce(trim(payload->>'completion_goal'),''),(payload->>'target_minutes')::integer) returning * into t;
  elsif command in ('edit_task','start_task','complete_task','reopen_task','schedule_task','pause_task','resume_task','cancel_task','add_step','edit_step','start_step','complete_step','reflect_task','confirm_running','dismiss_auto_stop') then
    target := (payload->>'id')::uuid;
    select * into t from public.execution_tasks where id=target and owner_id=u;
    if not found or t.status='cancelled' then raise exception 'Task not found' using errcode='22023'; end if;
    if command='edit_task' then
      update public.execution_tasks set title=trim(payload->>'title'), next_action=coalesce(trim(payload->>'next_action'),''),
        completion_goal=coalesce(trim(payload->>'completion_goal'),t.completion_goal),
        target_minutes=case when payload ? 'target_minutes' then (payload->>'target_minutes')::integer else t.target_minutes end where id=t.id returning * into t;
    elsif command='start_task' then
      if t.status<>'open' or t.scheduled_date>today then raise exception 'Task not available today' using errcode='22023'; end if;
      if active is distinct from t.id then
        update public.execution_tasks set first_started_at=coalesce(first_started_at,tick), running_since=tick
          where id=t.id and owner_id=u returning * into t;
      end if;
      update public.execution_workspaces set active_id=case when active=t.id then null else t.id end where owner_id=u;
    elsif command='add_step' then
      if t.status not in ('open','paused') or jsonb_array_length(t.steps)>=20
        or coalesce(length(trim(payload->>'title')),0) not between 1 and 120 then
        raise exception 'Invalid step' using errcode='22023';
      end if;
      step := jsonb_build_object('id',gen_random_uuid(),'title',trim(payload->>'title'),'elapsed_ms',0,'completed',false);
      update public.execution_tasks set steps=steps || jsonb_build_array(step) where id=t.id returning * into t;
    elsif command='reflect_task' then
      if t.status<>'completed' then raise exception 'Task not completed' using errcode='22023'; end if;
      update public.execution_tasks
        set result_note=coalesce(trim(payload->>'result_note'),''), review_note=coalesce(trim(payload->>'review_note'),'')
        where id=t.id returning * into t;
    elsif command in ('edit_step','start_step','complete_step') then
      select (ordinal-1)::integer, item into step_index, step
      from jsonb_array_elements(t.steps) with ordinality as entry(item,ordinal) where item->>'id'=payload->>'step_id';
      if not found or (step->>'completed')::boolean or t.status<>'open' then
        raise exception 'Step not available' using errcode='22023';
      end if;
      if command='edit_step' then
        if coalesce(length(trim(payload->>'title')),0) not between 1 and 120 then raise exception 'Invalid step title' using errcode='22023'; end if;
        update public.execution_tasks set steps=jsonb_set(steps,array[step_index::text,'title'],to_jsonb(trim(payload->>'title')))
          where id=t.id returning * into t;
      elsif command='start_step' then
        if t.scheduled_date>today then raise exception 'Task not available today' using errcode='22023'; end if;
        if t.active_step_id is distinct from (step->>'id')::uuid then
          perform public.stop_execution_step(t.id,tick);
          update public.execution_tasks
            set first_started_at=coalesce(first_started_at,tick),running_since=coalesce(running_since,tick),
                active_step_id=(step->>'id')::uuid, step_started_at=tick
            where id=t.id returning * into t;
          update public.execution_workspaces set active_id=t.id where owner_id=u;
        end if;
      else
        if t.scheduled_date>today then raise exception 'Task not available today' using errcode='22023'; end if;
        if t.active_step_id=(step->>'id')::uuid then perform public.stop_execution_step(t.id,tick); end if;
        update public.execution_tasks set steps=jsonb_set(steps,array[step_index::text,'completed'],'true'::jsonb)
          where id=t.id returning * into t;
      end if;
    elsif command='confirm_running' then
      if active is distinct from t.id or t.running_since is null then raise exception 'Task not running' using errcode='22023'; end if;
      update public.execution_tasks set checked_at=tick, overrun_warned_at=null where id=t.id returning * into t;
    elsif command='dismiss_auto_stop' then
      update public.execution_tasks set auto_stopped_at=null where id=t.id returning * into t;
    elsif command='complete_task' then
      if t.status<>'open' or t.scheduled_date>today then raise exception 'Task not available today' using errcode='22023'; end if;
      update public.execution_tasks set status='completed',completed_at=tick where id=t.id returning * into t;
    elsif command='reopen_task' then
      if t.status<>'completed' then raise exception 'Task not completed' using errcode='22023'; end if;
      update public.execution_tasks set status='open',completed_at=null where id=t.id returning * into t;
    elsif command='schedule_task' then
      requested_day := (payload->>'day')::date;
      if t.status not in ('open','paused') or requested_day is null or requested_day<today or requested_day>today+3660 then raise exception 'Invalid planned day' using errcode='22023'; end if;
      update public.execution_tasks set scheduled_date=requested_day,status='open' where id=t.id returning * into t;
    elsif command='pause_task' then
      if t.status<>'open' then raise exception 'Task not open' using errcode='22023'; end if;
      update public.execution_tasks set status='paused' where id=t.id returning * into t;
    elsif command='resume_task' then
      if t.status<>'paused' then raise exception 'Task not paused' using errcode='22023'; end if;
      update public.execution_tasks set status='open',scheduled_date=today where id=t.id returning * into t;
    elsif command='cancel_task' then
      update public.execution_tasks set status='cancelled', auto_stopped_at=null where id=t.id returning * into t;
    end if;
    if command in ('complete_task','reopen_task','schedule_task','pause_task','resume_task','cancel_task') then
      update public.execution_workspaces set active_id=null where owner_id=u and active_id=t.id;
    end if;
  elsif command='create_routine' then
    insert into public.execution_routines(owner_id,title,goal,expected_outcome,target_days,practice_cue,minimum_action)
      values(u,trim(payload->>'title'),coalesce(trim(payload->>'goal'),''),coalesce(trim(payload->>'expected_outcome'),''),coalesce((payload->>'target_days')::integer,7),
        coalesce(trim(payload->>'practice_cue'),''),coalesce(trim(payload->>'minimum_action'),''))
      returning * into r;
  elsif command in ('edit_routine','archive_routine','check_routine') then
    select * into r from public.execution_routines where id=(payload->>'id')::uuid and owner_id=u and not archived;
    if not found then raise exception 'Routine not found' using errcode='22023'; end if;
    if command='edit_routine' then
      plan_changed :=
        coalesce(trim(payload->>'practice_cue'),r.practice_cue) <> r.practice_cue or
        coalesce(trim(payload->>'minimum_action'),r.minimum_action) <> r.minimum_action or
        coalesce((payload->>'target_days')::integer,r.target_days) <> r.target_days;
      update public.execution_routines
        set title=trim(payload->>'title'),
            goal=coalesce(trim(payload->>'goal'),r.goal),
            expected_outcome=coalesce(trim(payload->>'expected_outcome'),r.expected_outcome),
            target_days=coalesce((payload->>'target_days')::integer,r.target_days),
            practice_cue=coalesce(trim(payload->>'practice_cue'),r.practice_cue),
            minimum_action=coalesce(trim(payload->>'minimum_action'),r.minimum_action),
            plan_since=case when plan_changed then today else r.plan_since end,
            plan_revision=case when plan_changed then current_revision + 1 else r.plan_revision end
        where id=r.id;
    elsif command='archive_routine' then update public.execution_routines set archived=true where id=r.id;
    else
      requested_day := coalesce((payload->>'day')::date,today);
      if requested_day<r.created_on or requested_day>today then raise exception 'Invalid practice day' using errcode='22023'; end if;
      if coalesce((payload->>'checked')::boolean,false) then
        insert into public.execution_routine_checks as c(owner_id,routine_id,day,practice_note,effort,plan_revision)
          values(u,r.id,requested_day,coalesce(trim(payload->>'practice_note'),''),nullif(payload->>'effort',''),r.plan_revision)
          on conflict(owner_id,routine_id,day) do update
            set practice_note=case when payload ? 'practice_note' then excluded.practice_note else c.practice_note end,
                effort=case when payload ? 'effort' then excluded.effort else c.effort end
            where payload ? 'practice_note' or payload ? 'effort';
      else delete from public.execution_routine_checks where owner_id=u and routine_id=r.id and day=requested_day;
      end if;
    end if;
  elsif command in ('close_day','reopen_day') then
    requested_day := coalesce((payload->>'day')::date,today);
    if requested_day>today or requested_day<date '2000-01-01' then raise exception 'Invalid journal day' using errcode='22023'; end if;
    if command='close_day' then
      insert into public.execution_days(owner_id,day,closed,reflection,tomorrow)
        values(u,requested_day,true,coalesce(payload->>'reflection',''),coalesce(payload->>'tomorrow',''))
        on conflict(owner_id,day) do update set closed=true,reflection=excluded.reflection,tomorrow=excluded.tomorrow;
      if requested_day=today then update public.execution_workspaces set active_id=null where owner_id=u; end if;
    else update public.execution_days set closed=false where owner_id=u and day=requested_day;
    end if;
  else raise exception 'Unknown command' using errcode='22023';
  end if;
  if t.id is not null then
    select * into t from public.execution_tasks where id=t.id and owner_id=u;
    insert into public.execution_task_events(owner_id,task_id,action,snapshot) values(u,t.id,command,to_jsonb(t));
  end if;
  update public.execution_workspaces set revision=revision+1 where owner_id=u;
  if v_request_id is not null then insert into public.execution_requests values(u,v_request_id); end if;
  return public.get_execution_workspace();
end $$;

-- Called every five minutes by send-execution-reminders. Stops first, then warns, so a task
-- is never warned and stopped in the same run. A stop records time only up to the deadline,
-- so a late scheduler never adds the unanswered time.
create function public.claim_execution_overrun_batch(check_at timestamptz default now())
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
    where x.running_since is not null and x.overrun_warned_at is not null
      and x.overrun_warned_at <= check_at - interval '30 minutes'
    order by w.owner_id
    for update of w skip locked
  loop
    deadline := greatest(t.running_since, public.execution_overrun_deadline(t));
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
      where x.running_since is not null and x.overrun_warned_at is null
        and public.execution_overrun_deadline(x) <= check_at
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
revoke all on function public.execution_overrun_deadline(public.execution_tasks) from public, anon, authenticated;

commit;
