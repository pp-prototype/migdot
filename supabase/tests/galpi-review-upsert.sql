-- Saving reviews: the first save and later edits both succeed, change only rating and body, and stay the author's own.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
create temporary table review_ids(name text primary key, id uuid);
grant all on review_ids to authenticated;
do $$ declare s uuid; p uuid; v uuid; c uuid; first_id uuid; begin
  s := (select id from public.galpi_spaces where name = '코스 갈피');
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s, 'bol', '후기 갈피', 35.15, 126.9) returning id into p;
  insert into public.galpi_visits(space_id, place_id, visited_on) values (s, p, '2026-12-05') returning id into v;
  insert into public.galpi_courses(space_id, title, course_date, status) values (s, '후기 코스', '2026-12-05', 'done') returning id into c;
  insert into review_ids values ('visit', v), ('course', c);

  perform public.galpi_save_review(v, 4::smallint, '좋았어');
  first_id := (select id from public.galpi_reviews where visit_id = v);
  perform public.galpi_save_review(v, 5::smallint, '또 가자');
  assert (select count(*) from public.galpi_reviews where visit_id = v) = 1, 'a second save edits, not adds';
  assert (select id || '/' || rating || '/' || body from public.galpi_reviews where visit_id = v) = first_id || '/5/또 가자', 'the same review is edited';

  perform public.galpi_save_course_review(c, 3::smallint, '하루');
  perform public.galpi_save_course_review(c, 4::smallint, '든든한 하루');
  assert (select rating || '/' || body from public.galpi_course_reviews where course_id = c) = '4/든든한 하루', 'a course review is saved and edited';

  begin perform public.galpi_save_review(gen_random_uuid(), 3::smallint, '');
    raise exception 'a review was saved on a missing visit';
  exception when insufficient_privilege then null; end;
end $$;

-- The partner writes their own review next to mine and never touches mine.
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ declare v uuid := (select id from review_ids where name = 'visit'); begin
  perform public.galpi_save_review(v, 2::smallint, '나는 별로');
  assert (select count(*) from public.galpi_reviews where visit_id = v) = 2, 'each member keeps a review';
  assert (select body from public.galpi_reviews where visit_id = v and author_id = '11111111-1111-4111-8111-111111111111') = '또 가자', 'mine is untouched';
end $$;

-- An outsider cannot review a visit in a space they are not in.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ begin
  begin perform public.galpi_save_review((select id from review_ids where name = 'visit'), 5::smallint, '');
    raise exception 'an outsider reviewed a visit';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
drop table review_ids;
