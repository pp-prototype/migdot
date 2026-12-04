-- Reuse the owner from the common tests and add an isolated member fixture.
insert into auth.users(id,email) values ('99999999-9999-4999-8999-999999999999','rec-member@example.invalid');

set role anon;
do $$ begin
  begin
    perform * from public.rec_obs_overlays;
    raise exception 'anonymous overlay read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.rec_obs_create_device('anon');
    raise exception 'anonymous device creation unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  assert public.rec_obs_pull('recobs_unknown') is null, 'unknown key must return null';
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('99999999-9999-4999-8999-999999999999',true);
select public.admin_set_module_access('99999999-9999-4999-8999-999999999999','rec-obs',true);
insert into public.rec_obs_overlays(game,goal,run,best,current,total,notes)
  values ('owner game','owner goal','1','10 F',1,10,'owner notes');

select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false);
create temporary table rec_keys(key text);
grant all on rec_keys to anon, authenticated;
insert into rec_keys select public.rec_obs_create_device('방송 컴퓨터');
do $$ declare modified int; begin
  assert (select count(*) from public.rec_obs_overlays)=0, 'another account can read owner overlay';
  update public.rec_obs_overlays set game='x' where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner overlay';
  insert into public.rec_obs_overlays(game,goal,run,best,notes,mode) values ('member game','m','2','20 F','m','retro');
  update public.rec_obs_overlays set style='fancy';
  update public.rec_obs_overlays set style='tape';
  begin
    update public.rec_obs_overlays set style='neon';
    raise exception 'unknown style unexpectedly saved';
  exception when check_violation then null; end;
  begin
    update public.rec_obs_overlays set game=repeat('x',41);
    raise exception 'over-long game unexpectedly saved';
  exception when check_violation then null; end;
  begin
    perform key_hash from public.rec_obs_devices;
    raise exception 'device key hash unexpectedly readable';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.rec_obs_devices)=1, 'own device must be listed';
end $$;
reset role;

set role anon;
do $$ declare key text := (select k.key from rec_keys k); first jsonb; second jsonb; begin
  first := public.rec_obs_pull(key);
  assert first->'overlay'->>'game'='member game', 'device must read its owner overlay';
  assert first->'overlay'->>'mode'='retro', 'overlay mode must be returned';
  assert first->'overlay'->>'style'='tape', 'overlay style must be returned';
  assert not (first->'overlay' ? 'owner_id'), 'owner id must not be exposed';
  second := public.rec_obs_pull(key, (first->>'updated_at')::timestamptz);
  assert second->>'changed'='false' and not (second ? 'overlay'), 'unchanged poll must omit the overlay';
end $$;
reset role;

-- Revoking module access stops the device immediately.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('99999999-9999-4999-8999-999999999999','rec-obs',false);
reset role;
set role anon;
do $$ begin
  assert public.rec_obs_pull((select k.key from rec_keys k)) is null, 'revoked owner device must not read';
end $$;
reset role;

-- Deleting the device disconnects it.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('99999999-9999-4999-8999-999999999999','rec-obs',true);
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false);
delete from public.rec_obs_devices;
reset role;
set role anon;
do $$ begin
  assert public.rec_obs_pull((select k.key from rec_keys k)) is null, 'deleted device must not read';
end $$;
reset role;
