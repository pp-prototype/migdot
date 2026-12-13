-- 갈피 2차: review photos and their Storage objects, visits without a course. Runs after galpi-courses.sql.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);

create temporary table photo_ids(name text primary key, id uuid);
grant all on photo_ids to authenticated;

do $$ declare s uuid; p uuid; v uuid; r uuid; begin
  assert (select public from storage.buckets where id = 'galpi-photos') = false, 'the photo bucket must be private';
  s := (select id from public.galpi_spaces where name = '코스 갈피');
  insert into public.galpi_places(space_id, kind, name, lat, lng) values (s,'nol','방탈출',35.14,126.86) returning id into p;
  insert into public.galpi_visits(space_id, place_id, visited_on) values (s, p, '2026-12-01') returning id into v;
  insert into public.galpi_reviews(space_id, visit_id, rating, body) values (s, v, 5, '꿀잼') returning id into r;
  insert into photo_ids values ('space', s), ('place', p), ('visit', v), ('review', r);

  insert into storage.objects(bucket_id, name) values ('galpi-photos', s || '/' || r || '/' || gen_random_uuid() || '.webp');
  insert into public.galpi_review_photos(space_id, review_id, storage_path, width, height)
    select s, r, name, 1600, 1200 from storage.objects where bucket_id = 'galpi-photos' and name like s || '/%';
  assert (select count(*) from public.galpi_review_photos where review_id = r) = 1, 'author must add a photo';

  begin insert into public.galpi_review_photos(space_id, review_id, storage_path, width, height)
      values (s, r, gen_random_uuid() || '/' || r || '/' || gen_random_uuid() || '.webp', 10, 10);
    raise exception 'a photo path outside its space was saved';
  exception when check_violation then null; end;

  begin insert into public.galpi_review_photos(space_id, review_id, storage_path, width, height)
      select s, r, s || '/' || r || '/' || gen_random_uuid() || '.webp', 10, 10 from generate_series(1, 10);
    raise exception 'an eleventh photo was saved';
  exception when check_violation then null; end;

  begin insert into storage.objects(bucket_id, name) values ('galpi-photos', gen_random_uuid() || '/x.webp');
    raise exception 'an object was put into a space the uploader is not in';
  exception when insufficient_privilege then null; end;
end $$;

-- The partner sees the photo but cannot add one to someone else's review, remove it, or remove the reviewed visit.
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ declare s uuid := (select id from photo_ids where name='space'); r uuid := (select id from photo_ids where name='review'); modified int; begin
  assert (select count(*) from public.galpi_review_photos where review_id = r) = 1, 'members must see review photos';
  assert (select count(*) from storage.objects where bucket_id = 'galpi-photos' and name like s || '/%') = 1, 'members must read the object';
  begin insert into public.galpi_review_photos(space_id, review_id, storage_path, width, height)
      values (s, r, s || '/' || r || '/' || gen_random_uuid() || '.webp', 10, 10);
    raise exception 'a photo was added to another member''s review';
  exception when insufficient_privilege then null; end;
  delete from public.galpi_review_photos where review_id = r;
  get diagnostics modified = row_count; assert modified = 0, 'only the uploader removes a photo';
  delete from storage.objects where bucket_id = 'galpi-photos';
  get diagnostics modified = row_count; assert modified = 0, 'only the uploader removes the object';
  delete from public.galpi_visits where id = (select id from photo_ids where name='visit');
  get diagnostics modified = row_count; assert modified = 0, 'a reviewed visit must stay';

  -- A visit without reviews can go.
  insert into public.galpi_visits(space_id, place_id, visited_on) values (s, (select id from photo_ids where name='place'), '2026-12-02');
  delete from public.galpi_visits where visited_on = '2026-12-02' and place_id = (select id from photo_ids where name='place');
  get diagnostics modified = row_count; assert modified = 1, 'an unreviewed visit can be removed';
end $$;

-- An outsider reads neither the rows nor the objects.
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$ begin
  assert (select count(*) from public.galpi_review_photos) = 0, 'outsider must not see photo rows';
  assert (select count(*) from storage.objects where bucket_id = 'galpi-photos') = 0, 'outsider must not read objects';
end $$;

-- Removing the place drops the photo rows; then any member may clear the leftover objects.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
delete from public.galpi_places where id = (select id from photo_ids where name='place');
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$ declare modified int; begin
  assert (select count(*) from public.galpi_review_photos) = 0, 'photo rows must go with the place';
  delete from storage.objects where bucket_id = 'galpi-photos';
  get diagnostics modified = row_count; assert modified = 1, 'a member clears an orphan object';
end $$;
reset role;
drop table photo_ids;
