-- 갈피: shared spaces of saved places. Every row belongs to a space; members of the space
-- (who also hold the 'galpi' module grant) read and write it together.
begin;

insert into public.app_modules (module_id) values ('galpi')
on conflict (module_id) do nothing;

create table public.galpi_spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.galpi_members (
  space_id uuid not null references public.galpi_spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 20),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index galpi_members_user_idx on public.galpi_members(user_id);

create table public.galpi_places (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.galpi_spaces(id) on delete cascade,
  kind text not null check (kind in ('mat', 'bol', 'nol')),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  kakao_place_id text check (kakao_place_id ~ '^[0-9]{1,20}$'),
  kakao_category text not null default '' check (char_length(kakao_category) <= 200),
  category_group text not null default '' check (char_length(category_group) <= 10),
  address text not null default '' check (char_length(address) <= 200),
  road_address text not null default '' check (char_length(road_address) <= 200),
  phone text not null default '' check (char_length(phone) <= 30),
  lat double precision not null check (lat between 33 and 39),
  lng double precision not null check (lng between 124 and 132),
  region_sido text not null default '' check (char_length(region_sido) <= 20),
  region_sigungu text not null default '' check (char_length(region_sigungu) <= 30),
  note text not null default '' check (char_length(note) <= 1000),
  source text not null default 'kakao' check (source in ('kakao', 'legacy', 'manual')),
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (space_id, kakao_place_id),
  unique (id, space_id)
);
create index galpi_places_space_idx on public.galpi_places(space_id);

create table public.galpi_tags (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.galpi_spaces(id) on delete cascade,
  facet text not null check (facet in ('category', 'person', 'custom')),
  label text not null check (char_length(btrim(label)) between 1 and 30),
  -- A category tag can belong to one 갈래 so the category tab only shows it there.
  kind text check (kind in ('mat', 'bol', 'nol')),
  created_at timestamptz not null default now(),
  unique (space_id, facet, label),
  unique (id, space_id)
);

-- space_id is repeated so the composite keys refuse a link between two spaces.
create table public.galpi_place_tags (
  space_id uuid not null,
  place_id uuid not null,
  tag_id uuid not null,
  primary key (place_id, tag_id),
  foreign key (place_id, space_id) references public.galpi_places(id, space_id) on delete cascade,
  foreign key (tag_id, space_id) references public.galpi_tags(id, space_id) on delete cascade
);
create index galpi_place_tags_space_idx on public.galpi_place_tags(space_id);

create function app_private.is_galpi_member(target_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.galpi_members m
    where m.space_id = target_space and m.user_id = (select auth.uid()));
$$;
create function app_private.is_galpi_owner(target_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.galpi_members m
    where m.space_id = target_space and m.user_id = (select auth.uid()) and m.role = 'owner');
$$;
revoke all on function app_private.is_galpi_member(uuid), app_private.is_galpi_owner(uuid) from public, anon, authenticated;
grant execute on function app_private.is_galpi_member(uuid), app_private.is_galpi_owner(uuid) to authenticated;

alter table public.galpi_spaces enable row level security;
alter table public.galpi_members enable row level security;
alter table public.galpi_places enable row level security;
alter table public.galpi_tags enable row level security;
alter table public.galpi_place_tags enable row level security;
revoke all on public.galpi_spaces, public.galpi_members, public.galpi_places, public.galpi_tags, public.galpi_place_tags
  from public, anon, authenticated;

-- Spaces and memberships are created through the functions below, never inserted directly.
grant select on public.galpi_spaces to authenticated;
grant update (name) on public.galpi_spaces to authenticated;
grant select, delete on public.galpi_members to authenticated;
grant update (display_name) on public.galpi_members to authenticated;
grant select, insert, delete on public.galpi_places, public.galpi_tags, public.galpi_place_tags to authenticated;
grant update (kind, name, note, kakao_place_id, kakao_category, category_group, address, road_address, phone,
  lat, lng, region_sido, region_sigungu, updated_at) on public.galpi_places to authenticated;
grant update (label, kind) on public.galpi_tags to authenticated;

create policy galpi_space_read on public.galpi_spaces for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(id)));
create policy galpi_space_rename on public.galpi_spaces for update to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_owner(id)))
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_owner(id)));

create policy galpi_member_read on public.galpi_members for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_member_rename_self on public.galpi_members for update to authenticated
  using ((select public.can_access_module('galpi')) and user_id = (select auth.uid()))
  with check ((select public.can_access_module('galpi')) and user_id = (select auth.uid()));
-- A member may leave; an owner may remove other members. The owner row itself stays.
create policy galpi_member_leave_or_remove on public.galpi_members for delete to authenticated
  using ((select public.can_access_module('galpi')) and role = 'member'
    and (user_id = (select auth.uid()) or (select app_private.is_galpi_owner(space_id))));

create policy galpi_place_read on public.galpi_places for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_place_add on public.galpi_places for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and created_by = (select auth.uid()));
create policy galpi_place_edit on public.galpi_places for update to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)))
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_place_remove on public.galpi_places for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

create policy galpi_tag_read on public.galpi_tags for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_tag_add on public.galpi_tags for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_tag_edit on public.galpi_tags for update to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)))
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_tag_remove on public.galpi_tags for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

create policy galpi_place_tag_read on public.galpi_place_tags for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_place_tag_add on public.galpi_place_tags for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_place_tag_remove on public.galpi_place_tags for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

create function public.galpi_create_space(space_name text, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); created uuid;
begin
  if actor is null or not public.can_access_module('galpi') then
    raise exception 'Galpi access required' using errcode = '42501';
  end if;
  insert into public.galpi_spaces(name, created_by) values (btrim(space_name), actor) returning id into created;
  insert into public.galpi_members(space_id, user_id, role, display_name) values (created, actor, 'owner', btrim(my_name));
  return created;
end;
$$;

-- Adds an existing MIG DOT member who already holds the 'galpi' grant. Owners of the space only.
create function public.galpi_invite(target_space uuid, invite_email text, their_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invitee uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(171207001);
  if not public.can_access_module('galpi') or not app_private.is_galpi_owner(target_space) then
    raise exception 'Space owner required' using errcode = '42501';
  end if;
  select u.id into invitee from auth.users u where lower(u.email) = lower(btrim(invite_email)) limit 1;
  if invitee is null then
    raise exception 'galpi:no-member' using errcode = 'P0002';
  end if;
  if not exists(select 1 from public.app_members m
      join public.app_modules a on a.module_id = 'galpi' and a.enabled
      where m.user_id = invitee and m.active
        and (m.role = 'owner' or exists(select 1 from public.app_module_grants g
          where g.user_id = m.user_id and g.module_id = 'galpi'))) then
    raise exception 'galpi:no-grant' using errcode = 'P0001';
  end if;
  if exists(select 1 from public.galpi_members where space_id = target_space and user_id = invitee) then
    raise exception 'galpi:already-member' using errcode = 'P0001';
  end if;
  insert into public.galpi_members(space_id, user_id, role, display_name)
    values (target_space, invitee, 'member', btrim(their_name));
  return invitee;
end;
$$;

revoke all on function public.galpi_create_space(text, text), public.galpi_invite(uuid, text, text) from public, anon, authenticated;
grant execute on function public.galpi_create_space(text, text), public.galpi_invite(uuid, text, text) to authenticated;

-- Realtime change notices for the shared screens (hosted Supabase only).
do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.galpi_members, public.galpi_places, public.galpi_tags, public.galpi_place_tags;
  end if;
end $$;

commit;
