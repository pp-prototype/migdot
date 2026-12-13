-- "Today" push notifications set from the main page (docs/meetings/2026-12-13-today-push-design.md).
-- Five daily notices with a per-user on/off and time; subscribing needs approval only, not the executioner.
-- Keeps the execution_push_* tables (renaming would break functions that use them while running) and
-- the old claim_execution_push_batch / *_execution_push functions until the new sender is deployed:
-- both claims record sends in the same table, so a day that switches over is not sent twice.
-- Needs 202611220003_execution_push.sql. Safe to re-run.
begin;

alter table public.execution_push_deliveries drop constraint if exists execution_push_deliveries_kind_check;
alter table public.execution_push_deliveries add constraint execution_push_deliveries_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines'));

create table if not exists public.push_preferences (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines')),
  enabled boolean not null,
  send_at time not null check (extract(second from send_at) = 0 and extract(minute from send_at)::int % 5 = 0),
  primary key (owner_id, kind)
);
alter table public.push_preferences enable row level security;
revoke all on public.push_preferences from public, anon, authenticated;
grant select on public.push_preferences to authenticated;
drop policy if exists read_own_push_preferences on public.push_preferences;
create policy read_own_push_preferences on public.push_preferences for select to authenticated
  using (owner_id = (select auth.uid()));

-- Kind → module it needs (null: any approved member) and default time. The app repeats these in src/shared/push/kinds.ts.
create or replace function app_private.push_kinds()
returns table (kind text, module_id text, default_at time) language sql immutable set search_path = '' as $$
  values ('morning', null::text, time '08:00'), ('goal-review', 'goal-keeper', time '12:00'),
    ('tasks', 'execution-tracker', time '17:00'), ('wallet-evening', 'meta-wallet', time '20:00'),
    ('routines', 'execution-tracker', time '21:00')
$$;

-- can_access_module for a given user, for the sender (no auth.uid there).
create or replace function app_private.user_can_access(target_user uuid, target_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.app_members m
    join public.app_modules a on a.module_id = target_module and a.enabled
    where m.user_id = target_user and m.active
      and (m.role = 'owner' or exists(select 1 from public.app_module_grants g
        where g.user_id = m.user_id and g.module_id = a.module_id)))
$$;

create or replace function app_private.is_active_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.app_members where user_id = (select auth.uid()) and active)
$$;

create or replace function public.has_push_subscription(push_endpoint text) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.is_active_member() and exists (
    select 1 from public.execution_push_subscriptions
    where endpoint = push_endpoint and owner_id = auth.uid()
  )
$$;

create or replace function public.enable_push(push_endpoint text, encryption_key text, browser_secret text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not app_private.is_active_member() then
    raise exception 'Approved membership required' using errcode = '42501';
  end if;
  insert into public.execution_push_subscriptions as existing (owner_id, endpoint, p256dh, auth_key)
    values (auth.uid(), push_endpoint, encryption_key, browser_secret)
  on conflict (endpoint) do update set owner_id = excluded.owner_id
    where existing.p256dh = excluded.p256dh and existing.auth_key = excluded.auth_key;
  if not found then raise exception 'Subscription keys do not match' using errcode = '22023'; end if;
end
$$;

create or replace function public.disable_push(push_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.execution_push_subscriptions where endpoint = push_endpoint and owner_id = auth.uid()
$$;

create or replace function public.set_push_preference(push_kind text, is_enabled boolean, at_time time) returns void
language plpgsql security definer set search_path = '' as $$
declare needed text;
begin
  if auth.uid() is null or not app_private.is_active_member() then
    raise exception 'Approved membership required' using errcode = '42501';
  end if;
  select k.module_id into needed from app_private.push_kinds() k where k.kind = push_kind;
  if not found or is_enabled is null or at_time is null then
    raise exception 'Unknown push setting' using errcode = '22023';
  end if;
  if needed is not null and not public.can_access_module(needed) then
    raise exception 'Module access required' using errcode = '42501';
  end if;
  insert into public.push_preferences(owner_id, kind, enabled, send_at)
    values (auth.uid(), push_kind, is_enabled, at_time)
  on conflict (owner_id, kind) do update set enabled = excluded.enabled, send_at = excluded.send_at;
end
$$;

-- Only the sender calls this, every five minutes. Returns each (device, kind) whose time came within
-- the last 25 minutes and that has not been sent today, and records the send before returning it.
create or replace function public.claim_push_batch(send_at timestamptz default now())
returns table (subscription_id uuid, owner_id uuid, endpoint text, p256dh text, auth_key text, kind text, day date, modules text[])
language plpgsql security definer set search_path = '' as $$
declare
  local_time timestamp := send_at at time zone 'Asia/Seoul';
  today date := local_time::date;
  now_minute int := extract(hour from local_time)::int * 60 + extract(minute from local_time)::int;
begin
  delete from public.execution_push_deliveries d where d.day < today - 30;
  return query
    with due as materialized (
      select s.id, s.owner_id, s.endpoint, s.p256dh, s.auth_key, k.kind
      from public.execution_push_subscriptions s
      join public.app_members m on m.user_id = s.owner_id and m.active
      cross join app_private.push_kinds() k
      left join public.push_preferences p on p.owner_id = s.owner_id and p.kind = k.kind
      where coalesce(p.enabled, true)
        and now_minute - (extract(hour from coalesce(p.send_at, k.default_at))::int * 60
          + extract(minute from coalesce(p.send_at, k.default_at))::int) between 0 and 24
        and (k.module_id is null or app_private.user_can_access(s.owner_id, k.module_id))
        and not exists (
          select 1 from public.execution_push_deliveries d
          where d.subscription_id = s.id and d.day = today and d.kind = k.kind
        )
      order by s.id, k.kind
      limit 200
      for update of s skip locked
    ), claimed as (
      insert into public.execution_push_deliveries(subscription_id, day, kind)
      select due.id, today, due.kind from due
      on conflict on constraint execution_push_deliveries_pkey do nothing
      returning execution_push_deliveries.subscription_id, execution_push_deliveries.kind
    )
    select due.id, due.owner_id, due.endpoint, due.p256dh, due.auth_key, due.kind, today,
      array(select x from unnest(array['execution-tracker', 'goal-keeper', 'meta-wallet']) x
        where app_private.user_can_access(due.owner_id, x))
    from due join claimed c on c.subscription_id = due.id and c.kind = due.kind;
end
$$;

-- What the notices need for each claimed user on the given day.
create or replace function public.push_context(owner_ids uuid[], target_day date)
returns table (owner_id uuid, open_tasks bigint, routines_left bigint, keeper jsonb, wallet jsonb)
language sql stable security definer set search_path = '' as $$
  select o.id,
    (select count(*) from public.execution_tasks t
      where t.owner_id = o.id and t.status = 'open' and t.scheduled_date <= target_day),
    (select count(*) from public.execution_routines r
      where r.owner_id = o.id and not r.archived and r.created_on <= target_day
        and not exists (select 1 from public.execution_routine_checks c
          where c.owner_id = o.id and c.routine_id = r.id and c.day = target_day)),
    (select g.workspace from public.goal_keeper_workspaces g where g.owner_id = o.id),
    (select w.workspace from public.meta_wallet_workspaces w where w.owner_id = o.id)
  from unnest(owner_ids) as o(id)
$$;

revoke all on function app_private.push_kinds(), app_private.user_can_access(uuid, text), app_private.is_active_member() from public, anon, authenticated;
grant execute on function app_private.is_active_member() to authenticated;
revoke all on function public.has_push_subscription(text), public.enable_push(text, text, text), public.disable_push(text),
  public.set_push_preference(text, boolean, time) from public, anon;
grant execute on function public.has_push_subscription(text), public.enable_push(text, text, text), public.disable_push(text),
  public.set_push_preference(text, boolean, time) to authenticated;
revoke all on function public.claim_push_batch(timestamptz), public.push_context(uuid[], date) from public, anon, authenticated;
grant execute on function public.claim_push_batch(timestamptz), public.push_context(uuid[], date) to service_role;

commit;
