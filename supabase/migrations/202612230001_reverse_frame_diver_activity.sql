-- Daily dots for 리버스프레임 다이버: a save by the signed-in account marks today for the app,
-- like every other app's tables in 202612220003_app_activity_days.sql (the two branches were written in parallel).
-- No backfill: answers in the workspace JSON carry no day the dots could trust.
do $$
begin
  if to_regclass('public.reverse_frame_diver_workspaces') is not null then
    drop trigger if exists record_activity on public.reverse_frame_diver_workspaces;
    create trigger record_activity after insert or update on public.reverse_frame_diver_workspaces
      for each statement execute function app_private.record_activity('reverse-frame-diver');
  end if;
end;
$$;
