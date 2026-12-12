-- 갈피 share requests. 1111… sends from its spaces; bbbb… (granted, in no shared space) receives;
-- aaaa… (the partner) must not see or answer them; cccc… has no galpi grant.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
create temporary table share_ids(name text primary key, id uuid);
grant all on share_ids to authenticated;

do $$ declare s uuid; p uuid; q uuid; v uuid; c uuid; tag uuid; person uuid; sent uuid; copy jsonb; begin
  s := (select id from public.galpi_spaces where name = '코스 갈피');
  insert into public.galpi_places(space_id, kind, name, kakao_place_id, lat, lng, note, photo_thumb)
    values (s, 'mat', '칼국수집', '777', 35.16, 126.91, '바지락 많이', 'https://img.example/t.jpg') returning id into p;
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s, 'swim', '골목 스테이', 35.17, 126.92) returning id into q;
  insert into public.galpi_tags(space_id, facet, label, kind) values (s, 'category', '칼국수', 'mat') returning id into tag;
  insert into public.galpi_tags(space_id, facet, label) values (s, 'person', '전 애인') returning id into person;
  insert into public.galpi_place_tags(space_id, place_id, tag_id) values (s, p, tag), (s, p, person);
  insert into public.galpi_visits(space_id, place_id, visited_on) values (s, p, '2026-11-11') returning id into v;
  insert into public.galpi_reviews(space_id, visit_id, rating, body) values (s, v, 5, '비밀 데이트');
  insert into public.galpi_courses(space_id, title, course_date, memo) values (s, '국수 산책', '2026-12-20', '천천히') returning id into c;
  perform public.galpi_save_course_stops(c, jsonb_build_array(
    jsonb_build_object('place_id', p, 'start_time', '12:30', 'memo', '점심'),
    jsonb_build_object('place_id', q, 'start_time', '', 'memo', '')));

  sent := public.galpi_share_send('place', p, 'GALPI-OUTSIDER@example.invalid', '여기 가 봐');
  select g.payload into copy from public.galpi_shares g where g.id = sent;
  assert copy->>'name' = '칼국수집' and copy->>'note' = '바지락 많이', 'the copy carries the place';
  assert copy->'tags' = '[{"kind": "mat", "label": "칼국수"}]'::jsonb, 'only category tags travel';
  assert copy::text not like '%비밀 데이트%' and copy::text not like '%전 애인%' and copy::text not like '%2026-11-11%', 'private things never travel';
  assert (select from_name from public.galpi_shares where id = sent) = '나', 'the sender is named as in the space';
  insert into share_ids values ('place-share', sent), ('course', c), ('space', s);

  sent := public.galpi_share_send('course', c, 'galpi-outsider@example.invalid', '');
  assert jsonb_array_length((select payload->'stops' from public.galpi_shares where id = sent)) = 2, 'the course copy carries its stops';
  assert (select payload->'stops'->0->>'start_time' from public.galpi_shares where id = sent) = '12:30', 'stop times travel';
  insert into share_ids values ('course-share', sent);

  sent := public.galpi_share_send('place', q, 'galpi-outsider@example.invalid', '');
  insert into share_ids values ('declined', sent);
  sent := public.galpi_share_send('place', q, 'galpi-outsider@example.invalid', '');
  insert into share_ids values ('cancelled', sent);

  begin perform public.galpi_share_send('place', p, 'galpi-nogrant@example.invalid', '');
    raise exception 'a share went to a member without the galpi grant';
  exception when raise_exception then if sqlerrm not like 'galpi:no-grant%' then raise; end if; end;
  begin perform public.galpi_share_send('place', p, 'nobody@example.invalid', '');
    raise exception 'a share went to an unknown email';
  exception when no_data_found then null; end;
  begin perform public.galpi_share_send('place', p, 'owner@example.invalid', '');
    raise exception 'a share went to oneself';
  exception when raise_exception then null; when others then if sqlerrm not like 'galpi:share-self%' then raise; end if; end;
end $$;

-- The sender withdraws one waiting request.
do $$ declare modified int; begin
  update public.galpi_shares set status = 'cancelled' where id = (select id from share_ids where name = 'cancelled');
  get diagnostics modified = row_count; assert modified = 1, 'the sender cancels a waiting request';
  begin update public.galpi_shares set status = 'accepted' where id = (select id from share_ids where name = 'place-share');
    raise exception 'the sender accepted their own request';
  exception when insufficient_privilege then null; end;
end $$;

-- The partner shares the space but not these requests.
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ begin
  assert (select count(*) from public.galpi_shares) = 0, 'a third member must not see requests';
  begin perform public.galpi_share_accept((select id from share_ids where name = 'place-share'), (select id from share_ids where name = 'space'));
    raise exception 'a third member accepted a request';
  exception when insufficient_privilege then null; end;
end $$;

-- The receiver reads the copies, nothing else from the sender's space.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ declare mine uuid; existing uuid; got uuid; modified int; begin
  assert (select count(*) from public.galpi_shares where status = 'pending') = 3, 'the receiver sees waiting requests';
  assert (select count(*) from public.galpi_places where space_id = (select id from share_ids where name = 'space')) = 0, 'the sender''s space stays closed';
  mine := public.galpi_create_space('친구 갈피', '민지');
  insert into public.galpi_places(space_id, kind, name, kakao_place_id, lat, lng, note) values (mine, 'mat', '칼국수 본점', '777', 35.16, 126.91, '내 메모') returning id into existing;

  begin perform public.galpi_share_accept((select id from share_ids where name = 'place-share'), (select id from share_ids where name = 'space'));
    raise exception 'a request was accepted into someone else''s space';
  exception when insufficient_privilege then null; end;

  got := public.galpi_share_accept((select id from share_ids where name = 'place-share'), mine);
  assert got = existing, 'the same Kakao place is reused';
  assert (select note from public.galpi_places where id = existing) = '내 메모', 'a reused place keeps its own memo';

  got := public.galpi_share_accept((select id from share_ids where name = 'course-share'), mine);
  assert (select status from public.galpi_courses where id = got) = 'planned', 'a received course is a plan';
  assert (select count(*) from public.galpi_course_stops where course_id = got) = 2, 'the stops arrive';
  assert (select count(*) from public.galpi_places where space_id = mine) = 2, 'only the missing place is made';
  assert (select source || '/' || shared_from from public.galpi_places where space_id = mine and name = '골목 스테이') = 'shared/나', 'a received place says where it came from';
  assert (select start_time from public.galpi_course_stops where course_id = got and position = 1) = '12:30', 'stop times arrive';
  assert (select count(*) from public.galpi_visits where space_id = mine) = 0, 'no visits arrive';
  assert (select status from public.galpi_shares where id = (select id from share_ids where name = 'course-share')) = 'accepted', 'the request is marked accepted';

  update public.galpi_shares set status = 'declined', responded_at = now() where id = (select id from share_ids where name = 'declined');
  get diagnostics modified = row_count; assert modified = 1, 'the receiver declines';
  update public.galpi_shares set status = 'declined' where id = (select id from share_ids where name = 'place-share');
  get diagnostics modified = row_count; assert modified = 0, 'an answered request stays answered';
  begin perform public.galpi_share_accept((select id from share_ids where name = 'cancelled'), mine);
    raise exception 'a cancelled request was accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
drop table share_ids;
