-- 항적 항해 사진: one private folder per person in the hangjeok-photos bucket ("<owner_id>/<uuid>.webp").
-- The logbook row keeps each photo's path, date and note; the files carry no EXIF (they are redrawn before upload).
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hangjeok-photos', 'hangjeok-photos', false, 2097152, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Read through signed URLs, add and remove: only one's own folder, and only while 항적 is granted.
create policy hangjeok_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'hangjeok-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('hangjeok')));
create policy hangjeok_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'hangjeok-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('hangjeok')));
create policy hangjeok_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'hangjeok-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('hangjeok')));

commit;
