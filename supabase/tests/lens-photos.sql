-- 렌즈 사진: the bucket is private and each folder belongs to its owner. Runs after lens.sql.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',true);
do $$ begin
  assert (select public from storage.buckets where id = 'lens-photos') = false, 'the photo bucket must be private';
  insert into storage.objects(bucket_id,name) values ('lens-photos','11111111-1111-4111-8111-111111111111/a.webp');
  assert (select count(*) from storage.objects where bucket_id = 'lens-photos') = 1, 'the owner must read their own photo';
end $$;

select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ declare modified int; begin
  assert (select count(*) from storage.objects where bucket_id = 'lens-photos') = 0, 'another account can read owner photos';
  begin
    insert into storage.objects(bucket_id,name) values ('lens-photos','11111111-1111-4111-8111-111111111111/b.webp');
    raise exception 'writing into another account folder unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'lens-photos' and name like '11111111%';
  get diagnostics modified=row_count; assert modified=0, 'another account can delete owner photos';
  insert into storage.objects(bucket_id,name) values ('lens-photos','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8/c.webp');
  delete from storage.objects where bucket_id = 'lens-photos' and name like 'f5f5f5f5%';
  get diagnostics modified=row_count; assert modified=1, 'own photo must be removable';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',false);
select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ begin
  begin
    insert into storage.objects(bucket_id,name) values ('lens-photos','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8/d.webp');
    raise exception 'revoked access can still upload photos';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
