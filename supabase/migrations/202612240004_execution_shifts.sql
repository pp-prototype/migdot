-- Executioner redesign (docs/meetings/2026-12-24-executioner-r4.md): clock in, locked deadlines, sittings, parking, verdict.
-- New tables and functions only. execution_workspaces, execution_routines and change_execution_workspace, which
-- Habit Ninja uses, are untouched, and old tasks are only read.
-- Needs 202611170002_executioner_workspace.sql and 202612130004_today_push.sql. Safe to run again.
begin;

-- The working day turns at 04:00 Seoul time, so finishing after midnight still counts for the same day.
create or replace function app_private.workday(at timestamptz)
returns date language sql immutable set search_path = '' as $$
  select ((at at time zone 'Asia/Seoul') - interval '4 hours')::date
$$;

create table if not exists public.execution_settings (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  playlist_url text not null default '' check (playlist_url = '' or (playlist_url ~ '^https://' and char_length(playlist_url) <= 500)),
  shortcut_name text not null default '' check (char_length(shortcut_name) <= 60)
);
create table if not exists public.execution_shifts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  clock_in timestamptz not null,
  clock_out timestamptz,
  -- The verdict came after the working day was over: a forgotten clock-out.
  late boolean not null default false,
  primary key (owner_id, day),
  check (clock_out is null or clock_out >= clock_in)
);
create unique index if not exists execution_shifts_one_open on public.execution_shifts(owner_id) where clock_out is null;
create table if not exists public.execution_charges (
  id uuid primary key,
  owner_id uuid not null,
  day date not null,
  title text not null check (char_length(title) between 1 and 100 and title = btrim(title)),
  due_at timestamptz not null,
  status text not null default 'locked' check (status in ('locked', 'sealed', 'unexecuted', 'cancelled')),
  sealed_at timestamptz,
  cancel_reason text not null default '' check (char_length(cancel_reason) <= 200),
  resolution text check (resolution in ('carried', 'dropped')),
  carried_from uuid references public.execution_charges(id) on delete set null,
  task_id uuid,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (owner_id, day) references public.execution_shifts(owner_id, day) on delete cascade,
  check ((status = 'sealed') = (sealed_at is not null)),
  check ((status = 'cancelled') = (cancel_reason <> '')),
  check ((status = 'unexecuted') = (resolution is not null))
);
create index if not exists execution_charges_day on public.execution_charges(owner_id, day);
create table if not exists public.execution_sittings (
  id uuid primary key,
  owner_id uuid not null,
  day date not null,
  charge_id uuid not null references public.execution_charges(id) on delete cascade,
  started_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > started_at),
  ended_at timestamptz,
  told_at timestamptz,
  foreign key (owner_id, day) references public.execution_shifts(owner_id, day) on delete cascade
);
create unique index if not exists execution_sittings_one_open on public.execution_sittings(owner_id) where ended_at is null;
create table if not exists public.execution_blocks (
  id uuid primary key,
  owner_id uuid not null,
  day date not null,
  charge_id uuid references public.execution_charges(id) on delete set null,
  state text not null check (char_length(state) between 1 and 200),
  remedy text not null check (char_length(remedy) between 1 and 200),
  created_at timestamptz not null,
  -- Null when the person went straight back.
  parked_minutes integer check (parked_minutes between 1 and 120),
  parked_until timestamptz,
  returned_at timestamptz,
  -- Clocked out while still away: there is no return time to measure.
  left_open boolean not null default false,
  nags integer not null default 0,
  foreign key (owner_id, day) references public.execution_shifts(owner_id, day) on delete cascade,
  check ((parked_minutes is null) = (parked_until is null))
);
create unique index if not exists execution_blocks_one_parked on public.execution_blocks(owner_id) where returned_at is null;
create index if not exists execution_blocks_day on public.execution_blocks(owner_id, day);
create table if not exists public.execution_ideas (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists execution_ideas_owner on public.execution_ideas(owner_id, created_at);

do $$ declare name text;
begin
  foreach name in array array['execution_settings', 'execution_shifts', 'execution_charges', 'execution_sittings', 'execution_blocks', 'execution_ideas'] loop
    execute format('alter table public.%I enable row level security', name);
    -- Every read and write goes through the two functions below.
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    if to_regprocedure('app_private.record_activity()') is not null and name <> 'execution_settings' then
      execute format('drop trigger if exists record_activity on public.%I', name);
      execute format('create trigger record_activity after insert or update on public.%I for each statement execute function app_private.record_activity(%L)', name, 'execution-tracker');
    end if;
  end loop;
end $$;

create or replace function public.get_execution_shift()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); today date := app_private.workday(now()); since date := app_private.workday(now()) - 62;
begin
  if u is null or not public.can_access_module('execution-tracker') then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'now', now(), 'today', today,
    'settings', coalesce((select jsonb_build_object('playlist_url', s.playlist_url, 'shortcut_name', s.shortcut_name)
      from public.execution_settings s where s.owner_id = u), '{"playlist_url":"","shortcut_name":""}'::jsonb),
    'shifts', coalesce((select jsonb_agg(jsonb_build_object('day', s.day, 'clock_in', s.clock_in, 'clock_out', s.clock_out, 'late', s.late) order by s.day)
      from public.execution_shifts s where s.owner_id = u and (s.day >= since or s.clock_out is null)), '[]'::jsonb),
    'charges', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'day', c.day, 'title', c.title, 'due_at', c.due_at, 'status', c.status,
        'sealed_at', c.sealed_at, 'cancel_reason', c.cancel_reason, 'resolution', c.resolution, 'carried_from', c.carried_from) order by c.day, c.due_at, c.created_at)
      from public.execution_charges c where c.owner_id = u and (c.day >= since
        or exists(select 1 from public.execution_shifts s where s.owner_id = u and s.day = c.day and s.clock_out is null)
        or (c.resolution = 'carried' and not exists(select 1 from public.execution_charges n where n.carried_from = c.id)))), '[]'::jsonb),
    'sittings', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'charge_id', x.charge_id, 'started_at', x.started_at, 'ends_at', x.ends_at, 'ended_at', x.ended_at) order by x.started_at)
      from public.execution_sittings x where x.owner_id = u and (x.day >= since or x.ended_at is null)), '[]'::jsonb),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'day', b.day, 'charge_id', b.charge_id, 'state', b.state, 'remedy', b.remedy, 'created_at', b.created_at,
        'parked_minutes', b.parked_minutes, 'parked_until', b.parked_until, 'returned_at', b.returned_at, 'left_open', b.left_open) order by b.created_at)
      from public.execution_blocks b where b.owner_id = u and (b.day >= since or b.returned_at is null)), '[]'::jsonb),
    'ideas', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'day', i.day, 'body', i.body, 'created_at', i.created_at) order by i.created_at)
      from public.execution_ideas i where i.owner_id = u and i.done_at is null), '[]'::jsonb),
    -- Unfinished tasks from the old tracker, to pick from when clocking in.
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title) order by t.created_at desc)
      from (select * from public.execution_tasks o where o.owner_id = u and o.status in ('open', 'paused')
        and not exists(select 1 from public.execution_charges c where c.owner_id = u and c.task_id = o.id)
        order by o.created_at desc limit 100) t), '[]'::jsonb)
  );
end $$;

-- "14:30" on a working day; a time before 04:00 belongs to the following calendar day.
create or replace function app_private.shift_due(day date, clock text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
begin
  if clock is null or clock !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Invalid deadline time' using errcode = '22023'; end if;
  return ((day + case when clock < '04:00' then 1 else 0 end) + clock::time) at time zone 'Asia/Seoul';
end $$;

-- Ids come from the client, so a request sent twice after a lost response changes nothing the second time.
create or replace function public.change_execution_shift(command text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); tick timestamptz := clock_timestamp(); today date := app_private.workday(tick);
  shift public.execution_shifts; charge public.execution_charges; item jsonb; list jsonb;
  target uuid := nullif(payload->>'id', '')::uuid; minutes integer; source uuid;
begin
  if u is null or not public.can_access_module('execution-tracker') then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  -- One row per account serializes two open tabs.
  insert into public.execution_settings(owner_id) values (u) on conflict do nothing;
  perform 1 from public.execution_settings where owner_id = u for update;
  select * into shift from public.execution_shifts where owner_id = u and clock_out is null;

  if command = 'settings' then
    update public.execution_settings set playlist_url = btrim(coalesce(payload->>'playlist_url', '')), shortcut_name = btrim(coalesce(payload->>'shortcut_name', ''))
      where owner_id = u;
    return public.get_execution_shift();
  elsif command = 'idea' then
    insert into public.execution_ideas(id, owner_id, day, body) values (target, u, today, btrim(payload->>'body')) on conflict (id) do nothing;
    return public.get_execution_shift();
  elsif command = 'idea_done' then
    update public.execution_ideas set done_at = coalesce(done_at, tick) where id = target and owner_id = u;
    return public.get_execution_shift();
  elsif command = 'clock_in' then
    list := payload->'charges';
    if jsonb_typeof(list) is distinct from 'array' or jsonb_array_length(list) not between 1 and 3 then
      raise exception 'One to three deadlines are needed' using errcode = '22023';
    end if;
    if exists(select 1 from public.execution_charges c where c.owner_id = u and c.id = (list->0->>'id')::uuid) then return public.get_execution_shift(); end if;
    if shift.day is not null or exists(select 1 from public.execution_shifts s where s.owner_id = u and s.day = today) then
      raise exception 'Already clocked in' using errcode = '22023';
    end if;
    insert into public.execution_shifts(owner_id, day, clock_in) values (u, today, tick) returning * into shift;
    for item in select * from jsonb_array_elements(list) loop
      source := nullif(item->>'carried_from', '')::uuid;
      if source is not null and not exists(select 1 from public.execution_charges c where c.id = source and c.owner_id = u and c.resolution = 'carried') then
        raise exception 'Unknown carried deadline' using errcode = '22023';
      end if;
      insert into public.execution_charges(id, owner_id, day, title, due_at, carried_from, task_id)
        values ((item->>'id')::uuid, u, today, btrim(item->>'title'), app_private.shift_due(today, item->>'due'), source,
          (select t.id from public.execution_tasks t where t.owner_id = u and t.id = nullif(item->>'task_id', '')::uuid));
    end loop;
    -- Carried deadlines taken off the sheet at clock-in are dropped, not asked about again.
    update public.execution_charges c set resolution = 'dropped' where c.owner_id = u and c.resolution = 'carried'
      and not exists(select 1 from public.execution_charges n where n.carried_from = c.id);
    return public.get_execution_shift();
  elsif command = 'clock_out' then
    -- Sent twice: the day named is already closed.
    if exists(select 1 from public.execution_shifts s where s.owner_id = u and s.day = (payload->>'day')::date and s.clock_out is not null) then return public.get_execution_shift(); end if;
    if shift.day is null or shift.day is distinct from (payload->>'day')::date then raise exception 'Not clocked in' using errcode = '22023'; end if;
    for charge in select * from public.execution_charges c where c.owner_id = u and c.day = shift.day and c.status = 'locked' loop
      if coalesce(payload->'resolutions'->>charge.id::text, '') not in ('carried', 'dropped') then
        raise exception 'Every open deadline needs a resolution' using errcode = '22023';
      end if;
      update public.execution_charges set status = 'unexecuted', resolution = payload->'resolutions'->>charge.id::text where id = charge.id;
    end loop;
    update public.execution_sittings set ended_at = least(tick, greatest(ends_at, started_at)) where owner_id = u and ended_at is null;
    update public.execution_blocks set returned_at = tick, left_open = true where owner_id = u and returned_at is null;
    update public.execution_shifts set clock_out = tick, late = today > shift.day where owner_id = u and day = shift.day;
    return public.get_execution_shift();
  end if;

  if shift.day is null then raise exception 'Not clocked in' using errcode = '22023'; end if;
  if command in ('seal', 'unseal', 'cancel', 'start') then
    select * into charge from public.execution_charges c where c.owner_id = u and c.day = shift.day
      and c.id = case when command = 'start' then nullif(payload->>'charge_id', '')::uuid else target end;
    if not found then raise exception 'Deadline not found' using errcode = '22023'; end if;
  end if;
  -- A forgotten day can only be judged: seal or cancel what happened, then clock out.
  if shift.day < today and command not in ('seal', 'unseal', 'cancel') then raise exception 'Judge the forgotten day first' using errcode = '22023'; end if;

  if command = 'add_charge' then
    if exists(select 1 from public.execution_charges c where c.owner_id = u and c.id = target) then return public.get_execution_shift(); end if;
    if (select count(*) from public.execution_charges c where c.owner_id = u and c.day = shift.day and c.status <> 'cancelled') >= 3 then
      raise exception 'Three deadlines at most' using errcode = '22023';
    end if;
    insert into public.execution_charges(id, owner_id, day, title, due_at)
      values (target, u, shift.day, btrim(payload->>'title'), app_private.shift_due(shift.day, payload->>'due'));
  elsif command = 'seal' then
    if charge.status not in ('locked', 'sealed') then raise exception 'Deadline is closed' using errcode = '22023'; end if;
    update public.execution_charges set status = 'sealed', sealed_at = coalesce(sealed_at, tick) where id = charge.id;
    update public.execution_sittings set ended_at = tick where owner_id = u and charge_id = charge.id and ended_at is null;
  elsif command = 'unseal' then
    if charge.status not in ('locked', 'sealed') then raise exception 'Deadline is closed' using errcode = '22023'; end if;
    update public.execution_charges set status = 'locked', sealed_at = null where id = charge.id;
  elsif command = 'cancel' then
    if charge.status = 'cancelled' then return public.get_execution_shift(); end if;
    if charge.status <> 'locked' then raise exception 'Deadline is closed' using errcode = '22023'; end if;
    if coalesce(btrim(payload->>'reason'), '') = '' then raise exception 'A reason is needed' using errcode = '22023'; end if;
    update public.execution_charges set status = 'cancelled', cancel_reason = btrim(payload->>'reason') where id = charge.id;
    update public.execution_sittings set ended_at = tick where owner_id = u and charge_id = charge.id and ended_at is null;
  elsif command = 'start' then
    if exists(select 1 from public.execution_sittings x where x.owner_id = u and x.id = target) then return public.get_execution_shift(); end if;
    minutes := (payload->>'minutes')::integer;
    if charge.status <> 'locked' or minutes is null or minutes not between 5 and 180 then raise exception 'Invalid sitting' using errcode = '22023'; end if;
    update public.execution_blocks set returned_at = tick where owner_id = u and returned_at is null;
    update public.execution_sittings set ended_at = tick where owner_id = u and ended_at is null;
    insert into public.execution_sittings(id, owner_id, day, charge_id, started_at, ends_at)
      values (target, u, shift.day, charge.id, tick, tick + make_interval(mins => minutes));
  elsif command = 'stop' then
    update public.execution_sittings set ended_at = tick where owner_id = u and id = target and ended_at is null;
  elsif command = 'block' then
    if exists(select 1 from public.execution_blocks b where b.owner_id = u and b.id = target) then return public.get_execution_shift(); end if;
    minutes := (payload->>'minutes')::integer;
    if exists(select 1 from public.execution_blocks b where b.owner_id = u and b.returned_at is null) then raise exception 'Already parked' using errcode = '22023'; end if;
    insert into public.execution_blocks(id, owner_id, day, charge_id, state, remedy, created_at, parked_minutes, parked_until, returned_at)
      values (target, u, shift.day,
        (select x.charge_id from public.execution_sittings x where x.owner_id = u and x.day = shift.day order by x.started_at desc limit 1),
        btrim(payload->>'state'), btrim(payload->>'remedy'), tick, minutes, tick + make_interval(mins => minutes), case when minutes is null then tick end);
    if minutes is not null then update public.execution_sittings set ended_at = tick where owner_id = u and ended_at is null; end if;
  elsif command = 'return' then
    update public.execution_blocks set returned_at = tick where owner_id = u and id = target and returned_at is null;
  else raise exception 'Unknown command' using errcode = '22023';
  end if;
  return public.get_execution_shift();
end $$;

-- What the executioner has to say right now. Only the sender calls this; each row is recorded before it is returned.
--   park:    parking ran out: at 0, 5, 10 and 15 minutes over, then every 15 minutes, the last one at 120.
--   sitting: the time given at the start is up.
--   due:     a deadline within the hour that was never started.
create or replace function public.claim_execution_shift_batch(check_at timestamptz default now())
returns table (owner_id uuid, kind text, ref uuid, title text, parked_minutes integer, over_minutes integer, due_title text, due_minutes integer)
language plpgsql security definer set search_path = '' as $$
begin
  return query
    with live as materialized (
      select s.owner_id, s.day from public.execution_shifts s
      where s.clock_out is null and s.day = app_private.workday(check_at) and app_private.user_can_access(s.owner_id, 'execution-tracker')
    ), late as (
      select b.id, floor(extract(epoch from check_at - b.parked_until) / 60)::integer as over
      from public.execution_blocks b join live l on l.owner_id = b.owner_id and l.day = b.day
      where b.returned_at is null and b.parked_until <= check_at
      for update of b skip locked
    ), step as (
      select late.id, late.over, case when late.over < 15 then late.over / 5 + 1 else 4 + (least(late.over, 120) - 15) / 15 end as nags from late
    ), nagged as (
      update public.execution_blocks b set nags = step.nags from step where b.id = step.id and b.nags < step.nags
      returning b.owner_id, b.id, b.remedy, b.parked_minutes, step.over
    ), over_time as (
      update public.execution_sittings x set told_at = check_at from live l, public.execution_charges c
      where x.owner_id = l.owner_id and x.day = l.day and x.ended_at is null and x.told_at is null and x.ends_at <= check_at and c.id = x.charge_id
      returning x.owner_id, x.id, c.title, floor(extract(epoch from check_at - x.ends_at) / 60)::integer as over
    ), unstarted as (
      update public.execution_charges c set reminded_at = check_at from live l
      where c.owner_id = l.owner_id and c.day = l.day and c.status = 'locked' and c.reminded_at is null
        and c.due_at > check_at and c.due_at <= check_at + interval '1 hour'
        and not exists(select 1 from public.execution_sittings x where x.charge_id = c.id)
      returning c.owner_id, c.id, c.title, ceil(extract(epoch from c.due_at - check_at) / 60)::integer as left_minutes
    )
    select n.owner_id, 'park'::text, n.id, n.remedy, n.parked_minutes, n.over, d.title,
        ceil(extract(epoch from d.due_at - check_at) / 60)::integer
      from nagged n left join lateral (select c.title, c.due_at from public.execution_charges c join live l on l.owner_id = c.owner_id and l.day = c.day
        where c.owner_id = n.owner_id and c.status = 'locked' order by c.due_at limit 1) d on true
    union all select o.owner_id, 'sitting', o.id, o.title, null, o.over, null, null from over_time o
    union all select r.owner_id, 'due', r.id, r.title, null, null, r.title, r.left_minutes from unstarted r;
end $$;

-- The daily "tasks" notice now counts today's unsealed deadlines; old tasks no longer nag.
create or replace function public.push_context(owner_ids uuid[], target_day date)
returns table (owner_id uuid, open_tasks bigint, routines_left bigint, keeper jsonb, wallet jsonb)
language sql stable security definer set search_path = '' as $$
  select o.id,
    (select count(*) from public.execution_charges c join public.execution_shifts s on s.owner_id = c.owner_id and s.day = c.day
      where c.owner_id = o.id and c.status = 'locked' and s.clock_out is null and s.day = target_day),
    (select count(*) from public.execution_routines r
      where r.owner_id = o.id and not r.archived and r.created_on <= target_day
        and not exists (select 1 from public.execution_routine_checks c
          where c.owner_id = o.id and c.routine_id = r.id and c.day = target_day)),
    (select g.workspace from public.goal_keeper_workspaces g where g.owner_id = o.id),
    (select w.workspace from public.meta_wallet_workspaces w where w.owner_id = o.id)
  from unnest(owner_ids) as o(id)
$$;

revoke all on function app_private.workday(timestamptz), app_private.shift_due(date, text) from public, anon, authenticated;
revoke all on function public.get_execution_shift(), public.change_execution_shift(text, jsonb) from public, anon;
grant execute on function public.get_execution_shift(), public.change_execution_shift(text, jsonb) to authenticated;
revoke all on function public.claim_execution_shift_batch(timestamptz), public.push_context(uuid[], date) from public, anon, authenticated;
grant execute on function public.claim_execution_shift_batch(timestamptz), public.push_context(uuid[], date) to service_role;

commit;
