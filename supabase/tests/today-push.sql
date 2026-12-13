-- Main-page push settings and the five-kind claim (202612130004_today_push.sql).
begin;

insert into auth.users(id, email) values
  ('c1000000-0000-4000-8000-000000000001', 'today-push-one@example.invalid'),
  ('c1000000-0000-4000-8000-000000000002', 'today-push-two@example.invalid'),
  ('c1000000-0000-4000-8000-000000000003', 'today-push-out@example.invalid');
insert into public.app_members(user_id, role, active) values
  ('c1000000-0000-4000-8000-000000000001', 'member', true),
  ('c1000000-0000-4000-8000-000000000002', 'member', true),
  ('c1000000-0000-4000-8000-000000000003', 'member', false);
insert into public.app_module_grants(user_id, module_id) values
  ('c1000000-0000-4000-8000-000000000001', 'execution-tracker'),
  ('c1000000-0000-4000-8000-000000000001', 'goal-keeper');

set local role anon;
do $$ begin
  begin
    perform public.enable_push('https://fcm.googleapis.com/fcm/send/today-anon', repeat('A', 87), repeat('A', 22));
    raise exception 'anonymous subscribe unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
-- Not approved: cannot subscribe.
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000003', true);
do $$ begin
  begin
    perform public.enable_push('https://fcm.googleapis.com/fcm/send/today-out', repeat('A', 87), repeat('A', 22));
    raise exception 'inactive member subscribe unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;

-- Approved without any app: the morning summary still needs a device.
select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000002', true);
select public.enable_push('https://fcm.googleapis.com/fcm/send/today-two', repeat('B', 87), repeat('B', 22));
do $$ begin
  assert public.has_push_subscription('https://fcm.googleapis.com/fcm/send/today-two');
  begin
    perform public.set_push_preference('goal-review', false, time '12:00');
    raise exception 'setting another app''s notice unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  perform public.set_push_preference('morning', true, time '07:30');
end $$;

select set_config('request.jwt.claim.sub', 'c1000000-0000-4000-8000-000000000001', true);
select public.enable_push('https://web.push.apple.com/today-one', repeat('C', 87), repeat('C', 22));
select public.set_push_preference('goal-review', false, time '12:00');
select public.set_push_preference('tasks', true, time '09:00');
select public.set_push_preference('tasks', true, time '09:05');
do $$ begin
  assert public.has_push_subscription('https://web.push.apple.com/today-one');
  assert not public.has_push_subscription('https://fcm.googleapis.com/fcm/send/today-two'), 'another member''s device';
  assert (select count(*) from public.push_preferences) = 2, 'only own settings are visible';
  assert (select send_at from public.push_preferences where kind = 'tasks') = time '09:05', 'saving again updates';
  assert not has_function_privilege(current_user, 'public.claim_push_batch(timestamptz)', 'execute');
  assert not has_function_privilege(current_user, 'public.push_context(uuid[],date)', 'execute');
  assert not has_table_privilege(current_user, 'public.push_preferences', 'insert');
  begin
    perform public.set_push_preference('wallet-evening', true, time '20:00');
    raise exception 'meta wallet notice without access unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.set_push_preference('weekly', true, time '20:00');
    raise exception 'unknown kind unexpectedly allowed';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.set_push_preference('morning', true, time '08:03');
    raise exception 'time off the five-minute grid unexpectedly allowed';
  exception when check_violation then null; end;
end $$;
reset role;

insert into public.execution_tasks(owner_id, title, original_date, scheduled_date, status) values
  ('c1000000-0000-4000-8000-000000000001', 'Today', '2026-12-14', '2026-12-14', 'open'),
  ('c1000000-0000-4000-8000-000000000001', 'Carried', '2026-12-13', '2026-12-13', 'open'),
  ('c1000000-0000-4000-8000-000000000001', 'Tomorrow', '2026-12-15', '2026-12-15', 'open');
insert into public.execution_routines(owner_id, title, created_on, archived) values
  ('c1000000-0000-4000-8000-000000000001', 'Left', '2026-12-01', false),
  ('c1000000-0000-4000-8000-000000000001', 'Done', '2026-12-01', false);
insert into public.execution_routine_checks(owner_id, routine_id, day)
  select owner_id, id, date '2026-12-14' from public.execution_routines where title = 'Done' and owner_id = 'c1000000-0000-4000-8000-000000000001';
insert into public.goal_keeper_workspaces(owner_id, revision, workspace) values
  ('c1000000-0000-4000-8000-000000000001', 'c1000000-0000-4000-8000-0000000000aa',
   '{"version":1,"settings":{"activeLimit":3},"areas":[],"goals":[{"id":"g"}],"measures":[],"progress":[],"projects":[],"tasks":[],"reviews":[]}');

set local role service_role;
do $$
declare rows_found int; one record;
begin
  -- 2026-12-14 07:30 Seoul: only member two moved the morning summary earlier.
  select * into strict one from public.claim_push_batch('2026-12-13 22:30Z');
  assert one.owner_id = 'c1000000-0000-4000-8000-000000000002' and one.kind = 'morning' and one.day = date '2026-12-14';
  assert one.modules = '{}'::text[], 'no apps for member two';
  -- 08:00: member one's default morning, with the apps the notices may read.
  select * into strict one from public.claim_push_batch('2026-12-13 23:00Z');
  assert one.owner_id = 'c1000000-0000-4000-8000-000000000001' and one.kind = 'morning';
  assert one.modules = array['execution-tracker', 'goal-keeper'], 'modules: ' || one.modules::text;
  assert (select count(*) from public.claim_push_batch('2026-12-13 23:05Z')) = 0, 'sent once a day';
  -- 09:05 custom tasks time; the window stays open for 24 minutes and closes at the 25th.
  assert (select count(*) from public.claim_push_batch('2026-12-14 00:04Z')) = 0, 'not before its time';
  select count(*) into rows_found from public.claim_push_batch('2026-12-14 00:29Z');
  assert rows_found = 1, 'late cron still sends within the window';
  -- 12:00: goal review is turned off; member two has no Goal Keeper.
  assert (select count(*) from public.claim_push_batch('2026-12-14 03:00Z')) = 0;
  -- 20:00 wallet: nobody has Meta Wallet.
  assert (select count(*) from public.claim_push_batch('2026-12-14 11:00Z')) = 0;
  -- 21:25 is outside the routines window; 21:24 is not.
  assert (select count(*) from public.claim_push_batch('2026-12-14 12:25Z')) = 0;
  select * into strict one from public.claim_push_batch('2026-12-14 12:24Z');
  assert one.kind = 'routines';
end
$$;
do $$
declare ctx record;
begin
  select * into strict ctx from public.push_context(array['c1000000-0000-4000-8000-000000000001'::uuid], date '2026-12-14');
  assert ctx.open_tasks = 2, 'today and carried over, not tomorrow';
  assert ctx.routines_left = 1;
  assert ctx.keeper->'goals'->0->>'id' = 'g' and ctx.wallet is null;
end
$$;
reset role;
-- A send recorded by the old claim (tasks/routines) is not sent again by the new one.
insert into public.execution_push_deliveries(subscription_id, day, kind)
  select id, date '2026-12-15', 'tasks' from public.execution_push_subscriptions where endpoint = 'https://web.push.apple.com/today-one';
set local role service_role;
do $$ begin
  assert (select count(*) from public.claim_push_batch('2026-12-15 00:05Z')) = 0;
end $$;
reset role;

-- Losing approval stops every notice.
update public.app_members set active = false where user_id = 'c1000000-0000-4000-8000-000000000002';
set local role service_role;
do $$ begin
  assert (select count(*) from public.claim_push_batch('2026-12-15 22:30Z')) = 0;
end $$;
reset role;

rollback;
