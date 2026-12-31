-- 렌즈: personal board workspaces. Reuses the owner from the common tests and adds an isolated member.
insert into auth.users(id,email) values ('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.lens_workspaces;
    raise exception 'anonymous lens read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',true);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',true);
insert into public.lens_workspaces(revision,workspace) values ('11111111-1111-4111-8111-111111111114','{"version":1,"activeProject":null,"projects":[]}');

select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ declare modified int; begin
  assert (select count(*) from public.lens_workspaces)=0, 'another account can read the owner board';
  insert into public.lens_workspaces(revision,workspace) values ('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f0','{"version":1,"activeProject":null,"projects":[]}');
  update public.lens_workspaces set revision='f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f9' where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite the owner board';
  update public.lens_workspaces set revision='f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f1' where revision='f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f0';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.lens_workspaces set revision='f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f2' where revision='f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f0';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
  begin
    update public.lens_workspaces set workspace='{"version":1,"projects":{}}';
    raise exception 'a malformed lens workspace was saved';
  exception when check_violation then null; end;
  begin
    insert into public.lens_workspaces(owner_id,revision,workspace) values ('11111111-1111-4111-8111-111111111111','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f3','{"version":1,"activeProject":null,"projects":[]}');
    raise exception 'a row for another owner was inserted';
  exception when insufficient_privilege or unique_violation then null; end;
  begin
    delete from public.lens_workspaces;
    raise exception 'lens boards unexpectedly deletable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',false);
select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ begin
  assert (select count(*) from public.lens_workspaces)=0, 'revoked access must not read the own board';
end $$;
reset role;
