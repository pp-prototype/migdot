begin;

insert into public.app_modules (module_id) values ('wear-and-out')
on conflict (module_id) do nothing;

-- One wardrobe per account: items, wear records, saved outfits and the avatar profile.
-- Photos live in the private wear-and-out bucket; the JSON keeps only their paths.
create table public.wear_and_out_wardrobes (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  wardrobe jsonb not null check (
    jsonb_typeof(wardrobe) = 'object'
    and wardrobe ?& array['items', 'wears', 'presets', 'profile']
    and jsonb_typeof(wardrobe->'items') = 'array'
    and jsonb_typeof(wardrobe->'wears') = 'array'
    and jsonb_typeof(wardrobe->'presets') = 'array'
    and jsonb_typeof(wardrobe->'profile') = 'object'
    and pg_column_size(wardrobe) <= 4194304
  )
);

alter table public.wear_and_out_wardrobes enable row level security;
revoke all on public.wear_and_out_wardrobes from public, anon, authenticated;
grant select, insert, update on public.wear_and_out_wardrobes to authenticated;

create policy own_wear_and_out_wardrobe on public.wear_and_out_wardrobes for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('wear-and-out')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('wear-and-out')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wear-and-out', 'wear-and-out', false, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Objects are stored as <owner id>/<item id>/<file>; only the owner's own folder is reachable.
create policy wear_and_out_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'wear-and-out' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('wear-and-out')));
create policy wear_and_out_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'wear-and-out' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('wear-and-out')));
create policy wear_and_out_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'wear-and-out' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('wear-and-out')));

commit;
