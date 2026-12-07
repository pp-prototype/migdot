-- 갈피: who went on each visit. A companion is either a member of the space or one of its
-- "함께 간 사람" tags (free names such as 엄마 or 대학 친구들, kept for next time).
begin;

create table public.galpi_visit_companions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  visit_id uuid not null,
  user_id uuid references auth.users(id) on delete cascade,
  tag_id uuid,
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (tag_id is null)),
  unique (visit_id, user_id),
  unique (visit_id, tag_id),
  foreign key (visit_id, space_id) references public.galpi_visits(id, space_id) on delete cascade,
  foreign key (tag_id, space_id) references public.galpi_tags(id, space_id) on delete cascade
);
create index galpi_visit_companions_space_idx on public.galpi_visit_companions(space_id);

-- A tag companion must be a person tag; a member companion must belong to the space.
create function app_private.galpi_companion_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.tag_id is not null and not exists(select 1 from public.galpi_tags t where t.id = new.tag_id and t.facet = 'person') then
    raise exception 'galpi:not-a-person' using errcode = '23514';
  end if;
  if new.user_id is not null and not exists(select 1 from public.galpi_members m where m.space_id = new.space_id and m.user_id = new.user_id) then
    raise exception 'galpi:not-a-member' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger galpi_companion_check before insert on public.galpi_visit_companions
  for each row execute function app_private.galpi_companion_check();

alter table public.galpi_visit_companions enable row level security;
revoke all on public.galpi_visit_companions from public, anon, authenticated;
grant select, insert, delete on public.galpi_visit_companions to authenticated;

create policy galpi_companion_read on public.galpi_visit_companions for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_companion_add on public.galpi_visit_companions for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_companion_remove on public.galpi_visit_companions for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.galpi_visit_companions;
  end if;
end $$;

commit;
