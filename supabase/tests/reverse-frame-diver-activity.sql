\set ON_ERROR_STOP on
-- Daily dots: saving a 리버스프레임 다이버 workspace marks today for the app.
reset role;
do $$
declare owner uuid := (select owner_id from public.reverse_frame_diver_workspaces order by owner_id limit 1);
begin
  assert owner is not null, 'the 리버스프레임 다이버 test must leave a workspace behind';
  perform set_config('request.jwt.claim.sub', owner::text, false);
  update public.reverse_frame_diver_workspaces set revision = gen_random_uuid() where owner_id = owner;
  assert exists(select 1 from public.app_activity_days where user_id = owner and module_id = 'reverse-frame-diver'
    and day = (now() at time zone 'Asia/Seoul')::date), 'a 리버스프레임 다이버 save must mark today';
end $$;
