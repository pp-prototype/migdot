-- Reuse the owner created by the common tests and add an isolated member fixture.
insert into auth.users(id,email) values ('77777777-7777-4777-8777-777777777777','keeper-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.goal_keeper_workspaces;
    raise exception 'anonymous goal keeper read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('77777777-7777-4777-8777-777777777777',true);
select public.admin_set_module_access('77777777-7777-4777-8777-777777777777','goal-keeper',true);
insert into public.goal_keeper_workspaces(revision,workspace) values
 ('11111111-1111-4111-8111-111111111112','{"version":1,"settings":{"activeLimit":3},"areas":[],"goals":[{"id":"owner"}],"measures":[],"progress":[],"projects":[],"tasks":[],"reviews":[]}');

select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',false);
do $$ declare modified int; begin
  assert (select count(*) from public.goal_keeper_workspaces)=0, 'another account can read owner goals';
  insert into public.goal_keeper_workspaces(revision,workspace) values
   ('77777777-7777-4777-8777-777777777770','{"version":1,"settings":{"activeLimit":3},"areas":[],"goals":[],"measures":[],"progress":[],"projects":[],"tasks":[],"reviews":[]}');
  update public.goal_keeper_workspaces set revision='77777777-7777-4777-8777-777777777779'
   where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner goals';
  update public.goal_keeper_workspaces set revision='77777777-7777-4777-8777-777777777771'
   where revision='77777777-7777-4777-8777-777777777770';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.goal_keeper_workspaces set revision='77777777-7777-4777-8777-777777777772'
   where revision='77777777-7777-4777-8777-777777777770';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
  begin
    update public.goal_keeper_workspaces set workspace='{"version":1,"goals":[]}';
    raise exception 'a malformed workspace was saved';
  exception when check_violation then null; end;
  begin
    delete from public.goal_keeper_workspaces;
    raise exception 'goal keeper history unexpectedly deletable';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('77777777-7777-4777-8777-777777777777','goal-keeper',false);
select set_config('request.jwt.claim.sub','77777777-7777-4777-8777-777777777777',false);
do $$ begin
  assert (select count(*) from public.goal_keeper_workspaces)=0, 'revoked access must not read existing goals';
end $$;
reset role;
