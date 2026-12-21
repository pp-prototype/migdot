-- 항적 항해 사진: the bucket is private and each folder belongs to its owner. Runs after hangjeok.sql.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8','hangjeok',true);
do $$ begin
  assert (select public from storage.buckets where id = 'hangjeok-photos') = false, 'the photo bucket must be private';
  insert into storage.objects(bucket_id,name) values ('hangjeok-photos','11111111-1111-4111-8111-111111111111/a.webp');
  assert (select count(*) from storage.objects where bucket_id = 'hangjeok-photos') = 1, 'the owner must read their own photo';
end $$;

select set_config('request.jwt.claim.sub','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',false);
do $$ declare modified int; begin
  assert (select count(*) from storage.objects where bucket_id = 'hangjeok-photos') = 0, 'another account can read owner photos';
  begin
    insert into storage.objects(bucket_id,name) values ('hangjeok-photos','11111111-1111-4111-8111-111111111111/b.webp');
    raise exception 'writing into another account folder unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'hangjeok-photos' and name like '11111111%';
  get diagnostics modified=row_count; assert modified=0, 'another account can delete owner photos';
  insert into storage.objects(bucket_id,name) values ('hangjeok-photos','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8/c.webp');
  delete from storage.objects where bucket_id = 'hangjeok-photos' and name like 'd1d1d1d1%';
  get diagnostics modified=row_count; assert modified=1, 'own photo must be removable';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8','hangjeok',false);
select set_config('request.jwt.claim.sub','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',false);
do $$ begin
  begin
    insert into storage.objects(bucket_id,name) values ('hangjeok-photos','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8/d.webp');
    raise exception 'revoked access can still upload photos';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
