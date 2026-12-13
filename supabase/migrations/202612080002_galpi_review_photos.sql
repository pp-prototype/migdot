-- 갈피 2차: photos on place reviews (private Storage bucket), and visits recorded without a course.
begin;

-- Photos hang off a review; the composite key keeps them in the review's space.
alter table public.galpi_reviews add constraint galpi_reviews_id_space_key unique (id, space_id);

create table public.galpi_review_photos (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  review_id uuid not null,
  -- "<space_id>/<review_id>/<uuid>.webp" in the galpi-photos bucket
  storage_path text not null unique
    check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  position smallint not null default 0 check (position between 0 and 9),
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = space_id::text and split_part(storage_path, '/', 2) = review_id::text),
  foreign key (review_id, space_id) references public.galpi_reviews(id, space_id) on delete cascade
);
create index galpi_review_photos_space_idx on public.galpi_review_photos(space_id);
create index galpi_review_photos_review_idx on public.galpi_review_photos(review_id);

-- At most ten photos per review.
create function app_private.galpi_review_photo_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(hashtext(new.review_id::text));
  if (select count(*) from public.galpi_review_photos where review_id = new.review_id) >= 10 then
    raise exception 'galpi:too-many-photos' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger galpi_review_photo_limit before insert on public.galpi_review_photos
  for each row execute function app_private.galpi_review_photo_limit();

alter table public.galpi_review_photos enable row level security;
revoke all on public.galpi_review_photos from public, anon, authenticated;
grant select, insert, delete on public.galpi_review_photos to authenticated;
grant update (position) on public.galpi_review_photos to authenticated;

create policy galpi_review_photo_read on public.galpi_review_photos for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
-- Only onto one's own review.
create policy galpi_review_photo_add on public.galpi_review_photos for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and created_by = (select auth.uid())
    and exists(select 1 from public.galpi_reviews r where r.id = review_id and r.author_id = (select auth.uid())));
create policy galpi_review_photo_order on public.galpi_review_photos for update to authenticated
  using ((select public.can_access_module('galpi')) and created_by = (select auth.uid()))
  with check ((select public.can_access_module('galpi')) and created_by = (select auth.uid()));
create policy galpi_review_photo_remove on public.galpi_review_photos for delete to authenticated
  using ((select public.can_access_module('galpi')) and created_by = (select auth.uid()));

-- A visit someone already reviewed is not removed from under them (removing the place still cascades).
drop policy galpi_visit_remove on public.galpi_visits;
create policy galpi_visit_remove on public.galpi_visits for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and not exists(select 1 from public.galpi_reviews r where r.visit_id = galpi_visits.id));

-- The space a Storage object belongs to: the first folder of its name, when it is a uuid.
create function app_private.galpi_object_space(object_name text)
returns uuid language sql immutable set search_path = '' as $$
  select case when split_part(object_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(object_name, '/', 1)::uuid end;
$$;
revoke all on function app_private.galpi_object_space(text) from public, anon, authenticated;
grant execute on function app_private.galpi_object_space(text) to authenticated;

-- Private bucket: members of the space read through signed URLs.
do $$ begin
  if exists(select 1 from pg_catalog.pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('galpi-photos', 'galpi-photos', false, 2097152, array['image/webp'])
      on conflict (id) do update set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

    create policy galpi_photo_object_read on storage.objects for select to authenticated
      using (bucket_id = 'galpi-photos' and (select public.can_access_module('galpi'))
        and app_private.is_galpi_member(app_private.galpi_object_space(name)));
    create policy galpi_photo_object_add on storage.objects for insert to authenticated
      with check (bucket_id = 'galpi-photos' and (select public.can_access_module('galpi'))
        and app_private.is_galpi_member(app_private.galpi_object_space(name)));
    -- The uploader removes their file; any member may clear a file whose photo row is already gone
    -- (the place or review was removed), so no orphan stays behind.
    create policy galpi_photo_object_remove on storage.objects for delete to authenticated
      using (bucket_id = 'galpi-photos' and (owner_id = (select auth.uid())::text
        or ((select public.can_access_module('galpi')) and app_private.is_galpi_member(app_private.galpi_object_space(name))
          and not exists(select 1 from public.galpi_review_photos p where p.storage_path = objects.name))));
  end if;
end $$;

do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.galpi_review_photos;
  end if;
end $$;

commit;
