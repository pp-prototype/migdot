-- Topic states (service card, item 7): close as success or released, reopen, and the one stall reminder.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.learning_topics(id, owner_id, name)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', auth.uid(), 'Closing topic');
do $$ declare
  topic uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  row public.learning_topics;
begin
  select * into row from public.learning_topics where id = topic;
  assert row.outcome is null and row.closed_at is null and row.closing_note = '';
  update public.learning_topics set outcome = 'success', closing_note = 'Cleared on run twelve' where id = topic and version = row.version;
  select * into row from public.learning_topics where id = topic;
  assert row.outcome = 'success' and row.closed_at is not null and row.version = 2;
  begin
    update public.learning_topics set outcome = 'failed' where id = topic;
    raise exception 'unknown outcome accepted';
  exception when check_violation then null;
  end;
  begin
    update public.learning_topics set closed_at = now() where id = topic;
    raise exception 'closed_at writable';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.learning_topics set closing_note = repeat('x', 201) where id = topic;
    raise exception 'long closing note accepted';
  exception when check_violation then null;
  end;
  update public.learning_topics set outcome = null where id = topic;
  select * into row from public.learning_topics where id = topic;
  assert row.outcome is null and row.closed_at is null and row.reopened_at is not null and row.closing_note = '';
  update public.learning_topics set outcome = 'released' where id = topic;
  select * into row from public.learning_topics where id = topic;
  assert row.outcome = 'released' and row.closed_at is not null;
  begin
    perform public.claim_learning_stalls(array[auth.uid()], current_date);
    raise exception 'members can claim stalls';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Stalls: the sender reads each open topic whose last activity is 14+ Seoul days old, once.
do $$ declare
  owner uuid := '11111111-1111-4111-8111-111111111111';
  fresh uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
  stalled uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
  untouched uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3';
  day date := (now() at time zone 'Asia/Seoul')::date;
  claimed record;
  total int;
begin
  insert into public.learning_topics(id, owner_id, name, created_at) values
    (fresh, owner, 'Fresh', now() - interval '40 days'),
    (stalled, owner, 'Stalled', now() - interval '40 days'),
    (untouched, owner, 'Untouched', now() - interval '20 days');
  insert into public.learning_notes(id, owner_id, topic_id, title, body, created_at) values
    (gen_random_uuid(), owner, fresh, 'Recent', '', now() - interval '3 days'),
    (gen_random_uuid(), owner, stalled, 'Older', '', now() - interval '30 days'),
    (gen_random_uuid(), owner, stalled, '', 'Keep a potion for the boss' || chr(10) || 'second line', now() - interval '15 days');

  -- Other suites' topics for this owner are claimed too; count only this suite's.
  select count(*) into total from public.claim_learning_stalls(array[owner], day) c where c.topic_id in (fresh, stalled, untouched);
  assert total = 2, format('expected 2 stalls, got %s', total);

  -- Read again: the same stalls are not reported.
  select count(*) into total from public.claim_learning_stalls(array[owner], day) c where c.topic_id in (fresh, stalled, untouched);
  assert total = 0, 'a stall was claimed twice';
  select * into claimed from public.learning_topics where id = stalled;
  assert claimed.stall_reminded_at is not null;

  -- A new post-it resets the clock; stalling again reminds again.
  insert into public.learning_notes(id, owner_id, topic_id, title, created_at) values (gen_random_uuid(), owner, stalled, 'Back', now() + interval '1 second');
  select count(*) into total from public.claim_learning_stalls(array[owner], day + 14) c where c.topic_id in (fresh, stalled, untouched);
  assert total = 2, format('expected the restarted topic and the fresh one to stall, got %s', total);

  -- Closed topics never stall.
  update public.learning_topics set outcome = 'released', stall_reminded_at = null where id = untouched;
  update public.learning_notes set created_at = now() + interval '20 days' where topic_id in (fresh, stalled);
  select count(*) into total from public.claim_learning_stalls(array[owner], day + 60) c where c.topic_id in (fresh, stalled, untouched);
  assert total = 2, format('expected only the open topics, got %s', total);
end $$;

do $$ declare
  owner uuid := '11111111-1111-4111-8111-111111111111';
  heading text;
begin
  insert into public.learning_topics(id, owner_id, name, created_at) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', owner, 'Heading', now() - interval '30 days');
  insert into public.learning_notes(id, owner_id, topic_id, body, created_at)
    values (gen_random_uuid(), owner, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4', 'First line' || chr(10) || 'more', now() - interval '20 days');
  select c.last_heading into heading from public.claim_learning_stalls(array[owner], (now() at time zone 'Asia/Seoul')::date) c
    where c.topic_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4';
  assert heading = 'First line', format('heading was %s', heading);
end $$;
