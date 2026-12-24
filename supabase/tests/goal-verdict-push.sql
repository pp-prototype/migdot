-- 목표 설계실: the noon review is retired; one evening notice asks for the verdict (run after 202612240007).
begin;
insert into auth.users(id, email) values ('d7000000-0000-4000-8000-000000000001', 'goal-push@example.invalid');
insert into public.app_members(user_id) values ('d7000000-0000-4000-8000-000000000001');
insert into public.app_module_grants(user_id, module_id) values ('d7000000-0000-4000-8000-000000000001', 'goal-keeper');
-- Set before the notice was retired: the row stays, and nothing is sent for it.
insert into public.push_preferences(owner_id, kind, enabled, send_at) values ('d7000000-0000-4000-8000-000000000001', 'goal-review', true, '12:00');
select set_config('request.jwt.claim.sub', 'd7000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select public.enable_push('https://fcm.googleapis.com/fcm/send/goal-push', repeat('D', 87), repeat('D', 22));
select public.set_push_preference('morning', false, time '08:00');
select public.set_push_preference('goal-verdict', true, time '19:00');
-- The studio's designs live beside the old lists, and the stored-record check accepts them.
insert into public.goal_keeper_workspaces(revision, workspace) values ('d7000000-0000-4000-8000-000000000002',
  '{"version":1,"settings":{"activeLimit":3},"areas":[],"goals":[],"measures":[],"progress":[],"projects":[],"tasks":[],"reviews":[],"studio":{"designs":[{"id":"a","title":"t"}]}}');
do $$ begin
  begin
    perform public.set_push_preference('goal-review', true, time '12:00');
    raise exception 'retired noon review unexpectedly allowed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  assert (select array_agg(kind) from app_private.push_kinds() where module_id = 'goal-keeper') = array['goal-verdict'];
  assert (select count(*) from app_private.push_kinds()) = 9, 'other notices are kept';
end $$;
set local role service_role;
do $$
declare kinds text[];
begin
  assert (select count(*) from public.claim_push_batch('2026-12-24 03:00Z')) = 0, 'no notice at noon';
  select array_agg(c.kind) into kinds from public.claim_push_batch('2026-12-24 10:00Z') c;
  assert kinds = array['goal-verdict'], 'verdict at 19:00';
end $$;
reset role;
rollback;
