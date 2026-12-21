-- 리버스프레임 다이버: personal research workspaces and photo folders. Runs after storage-stub.sql and the common tests.
insert into auth.users(id,email) values ('e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8','diver-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.reverse_frame_diver_workspaces;
    raise exception 'anonymous diver read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8',true);
select public.admin_set_module_access('e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8','reverse-frame-diver',true);
insert into public.reverse_frame_diver_workspaces(revision,workspace) values
 ('11111111-1111-4111-8111-111111111114','{"version":1,"targets":[],"observations":[]}');
insert into storage.objects(bucket_id,name) values ('reverse-frame-diver-photos','11111111-1111-4111-8111-111111111111/a.webp');

select set_config('request.jwt.claim.sub','e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8',false);
do $$ declare modified int; begin
  assert (select count(*) from public.reverse_frame_diver_workspaces)=0, 'another account can read owner research';
  insert into public.reverse_frame_diver_workspaces(revision,workspace) values
   ('e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e0','{"version":1,"targets":[],"observations":[]}');
  update public.reverse_frame_diver_workspaces set revision='e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e9'
   where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner research';
  update public.reverse_frame_diver_workspaces set revision='e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e1'
   where revision='e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e0';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.reverse_frame_diver_workspaces set revision='e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e2'
   where revision='e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e0';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
  begin
    update public.reverse_frame_diver_workspaces set workspace='{"version":1,"targets":{}}';
    raise exception 'a malformed research workspace was saved';
  exception when check_violation then null; end;
  begin
    insert into public.reverse_frame_diver_workspaces(owner_id,revision,workspace) values
     ('11111111-1111-4111-8111-111111111111','e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e3','{"version":1,"targets":[],"observations":[]}');
    raise exception 'a row for another owner was inserted';
  exception when insufficient_privilege or unique_violation then null; end;
  begin
    delete from public.reverse_frame_diver_workspaces;
    raise exception 'research workspaces unexpectedly deletable';
  exception when insufficient_privilege then null; end;

  assert (select public from storage.buckets where id = 'reverse-frame-diver-photos') = false, 'the photo bucket must be private';
  assert (select count(*) from storage.objects where bucket_id = 'reverse-frame-diver-photos') = 0, 'another account can read owner photos';
  begin
    insert into storage.objects(bucket_id,name) values ('reverse-frame-diver-photos','11111111-1111-4111-8111-111111111111/b.webp');
    raise exception 'writing into another account folder unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'reverse-frame-diver-photos' and name like '11111111%';
  get diagnostics modified=row_count; assert modified=0, 'another account can delete owner photos';
  insert into storage.objects(bucket_id,name) values ('reverse-frame-diver-photos','e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8/c.webp');
  delete from storage.objects where bucket_id = 'reverse-frame-diver-photos' and name like 'e2e2e2e2%';
  get diagnostics modified=row_count; assert modified=1, 'own photo must be removable';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8','reverse-frame-diver',false);
select set_config('request.jwt.claim.sub','e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8',false);
do $$ begin
  assert (select count(*) from public.reverse_frame_diver_workspaces)=0, 'revoked access must not read existing research';
  begin
    insert into storage.objects(bucket_id,name) values ('reverse-frame-diver-photos','e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e8/d.webp');
    raise exception 'revoked access can still upload photos';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
