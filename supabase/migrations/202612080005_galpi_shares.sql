-- 갈피 share requests: send one place or one course to another member as a copy.
-- The copy is a snapshot taken when it is sent; visits, reviews, photos of reviews and who went never travel.
begin;

alter table public.galpi_places drop constraint galpi_places_source_check;
alter table public.galpi_places add constraint galpi_places_source_check check (source in ('kakao', 'legacy', 'manual', 'shared'));
alter table public.galpi_places add column shared_from text not null default '' check (char_length(shared_from) <= 40);

create table public.galpi_shares (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  from_name text not null check (char_length(from_name) between 1 and 40),
  to_user uuid not null references auth.users(id) on delete cascade,
  to_email text not null check (char_length(to_email) between 3 and 320),
  item_kind text not null check (item_kind in ('place', 'course')),
  title text not null check (char_length(title) between 1 and 100),
  payload jsonb not null,
  message text not null default '' check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  accepted_space uuid references public.galpi_spaces(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
create index galpi_shares_to_idx on public.galpi_shares(to_user, status);
create index galpi_shares_from_idx on public.galpi_shares(from_user, status);

alter table public.galpi_shares enable row level security;
revoke all on public.galpi_shares from public, anon, authenticated;
grant select on public.galpi_shares to authenticated;
grant update (status, accepted_space, responded_at) on public.galpi_shares to authenticated;

create policy galpi_share_read on public.galpi_shares for select to authenticated
  using ((select public.can_access_module('galpi')) and (from_user = (select auth.uid()) or to_user = (select auth.uid())));
-- The receiver answers a waiting request; accepted ones name a space they belong to.
create policy galpi_share_answer on public.galpi_shares for update to authenticated
  using ((select public.can_access_module('galpi')) and to_user = (select auth.uid()) and status = 'pending')
  with check (to_user = (select auth.uid()) and status in ('accepted', 'declined')
    and (accepted_space is null or app_private.is_galpi_member(accepted_space)));
-- The sender may only withdraw a waiting request.
create policy galpi_share_cancel on public.galpi_shares for update to authenticated
  using ((select public.can_access_module('galpi')) and from_user = (select auth.uid()) and status = 'pending')
  with check (from_user = (select auth.uid()) and status = 'cancelled' and accepted_space is null);

-- What a place looks like inside a share: no ids, no authors, no visits.
create function app_private.galpi_place_snapshot(target_place uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'name', p.name, 'kind', p.kind, 'kakao_place_id', coalesce(p.kakao_place_id, ''), 'kakao_category', p.kakao_category,
    'category_group', p.category_group, 'address', p.address, 'road_address', p.road_address, 'phone', p.phone,
    'lat', p.lat, 'lng', p.lng, 'region_sido', p.region_sido, 'region_sigungu', p.region_sigungu, 'note', p.note,
    'photo_url', p.photo_url, 'photo_thumb', p.photo_thumb,
    'tags', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('label', t.label, 'kind', t.kind) order by t.label)
      from public.galpi_place_tags pt join public.galpi_tags t on t.id = pt.tag_id
      where pt.place_id = p.id and t.facet = 'category'), '[]'::jsonb))
  from public.galpi_places p where p.id = target_place;
$$;
revoke all on function app_private.galpi_place_snapshot(uuid) from public, anon, authenticated;

-- Sends a copy of one place or course to another member who holds the galpi grant.
create function public.galpi_share_send(item_kind text, item_id uuid, to_email text, note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  item_space uuid;
  receiver uuid;
  sender_name text;
  item_title text;
  snapshot jsonb;
  made uuid;
begin
  if me is null or not public.can_access_module('galpi') then
    raise exception 'galpi:no-grant' using errcode = '42501';
  end if;
  if item_kind = 'place' then
    select space_id, name into item_space, item_title from public.galpi_places where id = item_id;
  elsif item_kind = 'course' then
    select space_id, title into item_space, item_title from public.galpi_courses where id = item_id;
  else
    raise exception 'galpi:bad-share' using errcode = '22023';
  end if;
  if item_space is null or not app_private.is_galpi_member(item_space) then
    raise exception 'galpi:no-item' using errcode = '42501';
  end if;
  select u.id into receiver from auth.users u where lower(u.email) = lower(btrim(to_email)) limit 1;
  if receiver is null then
    raise exception 'galpi:no-member' using errcode = 'P0002';
  end if;
  if receiver = me then
    raise exception 'galpi:share-self' using errcode = 'P0001';
  end if;
  if not exists(select 1 from public.app_members m
      join public.app_modules a on a.module_id = 'galpi' and a.enabled
      where m.user_id = receiver and m.active
        and (m.role = 'owner' or exists(select 1 from public.app_module_grants g
          where g.user_id = m.user_id and g.module_id = 'galpi'))) then
    raise exception 'galpi:no-grant' using errcode = 'P0001';
  end if;
  if (select count(*) from public.galpi_shares where from_user = me and status = 'pending') >= 50 then
    raise exception 'galpi:too-many-shares' using errcode = '23514';
  end if;
  if char_length(coalesce(note, '')) > 200 then
    raise exception 'galpi:bad-share' using errcode = '22023';
  end if;

  if item_kind = 'place' then
    snapshot := app_private.galpi_place_snapshot(item_id);
  else
    select pg_catalog.jsonb_build_object('title', c.title, 'course_date', c.course_date, 'memo', c.memo,
      'stops', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'start_time', pg_catalog.to_char(s.start_time, 'HH24:MI'), 'memo', s.memo, 'place', app_private.galpi_place_snapshot(s.place_id))
        order by s.position) from public.galpi_course_stops s where s.course_id = c.id), '[]'::jsonb))
      into snapshot from public.galpi_courses c where c.id = item_id;
  end if;
  select display_name into sender_name from public.galpi_members where space_id = item_space and user_id = me;

  insert into public.galpi_shares(from_user, from_name, to_user, to_email, item_kind, title, payload, message)
    values (me, left(coalesce(nullif(btrim(sender_name), ''), '갈피 친구'), 40), receiver, left(btrim(to_email), 320),
      item_kind, left(item_title, 100), snapshot, btrim(coalesce(note, '')))
    returning id into made;
  return made;
end;
$$;

-- Finds the same place in a space, or makes it from a snapshot. Runs as the caller, so RLS decides.
create function app_private.galpi_import_place(target_space uuid, snapshot jsonb, sender text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare found uuid; tag jsonb; tag_id uuid;
begin
  select p.id into found from public.galpi_places p where p.space_id = target_space and (
      (snapshot->>'kakao_place_id' <> '' and p.kakao_place_id = snapshot->>'kakao_place_id')
      or (lower(btrim(p.name)) = lower(btrim(snapshot->>'name'))
        and abs(p.lat - (snapshot->>'lat')::float8) < 0.00045 and abs(p.lng - (snapshot->>'lng')::float8) < 0.00055))
    limit 1;
  if found is not null then
    return found;
  end if;
  insert into public.galpi_places(space_id, kind, name, kakao_place_id, kakao_category, category_group, address, road_address,
      phone, lat, lng, region_sido, region_sigungu, note, photo_url, photo_thumb, source, shared_from)
    values (target_space, snapshot->>'kind', snapshot->>'name', nullif(snapshot->>'kakao_place_id', ''),
      coalesce(snapshot->>'kakao_category', ''), coalesce(snapshot->>'category_group', ''), coalesce(snapshot->>'address', ''),
      coalesce(snapshot->>'road_address', ''), coalesce(snapshot->>'phone', ''), (snapshot->>'lat')::float8, (snapshot->>'lng')::float8,
      coalesce(snapshot->>'region_sido', ''), coalesce(snapshot->>'region_sigungu', ''), coalesce(snapshot->>'note', ''),
      coalesce(snapshot->>'photo_url', ''), coalesce(snapshot->>'photo_thumb', ''), 'shared', left(sender, 40))
    returning id into found;
  for tag in select * from pg_catalog.jsonb_array_elements(coalesce(snapshot->'tags', '[]'::jsonb)) loop
    insert into public.galpi_tags(space_id, facet, label, kind)
      values (target_space, 'category', tag->>'label', nullif(tag->>'kind', ''))
      on conflict (space_id, facet, label) do nothing;
    select t.id into tag_id from public.galpi_tags t where t.space_id = target_space and t.facet = 'category' and t.label = tag->>'label';
    insert into public.galpi_place_tags(space_id, place_id, tag_id) values (target_space, found, tag_id) on conflict do nothing;
  end loop;
  return found;
end;
$$;
revoke all on function app_private.galpi_import_place(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function app_private.galpi_import_place(uuid, jsonb, text) to authenticated;

-- Accepts a request into one of my spaces. Returns the place or course it made (or found).
create function public.galpi_share_accept(target_share uuid, target_space uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare request public.galpi_shares; made uuid; stop jsonb; stops jsonb := '[]'::jsonb;
begin
  select * into request from public.galpi_shares where id = target_share and to_user = auth.uid() and status = 'pending' for update;
  if not found then
    raise exception 'galpi:no-share' using errcode = '42501';
  end if;
  if not app_private.is_galpi_member(target_space) then
    raise exception 'galpi:no-space' using errcode = '42501';
  end if;
  if request.item_kind = 'place' then
    made := app_private.galpi_import_place(target_space, request.payload, request.from_name);
  else
    insert into public.galpi_courses(space_id, title, course_date, memo)
      values (target_space, request.payload->>'title', nullif(request.payload->>'course_date', '')::date, coalesce(request.payload->>'memo', ''))
      returning id into made;
    for stop in select * from pg_catalog.jsonb_array_elements(coalesce(request.payload->'stops', '[]'::jsonb)) loop
      stops := stops || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'place_id', app_private.galpi_import_place(target_space, stop->'place', request.from_name),
        'start_time', stop->>'start_time', 'memo', coalesce(stop->>'memo', '')));
    end loop;
    perform public.galpi_save_course_stops(made, stops);
  end if;
  update public.galpi_shares set status = 'accepted', accepted_space = target_space, responded_at = now() where id = target_share;
  return made;
end;
$$;

revoke all on function public.galpi_share_send(text, uuid, text, text), public.galpi_share_accept(uuid, uuid) from public, anon, authenticated;
grant execute on function public.galpi_share_send(text, uuid, text, text), public.galpi_share_accept(uuid, uuid) to authenticated;

do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.galpi_shares;
  end if;
end $$;

commit;
