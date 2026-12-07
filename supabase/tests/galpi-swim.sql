-- 쉼갈피: the fourth kind is accepted for places and tags; anything else still is not.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ declare s uuid := (select id from public.galpi_spaces where name = '코스 갈피'); begin
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s, 'swim', '한옥스테이', 35.13, 126.94);
  insert into public.galpi_tags(space_id, facet, label, kind) values (s, 'category', '한옥', 'swim');
  begin insert into public.galpi_places(space_id, kind, name, lat, lng) values (s, 'sleep', '여관', 35.13, 126.94);
    raise exception 'an unknown kind was saved';
  exception when check_violation then null; end;
end $$;
reset role;
