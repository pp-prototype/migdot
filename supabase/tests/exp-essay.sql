-- Reuse the owner created by the common tests and add an isolated member fixture.
insert into auth.users(id,email) values ('88888888-8888-4888-8888-888888888888','essay-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.exp_essay_workspaces;
    raise exception 'anonymous workspace read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('88888888-8888-4888-8888-888888888888',true);
select public.admin_set_module_access('88888888-8888-4888-8888-888888888888','exp-essay',true);
insert into public.exp_essay_workspaces(revision,workspace) values
 ('11111111-1111-4111-8111-111111111110','{"games":[],"docs":[],"handbook":{"overview-0":"owner"}}');

select set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false);
do $$ declare modified int; begin
  assert (select count(*) from public.exp_essay_workspaces)=0, 'another account can read owner data';
  insert into public.exp_essay_workspaces(revision,workspace) values
   ('88888888-8888-4888-8888-888888888880','{"games":[],"docs":[],"observations":[],"images":{}}');
  update public.exp_essay_workspaces set workspace='{"games":[],"docs":[]}'
   where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner data';
  update public.exp_essay_workspaces set revision='88888888-8888-4888-8888-888888888881'
   where revision='88888888-8888-4888-8888-888888888880';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.exp_essay_workspaces set workspace='{"games":[],"docs":[]}'
   where revision='88888888-8888-4888-8888-888888888880';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('88888888-8888-4888-8888-888888888888','exp-essay',false);
select set_config('request.jwt.claim.sub','88888888-8888-4888-8888-888888888888',false);
do $$ begin
  assert (select count(*) from public.exp_essay_workspaces)=0, 'revoked access must not read an existing workspace';
end $$;
reset role;
