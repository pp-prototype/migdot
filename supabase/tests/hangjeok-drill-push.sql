-- 1일 1극기 notices (202612240005_hangjeok_drill_push.sql).
begin;
insert into auth.users(id, email) values
  ('d5000000-0000-4000-8000-000000000001', 'drill-one@example.invalid'), ('d5000000-0000-4000-8000-000000000002', 'drill-two@example.invalid');
insert into public.app_members(user_id, role, active) values
  ('d5000000-0000-4000-8000-000000000001', 'member', true), ('d5000000-0000-4000-8000-000000000002', 'member', true);
insert into public.app_module_grants(user_id, module_id) values ('d5000000-0000-4000-8000-000000000001', 'hangjeok');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'd5000000-0000-4000-8000-000000000001', true);
select public.enable_push('https://fcm.googleapis.com/fcm/send/drill-one', repeat('D', 87), repeat('D', 22));
select public.set_push_preference('drill-evening', true, time '20:30');
select public.set_push_preference('morning', false, time '08:00');
insert into public.hangjeok_workspaces(revision, workspace) values (gen_random_uuid(),
  '{"version":1,"settings":{},"purpose":{},"rules":[],"logs":[],"days":[],"measurements":[{"weightKg":80}],"ports":[],"arrivals":[],"returns":[],"reviews":[],"training":{"version":1,"meals":[]}}');
do $$ begin
  assert not has_function_privilege(current_user, 'public.drill_context(uuid[])', 'execute'), 'only the sender reads it';
end $$;
select set_config('request.jwt.claim.sub', 'd5000000-0000-4000-8000-000000000002', true);
do $$ begin
  begin
    perform public.set_push_preference('drill-return', true, time '08:00');
    raise exception 'setting without the app unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role service_role;
do $$
declare kinds text[]; row record;
begin
  select array_agg(c.kind) into kinds from public.claim_push_batch('2026-12-23 23:00Z') c;
  assert kinds = array['drill-return'], 'morning return at 08:00';
  assert (select count(*) from public.claim_push_batch('2026-12-24 11:00Z')) = 0, 'moved to 20:30';
  select array_agg(c.kind) into kinds from public.claim_push_batch('2026-12-24 11:30Z') c;
  assert kinds = array['drill-evening'];
  select * into strict row from public.drill_context(array['d5000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000002']::uuid[]);
  assert row.training->>'version' = '1' and not row.training ? 'measurements';
end $$;
reset role;
rollback;
