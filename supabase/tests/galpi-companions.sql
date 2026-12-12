-- 갈피: visit companions are members of the space or its person tags, and stay inside the space.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
create temporary table companion_ids(name text primary key, id uuid);
grant all on companion_ids to authenticated;
do $$ declare s uuid; p uuid; v uuid; mom uuid; food uuid; other uuid; begin
  s := (select id from public.galpi_spaces where name = '코스 갈피');
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s, 'mat', '국수집', 35.15, 126.9) returning id into p;
  insert into public.galpi_visits(space_id, place_id, visited_on) values (s, p, '2026-12-03') returning id into v;
  insert into public.galpi_tags(space_id, facet, label) values (s, 'person', '엄마') returning id into mom;
  insert into public.galpi_tags(space_id, facet, label) values (s, 'category', '국수') returning id into food;
  insert into companion_ids values ('space', s), ('visit', v);

  insert into public.galpi_visit_companions(space_id, visit_id, user_id) values (s, v, '11111111-1111-4111-8111-111111111111');
  insert into public.galpi_visit_companions(space_id, visit_id, user_id) values (s, v, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  insert into public.galpi_visit_companions(space_id, visit_id, tag_id) values (s, v, mom);
  assert (select count(*) from public.galpi_visit_companions where visit_id = v) = 3, 'members and person tags can be companions';

  begin insert into public.galpi_visit_companions(space_id, visit_id, tag_id) values (s, v, food);
    raise exception 'a category tag became a companion';
  exception when check_violation then null; end;
  begin insert into public.galpi_visit_companions(space_id, visit_id, user_id) values (s, v, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    raise exception 'an outsider became a companion';
  exception when check_violation then null; end;
  begin insert into public.galpi_visit_companions(space_id, visit_id, user_id, tag_id) values (s, v, '11111111-1111-4111-8111-111111111111', mom);
    raise exception 'a companion was both a member and a tag';
  exception when check_violation or unique_violation then null; end;
  begin insert into public.galpi_visit_companions(space_id, visit_id, user_id) values (s, v, '11111111-1111-4111-8111-111111111111');
    raise exception 'the same companion was added twice';
  exception when unique_violation then null; end;

  -- Removing the tag takes it off the visit.
  delete from public.galpi_tags where id = mom;
  assert (select count(*) from public.galpi_visit_companions where visit_id = v) = 2, 'a removed tag leaves the visit';
end $$;

select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ begin
  assert (select count(*) from public.galpi_visit_companions) = 0, 'outsider must not see companions';
end $$;
reset role;
drop table companion_ids;
