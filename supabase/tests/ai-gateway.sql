-- AI budget, daily cap and overnight queue (run after 202612260001).
begin;
insert into auth.users(id, email) values
  ('a8000000-0000-4000-8000-000000000001', 'ai-owner@example.invalid'),
  ('a8000000-0000-4000-8000-000000000002', 'ai-member@example.invalid'),
  ('a8000000-0000-4000-8000-000000000003', 'ai-stranger@example.invalid');
insert into public.app_members(user_id, role) values
  ('a8000000-0000-4000-8000-000000000001', 'owner'), ('a8000000-0000-4000-8000-000000000002', 'member');
insert into public.app_module_grants(user_id, module_id) values ('a8000000-0000-4000-8000-000000000002', 'post-it-learner');

set local role authenticated;
do $$ begin
  begin perform 1 from public.ai_calls; raise exception 'ledger readable by a browser';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.ai_queue; raise exception 'queue readable by a browser';
  exception when insufficient_privilege then null; end;
  begin perform public.claim_ai_call('a8000000-0000-4000-8000-000000000002', 'post-it-learner', 'j', 'm', 1); raise exception 'browser reserved budget';
  exception when insufficient_privilege then null; end;
  begin perform public.queue_ai_job('a8000000-0000-4000-8000-000000000002', 'post-it-learner', 'j', '{}', current_date); raise exception 'browser queued a job';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

update public.ai_limits set daily_calls = 2, monthly_micros = 1000;
do $$
declare
  owner uuid := 'a8000000-0000-4000-8000-000000000001';
  member uuid := 'a8000000-0000-4000-8000-000000000002';
  stranger uuid := 'a8000000-0000-4000-8000-000000000003';
  first uuid; second uuid; got jsonb;
begin
  assert public.claim_ai_call(stranger, 'post-it-learner', 'j', 'm', 1)->>'blocked' = 'no-grant', 'unapproved account';
  assert public.claim_ai_call(member, 'execution-tracker', 'j', 'm', 1)->>'blocked' = 'no-grant', 'ungranted module';
  assert public.claim_ai_call(member, null, 'j', 'm', 1)->>'blocked' = 'no-grant', 'owner-only job';
  first := (public.claim_ai_call(member, 'post-it-learner', 'j', 'm', 900)->>'id')::uuid;
  assert first is not null, 'first call allowed';
  assert public.claim_ai_call(owner, null, 'j', 'm', 200)->>'blocked' = 'monthly-limit', 'reservations count for everyone';
  perform public.finish_ai_call(first, 'done', 'served', 100, 10, 20, 0, 0);
  assert (select cost_micros = 100 and model = 'served' and output_tokens = 20 from public.ai_calls where id = first), 'real cost replaces the reservation';
  -- Finishing twice changes nothing.
  perform public.finish_ai_call(first, 'failed', null, 0);
  assert (select status = 'done' and cost_micros = 100 from public.ai_calls where id = first), 'finished once';
  -- A free failure does not use up the day, one that may have been billed does.
  second := (public.claim_ai_call(member, 'post-it-learner', 'j', 'm', 5)->>'id')::uuid;
  perform public.finish_ai_call(second, 'failed', null, 0);
  second := (public.claim_ai_call(member, 'post-it-learner', 'j', 'm', 5)->>'id')::uuid;
  assert second is not null, 'free failure not counted';
  perform public.finish_ai_call(second, 'failed');
  assert (select cost_micros from public.ai_calls where id = second) = 5, 'unknown cost keeps the reservation';
  assert public.claim_ai_call(member, 'post-it-learner', 'j', 'm', 5)->>'blocked' = 'daily-limit', 'daily cap';
  assert public.claim_ai_call(owner, null, 'j', 'm', 5) ? 'id', 'the cap is per account';
  -- Last month's spending is over.
  update public.ai_calls set day = (date_trunc('month', now() at time zone 'Asia/Seoul') - interval '1 day')::date, cost_micros = 1000;
  assert public.claim_ai_call(member, 'post-it-learner', 'j', 'm', 1000) ? 'id', 'a new month starts at zero';
  update public.ai_limits set enabled = false;
  assert public.claim_ai_call(owner, null, 'j', 'm', 0)->>'blocked' = 'off', 'switch';
end $$;

do $$
declare
  member uuid := 'a8000000-0000-4000-8000-000000000002';
  today date := (now() at time zone 'Asia/Seoul')::date;
  item uuid;
begin
  item := public.queue_ai_job(member, 'post-it-learner', 'card', '{"n":1}', today);
  assert public.queue_ai_job(member, 'post-it-learner', 'card', '{"n":2}', today) is null, 'one per day';
  perform public.queue_ai_job(member, 'post-it-learner', 'card', '{}', today - 1);
  assert (select array_agg(q.id) from public.claim_ai_queue(10) q) = array[item], 'only what is still in time';
  assert (select count(*) from public.claim_ai_queue(10)) = 0, 'claimed once';
  assert (select reason from public.ai_queue where for_day = today - 1) = 'too-late', 'missed day closed';
  update public.ai_queue set touched_at = now() - interval '2 hours' where id = item;
  assert (select count(*) from public.claim_ai_queue(10)) = 0, 'a stuck item is never sent twice';
  assert (select reason from public.ai_queue where id = item) = 'lost', 'stuck item given up';
  perform public.mark_ai_queue(item, 'sent', null, 'batch_1');
  assert (select o.batch_id from public.open_ai_queue() o) = 'batch_1', 'open batch';
  perform public.mark_ai_queue(item, 'done', null, null, '{"text":"x"}');
  assert (select answer->>'text' = 'x' and batch_id = 'batch_1' from public.ai_queue where id = item), 'answer kept';
  assert (select count(*) from public.open_ai_queue()) = 0, 'closed';
end $$;
rollback;
