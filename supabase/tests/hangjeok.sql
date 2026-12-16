-- Reuse the owner created by the common tests and add an isolated sailor fixture.
insert into auth.users(id,email) values ('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8','hangjeok-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.hangjeok_workspaces;
    raise exception 'anonymous hangjeok read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',true);
select public.admin_set_module_access('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8','hangjeok',true);
insert into public.hangjeok_workspaces(revision,workspace) values
 ('11111111-1111-4111-8111-111111111113','{"version":1,"settings":{"onboarded":false},"purpose":{"content":""},"rules":[],"logs":[],"days":[],"measurements":[],"ports":[],"arrivals":[],"returns":[],"reviews":[]}');

select set_config('request.jwt.claim.sub','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',false);
do $$ declare modified int; begin
  assert (select count(*) from public.hangjeok_workspaces)=0, 'another account can read owner health logs';
  insert into public.hangjeok_workspaces(revision,workspace) values
   ('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d0','{"version":1,"settings":{"onboarded":false},"purpose":{"content":""},"rules":[],"logs":[],"days":[],"measurements":[],"ports":[],"arrivals":[],"returns":[],"reviews":[]}');
  update public.hangjeok_workspaces set revision='d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d9'
   where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner health logs';
  update public.hangjeok_workspaces set revision='d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1'
   where revision='d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d0';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.hangjeok_workspaces set revision='d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d2'
   where revision='d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d0';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
  begin
    update public.hangjeok_workspaces set workspace='{"version":1,"rules":[]}';
    raise exception 'a malformed health workspace was saved';
  exception when check_violation then null; end;
  begin
    insert into public.hangjeok_workspaces(owner_id,revision,workspace) values
     ('11111111-1111-4111-8111-111111111111','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d3','{"version":1,"settings":{"onboarded":false},"purpose":{"content":""},"rules":[],"logs":[],"days":[],"measurements":[],"ports":[],"arrivals":[],"returns":[],"reviews":[]}');
    raise exception 'a row for another owner was inserted';
  exception when insufficient_privilege or unique_violation then null; end;
  begin
    delete from public.hangjeok_workspaces;
    raise exception 'hangjeok logs unexpectedly deletable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8','hangjeok',false);
select set_config('request.jwt.claim.sub','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',false);
do $$ begin
  assert (select count(*) from public.hangjeok_workspaces)=0, 'revoked access must not read existing health logs';
end $$;
reset role;
