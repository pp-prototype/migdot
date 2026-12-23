-- A post-it needs one thing on it: a line, a passage or a capture (service card, item 3).
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.learning_topics(id, owner_id, name)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', auth.uid(), 'Quick notes');
do $$ declare
  topic uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  capture uuid := 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
begin
  insert into public.learning_notes(id, owner_id, topic_id, photo_jpeg) values (capture, auth.uid(), topic, '/9j/AQ==');
  insert into public.learning_notes(id, owner_id, topic_id, title) values (gen_random_uuid(), auth.uid(), topic, 'Title only');
  insert into public.learning_notes(id, owner_id, topic_id, body) values (gen_random_uuid(), auth.uid(), topic, 'Body only');
  assert (select count(*) from public.learning_notes where topic_id = topic) = 3;
  assert (select title = '' and body = '' from public.learning_notes where id = capture);
  begin
    insert into public.learning_notes(id, owner_id, topic_id, title, body) values (gen_random_uuid(), auth.uid(), topic, '  ', ' ');
    raise exception 'blank note accepted';
  exception when check_violation then null;
  end;
  begin
    update public.learning_notes set photo_jpeg = null where id = capture;
    raise exception 'removing the only content accepted';
  exception when check_violation then null;
  end;
  update public.learning_notes set title = 'Written later', photo_jpeg = null where id = capture;
  begin
    insert into public.learning_notes(id, owner_id, topic_id, title) values (gen_random_uuid(), auth.uid(), topic, repeat('x', 121));
    raise exception 'long title accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;
