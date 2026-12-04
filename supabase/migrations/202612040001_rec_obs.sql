-- REC-OBS: one broadcast overlay record per account, read by a linked computer through its device key.
begin;

insert into public.app_modules (module_id) values ('rec-obs')
on conflict (module_id) do nothing;

create table public.rec_obs_overlays (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  mode text not null default 'wide' check (mode in ('wide', 'retro')),
  broadcast text not null default 'PLAYING' check (broadcast in ('PLAYING', 'BREAK', 'AFK')),
  game text not null default '' check (char_length(game) <= 40),
  goal text not null default '' check (char_length(goal) <= 65),
  run text not null default '' check (char_length(run) <= 12),
  best text not null default '' check (char_length(best) <= 60),
  logo boolean not null default true,
  current integer check (current >= 0),
  total integer check (total >= 0),
  notes text not null default '' check (char_length(notes) <= 100),
  updated_at timestamptz not null default now()
);

create function app_private.rec_obs_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger rec_obs_overlays_touch before insert or update on public.rec_obs_overlays
  for each row execute function app_private.rec_obs_touch();

alter table public.rec_obs_overlays enable row level security;
revoke all on public.rec_obs_overlays from public, anon, authenticated;
grant select, insert, update on public.rec_obs_overlays to authenticated;
create policy own_rec_obs_overlay on public.rec_obs_overlays for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('rec-obs')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('rec-obs')));

-- Linked computers. Only a SHA-256 hash of each key is stored; the key is shown once.
create table public.rec_obs_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  label text not null check (char_length(label) between 1 and 40),
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
alter table public.rec_obs_devices enable row level security;
revoke all on public.rec_obs_devices from public, anon, authenticated;
grant select (id, owner_id, label, created_at, last_seen_at), delete on public.rec_obs_devices to authenticated;
create policy own_rec_obs_devices on public.rec_obs_devices for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('rec-obs')));

create function public.rec_obs_create_device(device_label text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare actor uuid := auth.uid(); new_key text;
begin
  if actor is null or not public.can_access_module('rec-obs') then
    raise exception 'REC-OBS access required' using errcode = '42501';
  end if;
  if (select count(*) from public.rec_obs_devices where owner_id = actor) >= 5 then
    raise exception 'Too many linked computers' using errcode = '54000';
  end if;
  new_key := 'recobs_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.rec_obs_devices(owner_id, label, key_hash)
    values (actor, btrim(device_label), encode(sha256(convert_to(new_key, 'UTF8')), 'hex'));
  return new_key;
end;
$$;
revoke all on function public.rec_obs_create_device(text) from public, anon, authenticated;
grant execute on function public.rec_obs_create_device(text) to authenticated;

-- Called by the local REC-OBS server with the publishable key only.
-- Returns null for an unknown key or an owner who lost module access.
-- When known_updated_at matches, the overlay body is omitted to keep each poll small.
create function public.rec_obs_pull(device_key text, known_updated_at timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare device public.rec_obs_devices%rowtype; overlay public.rec_obs_overlays%rowtype;
begin
  if device_key is null or char_length(device_key) > 100 then return null; end if;
  select * into device from public.rec_obs_devices
    where key_hash = encode(sha256(convert_to(device_key, 'UTF8')), 'hex');
  if not found then return null; end if;
  if not exists(select 1 from public.app_members m
      join public.app_modules a on a.module_id = 'rec-obs' and a.enabled
      where m.user_id = device.owner_id and m.active
        and (m.role = 'owner' or exists(select 1 from public.app_module_grants g
          where g.user_id = m.user_id and g.module_id = 'rec-obs'))) then
    return null;
  end if;
  update public.rec_obs_devices set last_seen_at = now()
    where id = device.id and (last_seen_at is null or last_seen_at < now() - interval '1 minute');
  select * into overlay from public.rec_obs_overlays where owner_id = device.owner_id;
  if not found then return jsonb_build_object('updated_at', null, 'overlay', null); end if;
  if known_updated_at is not null and known_updated_at = overlay.updated_at then
    return jsonb_build_object('updated_at', overlay.updated_at, 'changed', false);
  end if;
  return jsonb_build_object('updated_at', overlay.updated_at, 'changed', true, 'overlay',
    to_jsonb(overlay) - 'owner_id' - 'updated_at');
end;
$$;
revoke all on function public.rec_obs_pull(text, timestamptz) from public, anon, authenticated;
grant execute on function public.rec_obs_pull(text, timestamptz) to anon, authenticated;

commit;
