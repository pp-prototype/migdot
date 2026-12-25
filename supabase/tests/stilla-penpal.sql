-- 스틸라 postcards written ahead (run after 202612260002).
begin;
insert into auth.users(id, email) values ('a9000000-0000-4000-8000-000000000001', 'pen@example.invalid'), ('a9000000-0000-4000-8000-000000000002', 'pal@example.invalid');
insert into public.app_members(user_id) values ('a9000000-0000-4000-8000-000000000001'), ('a9000000-0000-4000-8000-000000000002');
insert into public.app_module_grants(user_id, module_id) select id, 'stilla' from auth.users where id::text like 'a9000000%';
create function pg_temp.with_mail(mail jsonb) returns jsonb language sql as $$
  select jsonb_build_object('words', '[]'::jsonb, 'examples', '[]'::jsonb, 'connections', '[]'::jsonb, 'reviews', '[]'::jsonb, 'session', null,
    'penpal', jsonb_build_object('friend', '{"name":"x"}'::jsonb, 'mail', mail));
$$;
insert into public.stilla_workspaces(owner_id, revision, workspace) values ('a9000000-0000-4000-8000-000000000001', gen_random_uuid(), pg_temp.with_mail('[]'));
do $$
declare
  me uuid := 'a9000000-0000-4000-8000-000000000001';
  day date := '2026-12-26';
  due int; item uuid;
begin
  select count(*) into due from public.stilla_due(day); assert due = 0, 'nothing before the first postcard';
  update public.stilla_workspaces set workspace = pg_temp.with_mail('[{"day":"2026-12-25"}]') where owner_id = me;
  select count(*) into due from public.stilla_due(day); assert due = 0, 'an unread postcard waits alone';
  update public.stilla_workspaces set workspace = pg_temp.with_mail('[{"day":"2026-12-18","readAt":1}]') where owner_id = me;
  select count(*) into due from public.stilla_due(day); assert due = 0, 'nothing is written for someone who is away';
  update public.stilla_workspaces set workspace = pg_temp.with_mail('[{"day":"2026-12-26","readAt":1}]') where owner_id = me;
  select count(*) into due from public.stilla_due(day); assert due = 0, 'one a day';
  update public.stilla_workspaces set workspace = pg_temp.with_mail('[{"day":"2026-12-19","readAt":1}]') where owner_id = me;
  select count(*) into due from public.stilla_due(day); assert due = 1, 'written ahead';
  item := public.queue_ai_job(me, 'stilla', 'stilla-postcard', '{"secret":1}', day);
  select count(*) into due from public.stilla_due(day); assert due = 0, 'queued once';
  perform public.mark_ai_queue(item, 'done', null, null, '{"text":["a"]}');
end $$;
select set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $$ begin
  assert public.take_stilla_postcard('2026-12-26') is null, 'someone else''s postcard';
  begin perform public.stilla_due('2026-12-26'); raise exception 'browser listed workspaces';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', 'a9000000-0000-4000-8000-000000000001', true);
do $$ begin
  assert public.take_stilla_postcard('2026-12-25') is null, 'another day';
  assert public.take_stilla_postcard('2026-12-26')->'text'->>0 = 'a', 'mine';
  assert public.take_stilla_postcard('2026-12-26') is null, 'handed over once';
end $$;
reset role;
do $$
declare me uuid := 'a9000000-0000-4000-8000-000000000001'; item uuid;
begin
  assert (select input = '{}' from public.ai_queue where owner_id = me), 'forgotten after handing over';
  item := public.queue_ai_job(me, 'stilla', 'stilla-postcard', '{"secret":1}', '2026-12-27');
  perform public.mark_ai_queue(item, 'done', null, null, '{"text":["b"]}');
  perform public.stilla_due('2026-12-28');
  assert (select input = '{}' and answer is null from public.ai_queue where id = item), 'never opened: forgotten the next day';
end $$;
delete from public.app_module_grants where user_id = 'a9000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  begin perform public.take_stilla_postcard('2026-12-26'); raise exception 'revoked member took a postcard';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
