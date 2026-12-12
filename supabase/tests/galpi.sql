-- 갈피 shared spaces. Owner 1111… comes from the common tests.
-- aaaa… partner (granted, invited), bbbb… outsider (granted, not invited), cccc… member without the galpi grant.
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','galpi-partner@example.invalid'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','galpi-outsider@example.invalid'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','galpi-nogrant@example.invalid');

set role anon;
do $$ begin
  begin perform * from public.galpi_places; raise exception 'anonymous galpi read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
select public.admin_set_app_member('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
select public.admin_set_app_member('cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
select public.admin_set_module_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','galpi',true);
select public.admin_set_module_access('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','galpi',true);

create temporary table galpi_ids(name text primary key, id uuid);
grant all on galpi_ids to authenticated;

do $$ declare s uuid; p uuid; t uuid; begin
  s := public.galpi_create_space('우리 갈피','나');
  insert into galpi_ids values ('space', s);
  assert (select role from public.galpi_members where space_id = s and user_id = auth.uid()) = 'owner', 'creator must own the space';
  insert into public.galpi_places(space_id, kind, name, kakao_place_id, lat, lng) values (s,'mat','짬뽕로맨스','12345',35.2257,126.8522) returning id into p;
  insert into galpi_ids values ('place', p);
  insert into public.galpi_tags(space_id, facet, label, kind) values (s,'category','짬뽕','mat') returning id into t;
  insert into galpi_ids values ('tag', t);
  insert into public.galpi_place_tags(space_id, place_id, tag_id) values (s, p, t);
  begin
    insert into public.galpi_places(space_id, kind, name, kakao_place_id, lat, lng) values (s,'mat','중복','12345',35.2,126.8);
    raise exception 'the same Kakao place was saved twice in one space';
  exception when unique_violation then null; end;
  begin
    insert into public.galpi_places(space_id, kind, name, lat, lng) values (s,'eat','잘못된 갈래',35.2,126.8);
    raise exception 'an unknown kind was saved';
  exception when check_violation then null; end;
  begin
    insert into public.galpi_members(space_id, user_id, display_name) values (s,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','몰래');
    raise exception 'members were inserted without the invite function';
  exception when insufficient_privilege then null; end;
  begin
    perform public.galpi_invite(s,'nobody@example.invalid','누구');
    raise exception 'an unknown email was invited';
  exception when no_data_found then null; end;
  begin
    perform public.galpi_invite(s,'galpi-nogrant@example.invalid','권한없음');
    raise exception 'a member without the galpi grant was invited';
  exception when raise_exception then assert sqlerrm = 'galpi:no-grant'; end;
  perform public.galpi_invite(s,'GALPI-PARTNER@example.invalid','짝꿍');
  begin
    perform public.galpi_invite(s,'galpi-partner@example.invalid','짝꿍');
    raise exception 'a member was invited twice';
  exception when raise_exception then assert sqlerrm = 'galpi:already-member'; end;
end $$;

-- The partner sees and edits the shared space but cannot invite or rename it.
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ declare s uuid := (select id from galpi_ids where name='space'); modified int; begin
  assert (select count(*) from public.galpi_places where space_id = s) = 1, 'partner must read shared places';
  assert (select count(*) from public.galpi_members where space_id = s) = 2, 'partner must see both members';
  update public.galpi_places set note = '같이 가자' where space_id = s;
  get diagnostics modified = row_count; assert modified = 1, 'partner must edit shared places';
  update public.galpi_places set photo_url = 'https://img.example/1.jpg', photo_thumb = 'https://search1.kakaocdn.net/argon/1' where space_id = s;
  get diagnostics modified = row_count; assert modified = 1, 'partner must pick a photo';
  begin update public.galpi_places set photo_url = 'http://insecure.example/1.jpg' where space_id = s; raise exception 'a non-https photo was saved';
  exception when check_violation then null; end;
  update public.galpi_spaces set name = '바꿈' where id = s;
  get diagnostics modified = row_count; assert modified = 0, 'only the owner renames a space';
  update public.galpi_members set display_name = '자기야' where space_id = s;
  get diagnostics modified = row_count; assert modified = 1, 'members rename only themselves';
  begin
    perform public.galpi_invite(s,'galpi-outsider@example.invalid','밖');
    raise exception 'a member invited someone';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.galpi_places(space_id, kind, name, lat, lng, created_by)
      values (s,'bol','남의 이름으로',35.1,126.9,'11111111-1111-4111-8111-111111111111');
    raise exception 'a place was saved under another author';
  exception when insufficient_privilege then null; end;
end $$;

-- An outsider with the grant sees nothing of the space and cannot write into it.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ declare s uuid := (select id from galpi_ids where name='space'); other uuid; own_tag uuid; modified int; begin
  assert (select count(*) from public.galpi_spaces) = 0, 'outsider reads a foreign space';
  assert (select count(*) from public.galpi_places) = 0, 'outsider reads foreign places';
  assert (select count(*) from public.galpi_members) = 0, 'outsider reads foreign members';
  begin
    insert into public.galpi_places(space_id, kind, name, lat, lng) values (s,'mat','침입',35.1,126.9);
    raise exception 'outsider wrote into a foreign space';
  exception when insufficient_privilege then null; end;
  delete from public.galpi_places where space_id = s;
  get diagnostics modified = row_count; assert modified = 0, 'outsider deleted foreign places';
  -- Their own space cannot borrow a tag or place from another space.
  other := public.galpi_create_space('내 갈피','밖');
  insert into public.galpi_tags(space_id, facet, label) values (other,'custom','내 태그') returning id into own_tag;
  begin
    insert into public.galpi_place_tags(space_id, place_id, tag_id)
      values (other, (select id from galpi_ids where name='place'), own_tag);
    raise exception 'a tag link reached a place in another space';
  exception when foreign_key_violation then null; end;
end $$;

-- Without the module grant a member reads nothing, even with a membership row.
select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
do $$ begin
  begin perform public.galpi_create_space('몰래','나'); raise exception 'space created without the grant';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','galpi',false);
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ begin
  assert (select count(*) from public.galpi_places) = 0, 'revoked access must not read shared places';
  assert (select count(*) from public.galpi_members) = 0, 'revoked access must not read members';
end $$;

-- The owner removes a member; nobody removes the owner row.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ declare s uuid := (select id from galpi_ids where name='space'); modified int; begin
  delete from public.galpi_members where space_id = s and role = 'owner';
  get diagnostics modified = row_count; assert modified = 0, 'the owner row was removed';
  delete from public.galpi_members where space_id = s and user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  get diagnostics modified = row_count; assert modified = 1, 'the owner must remove a member';
  delete from public.galpi_tags where id = (select id from galpi_ids where name='tag');
  assert (select count(*) from public.galpi_place_tags) = 0, 'tag links must go with the tag';
end $$;
reset role;
drop table galpi_ids;
