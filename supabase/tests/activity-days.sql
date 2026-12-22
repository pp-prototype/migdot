\set ON_ERROR_STOP on
-- Daily dots: backfill, the statement triggers, privacy and what does not count.
do $$ begin
 assert (select array_agg(day::text || ' ' || module_id order by day, module_id) from public.app_activity_days
   where user_id = '66666666-6666-4666-8666-666666666666')
   = array['2026-12-01 execution-tracker', '2026-12-02 execution-tracker', '2026-12-03 post-it-learner'],
   'backfill must use the Korean day of each existing record';
end $$;

-- Work done without a signed-in account (cron, service role) never counts.
select set_config('request.jwt.claim.sub','',false);
insert into public.execution_days(owner_id, day) values ('66666666-6666-4666-8666-666666666666','2026-12-10');
do $$ begin assert (select count(*) from public.app_activity_days where user_id = '66666666-6666-4666-8666-666666666666') = 3, 'server writes must not count'; end $$;

-- A save by the signed-in account marks today for that app; more saves the same day keep one row.
create temporary table dots_before as select coalesce((select saves from public.app_activity_days
  where user_id = '11111111-1111-4111-8111-111111111111' and module_id = 'post-it-learner' and day = (now() at time zone 'Asia/Seoul')::date), 0) as saves;
grant select on dots_before to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.learning_topics(id, owner_id, name) values ('66666666-0000-4000-8000-000000000002', auth.uid(), 'Dots topic');
update public.learning_topics set name = 'Dots topic 2' where id = '66666666-0000-4000-8000-000000000002';
insert into public.learning_notes(id, owner_id, topic_id, title, body) values ('66666666-0000-4000-8000-000000000003', auth.uid(), '66666666-0000-4000-8000-000000000002', 'Dot', 'One minute');
do $$ begin
 assert (select saves from public.app_activity_days where module_id = 'post-it-learner' and day = (now() at time zone 'Asia/Seoul')::date)
   > (select saves from dots_before) + 2, 'each saving statement must count on today''s row';
 assert not exists(select 1 from public.app_activity_days where user_id <> auth.uid()), 'other accounts'' days must stay private';
 begin insert into public.app_activity_days(user_id, day, module_id) values (auth.uid(), '2026-01-01', 'stilla'); raise exception 'direct insert unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin update public.app_activity_days set saves = 99; raise exception 'direct update unexpectedly allowed'; exception when insufficient_privilege then null; end;
end $$;
-- Deleting is not a record.
create temporary table dots_kept as select saves from public.app_activity_days where module_id = 'post-it-learner' and day = (now() at time zone 'Asia/Seoul')::date;
delete from public.learning_notes where id = '66666666-0000-4000-8000-000000000003';
do $$ begin
 assert (select saves from public.app_activity_days where module_id = 'post-it-learner' and day = (now() at time zone 'Asia/Seoul')::date)
   = (select saves from dots_kept), 'deletes must not count';
end $$;
do $$ declare days jsonb := public.get_activity_days(); begin
 assert days->-1 @> jsonb_build_object('day', (now() at time zone 'Asia/Seoul')::date, 'modules', jsonb_build_array('post-it-learner'));
end $$;
select set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',false);
do $$ begin
 assert public.get_activity_days() = '[{"day":"2026-12-01","modules":["execution-tracker"]},{"day":"2026-12-02","modules":["execution-tracker"]},{"day":"2026-12-03","modules":["post-it-learner"]}]'::jsonb, 'days must come back one per day, oldest first';
end $$;
reset role;

set role anon;
do $$ begin begin perform public.get_activity_days(); raise exception 'anon days unexpectedly allowed'; exception when insufficient_privilege then null; end; end $$;
do $$ begin begin perform * from public.app_activity_days; raise exception 'anon activity unexpectedly readable'; exception when insufficient_privilege then null; end; end $$;
reset role;
select set_config('request.jwt.claim.sub','',false);
