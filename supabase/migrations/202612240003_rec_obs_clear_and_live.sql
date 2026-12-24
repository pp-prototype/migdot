-- REC-OBS: the broadcast clock follows OBS, and a game can be cleared (service card, items 7 and 9).
-- live_since / live_active: when the OBS stream or recording started, reported by the local server through
--   rec_obs_report_live (device key only). MIG DOT reads it for the clock and the YouTube chapters.
-- finale_at: set by MIG DOT when the player marks the goal reached (or shows the finale again); the overlay plays the
--   QUEST CLEAR finale each time this value changes while it is on screen.
-- cleared_at: when a game's goal was reached; null while it is still being played (a cleared game can be reopened).
-- Safe to run again.
begin;

alter table public.rec_obs_overlays
  add column if not exists live_since timestamptz,
  add column if not exists live_active boolean not null default false,
  add column if not exists finale_at timestamptz;

alter table public.rec_obs_games
  add column if not exists cleared_at timestamptz;

-- Called by the local REC-OBS server with the publishable key when OBS starts or stops streaming or recording.
-- Returns false for an unknown key, an owner without module access or an owner with no overlay yet.
create or replace function public.rec_obs_report_live(device_key text, since timestamptz, active boolean)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare device public.rec_obs_devices%rowtype;
begin
  if device_key is null or char_length(device_key) > 100 or active is null then return false; end if;
  if since is not null and (since > now() + interval '5 minutes' or since < now() - interval '7 days') then return false; end if;
  select * into device from public.rec_obs_devices
    where key_hash = encode(sha256(convert_to(device_key, 'UTF8')), 'hex');
  if not found then return false; end if;
  if not exists(select 1 from public.app_members m
      join public.app_modules a on a.module_id = 'rec-obs' and a.enabled
      where m.user_id = device.owner_id and m.active
        and (m.role = 'owner' or exists(select 1 from public.app_module_grants g
          where g.user_id = m.user_id and g.module_id = 'rec-obs'))) then
    return false;
  end if;
  update public.rec_obs_overlays set live_since = coalesce(since, live_since), live_active = active
    where owner_id = device.owner_id;
  return found;
end;
$$;
revoke all on function public.rec_obs_report_live(text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.rec_obs_report_live(text, timestamptz, boolean) to anon, authenticated;

commit;
