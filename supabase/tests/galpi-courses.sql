-- 갈피 코스. Runs after galpi.sql: owner 1111…, partner aaaa… (granted again here), outsider bbbb….
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','galpi',true);

create temporary table course_ids(name text primary key, id uuid);
grant all on course_ids to authenticated;

do $$ declare s uuid; other uuid; p1 uuid; p2 uuid; foreign_place uuid; c uuid; begin
  s := public.galpi_create_space('코스 갈피','나');
  perform public.galpi_invite(s, 'galpi-partner@example.invalid', '짝꿍');
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s,'mat','첨단 짬뽕',35.22,126.84) returning id into p1;
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s,'bol','미술관',35.18,126.88) returning id into p2;
  other := public.galpi_create_space('다른 갈피','나');
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (other,'nol','볼링장',35.15,126.85) returning id into foreign_place;
  insert into public.galpi_courses(space_id, title, course_date) values (s,'첨단 데이트','2026-12-14') returning id into c;
  insert into course_ids values ('space', s), ('p1', p1), ('p2', p2), ('foreign', foreign_place), ('course', c);

  perform public.galpi_save_course_stops(c, jsonb_build_array(
    jsonb_build_object('place_id', p1, 'start_time', '12:30', 'memo', '점심'),
    jsonb_build_object('place_id', p2, 'start_time', null, 'memo', '')));
  assert (select count(*) from public.galpi_course_stops where course_id = c) = 2, 'stops must be saved';
  assert (select place_id from public.galpi_course_stops where course_id = c and position = 1) = p1, 'first stop first';

  -- Reorder replaces everything in one go.
  perform public.galpi_save_course_stops(c, jsonb_build_array(jsonb_build_object('place_id', p2), jsonb_build_object('place_id', p1)));
  assert (select place_id from public.galpi_course_stops where course_id = c and position = 1) = p2, 'reorder must move stops';
  assert (select start_time from public.galpi_course_stops where course_id = c and position = 2) is null, 'replaced stops drop old fields';

  begin perform public.galpi_save_course_stops(c, jsonb_build_array(jsonb_build_object('place_id', foreign_place)));
    raise exception 'a place from another space joined the course';
  exception when foreign_key_violation then null; end;
  assert (select count(*) from public.galpi_course_stops where course_id = c) = 2, 'a refused save must keep the old stops';

  begin perform public.galpi_save_course_stops(c, (select jsonb_agg(jsonb_build_object('place_id', p1)) from generate_series(1, 13)));
    raise exception 'thirteen stops were saved';
  exception when check_violation then null; end;

  begin update public.galpi_courses set status = 'done', course_date = null where id = c;
    raise exception 'a finished course without a date was saved';
  exception when check_violation then null; end;
end $$;

-- The partner finishes the course and both review it.
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ declare c uuid := (select id from course_ids where name='course'); v uuid; made int; begin
  made := public.galpi_finish_course(c, '2026-12-14');
  assert made = 2, 'one visit per place';
  assert (select status from public.galpi_courses where id = c) = 'done', 'course must be done';
  made := public.galpi_finish_course(c, '2026-12-15');
  assert (select count(*) from public.galpi_visits where course_id = c) = 2, 'finishing again must not duplicate visits';
  assert (select bool_and(visited_on = '2026-12-15') from public.galpi_visits where course_id = c), 'finishing again moves the day';

  select id into v from public.galpi_visits where course_id = c and place_id = (select id from course_ids where name='p1');
  insert into course_ids values ('visit', v);
  insert into public.galpi_reviews(space_id, visit_id, rating, body) values ((select id from course_ids where name='space'), v, 5, '불맛 최고');
  insert into public.galpi_course_reviews(space_id, course_id, rating, body) values ((select id from course_ids where name='space'), c, 4, '또 가자');
  begin insert into public.galpi_reviews(space_id, visit_id, author_id, rating) values ((select id from course_ids where name='space'), v, '11111111-1111-4111-8111-111111111111', 1);
    raise exception 'a review was written under another member';
  exception when insufficient_privilege then null; end;
  begin insert into public.galpi_reviews(space_id, visit_id, rating) values ((select id from course_ids where name='space'), v, 6);
    raise exception 'a six-star review was saved';
  exception when check_violation or unique_violation then null; end;
end $$;

-- The owner cannot change the partner's review, but reopening keeps the reviewed visit.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ declare c uuid := (select id from course_ids where name='course'); modified int; begin
  assert (select count(*) from public.galpi_reviews) >= 1, 'members must read reviews';
  update public.galpi_reviews set body = '바꿈' where visit_id = (select id from course_ids where name='visit');
  get diagnostics modified = row_count; assert modified = 0, 'only the author edits a review';
  delete from public.galpi_course_reviews where course_id = c;
  get diagnostics modified = row_count; assert modified = 0, 'only the author removes a course review';

  perform public.galpi_reopen_course(c);
  assert (select status from public.galpi_courses where id = c) = 'planned', 'reopen must plan again';
  assert (select count(*) from public.galpi_visits where course_id = c) = 1, 'reopen keeps only the reviewed visit';

  -- Removing a place takes its stops and visits with it.
  delete from public.galpi_places where id = (select id from course_ids where name='p1');
  assert (select count(*) from public.galpi_course_stops where course_id = c) = 1, 'stops of a removed place must go';
  assert (select count(*) from public.galpi_visits where course_id = c) = 0, 'visits of a removed place must go';
end $$;

-- An outsider sees and changes nothing.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ declare c uuid := (select id from course_ids where name='course'); begin
  assert (select count(*) from public.galpi_courses where id = c) = 0, 'outsider must not read courses';
  assert (select count(*) from public.galpi_course_reviews) = 0, 'outsider must not read reviews';
  begin perform public.galpi_finish_course(c, '2026-12-20'); raise exception 'outsider finished a course';
  exception when insufficient_privilege then null; end;
  begin perform public.galpi_save_course_stops(c, '[]'::jsonb); raise exception 'outsider changed stops';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
drop table course_ids;
