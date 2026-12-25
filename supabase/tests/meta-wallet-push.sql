-- Meta Wallet: the nightly spending notice is retired; report day and payday replace it (run after 202612240006).
begin;
insert into auth.users(id, email) values ('d6000000-0000-4000-8000-000000000001', 'wallet-push@example.invalid');
insert into public.app_members(user_id) values ('d6000000-0000-4000-8000-000000000001');
insert into public.app_module_grants(user_id, module_id) values ('d6000000-0000-4000-8000-000000000001', 'meta-wallet');
-- Set before the notice was retired: the row stays, and nothing is sent for it.
insert into public.push_preferences(owner_id, kind, enabled, send_at) values ('d6000000-0000-4000-8000-000000000001', 'wallet-evening', true, '20:00');
select set_config('request.jwt.claim.sub', 'd6000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select public.enable_push('https://fcm.googleapis.com/fcm/send/wallet-push', repeat('D', 87), repeat('D', 22));
select public.set_push_preference('morning', false, time '08:00');
select public.set_push_preference('wallet-report', true, time '12:30');
do $$ begin
  begin
    perform public.set_push_preference('wallet-evening', true, time '20:00');
    raise exception 'retired spending notice unexpectedly allowed';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from app_private.push_kinds() where module_id = 'meta-wallet') = 2;
  assert not exists (select from app_private.push_kinds() where kind = 'wallet-evening');
  assert (select count(*) from app_private.push_kinds() where module_id = 'hangjeok') = 2, 'other notices are kept';
end $$;
set local role service_role;
do $$
declare kinds text[];
begin
  select array_agg(c.kind) into kinds from public.claim_push_batch('2026-12-24 00:00Z') c;
  assert kinds = array['wallet-payday'], 'payday at 09:00';
  select array_agg(c.kind) into kinds from public.claim_push_batch('2026-12-24 03:30Z') c;
  assert kinds = array['wallet-report'], 'report day at 12:30';
  assert (select count(*) from public.claim_push_batch('2026-12-24 11:00Z')) = 0, 'no notice at 20:00';
end $$;
reset role;
rollback;
