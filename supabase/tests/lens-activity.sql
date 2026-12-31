\set ON_ERROR_STOP on
-- Daily dots: saving a 렌즈 workspace marks today for the app.
reset role;
do $$
declare owner uuid := (select owner_id from public.lens_workspaces order by owner_id limit 1);
begin
  assert owner is not null, 'the 렌즈 test must leave a workspace behind';
  perform set_config('request.jwt.claim.sub', owner::text, false);
  update public.lens_workspaces set revision = gen_random_uuid() where owner_id = owner;
  assert exists(select 1 from public.app_activity_days where user_id = owner and module_id = 'lens'
    and day = (now() at time zone 'Asia/Seoul')::date), 'a 렌즈 save must mark today';
end $$;
