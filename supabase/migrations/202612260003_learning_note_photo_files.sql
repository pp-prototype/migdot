-- 포스트잇 러너: up to four photos on one post-it, kept as files in a private bucket ("<owner_id>/<uuid>.webp").
-- Earlier photos stay in photo_jpeg and count as one of the four.
begin;

alter table public.learning_notes
  add column photo_paths text[] not null default '{}',
  add constraint learning_notes_photo_count check (cardinality(photo_paths) + (photo_jpeg is not null)::integer <= 4),
  -- Only files in the owner's own folder.
  add constraint learning_notes_photo_paths check (
    array_position(photo_paths, null) is null
    and (cardinality(photo_paths) = 0 or array_to_string(photo_paths, ',') ~ (
      '^' || owner_id::text || '/[0-9a-f-]{36}\.(webp|jpg)(,' || owner_id::text || '/[0-9a-f-]{36}\.(webp|jpg))*$'))
  ),
  drop constraint learning_notes_has_content,
  add constraint learning_notes_has_content check (
    btrim(title) <> '' or btrim(body) <> '' or photo_jpeg is not null or cardinality(photo_paths) > 0
  );

grant insert (photo_paths), update (photo_paths) on public.learning_notes to authenticated;

-- The app shrinks a photo to at most 300 KB before upload; the bucket holds it to that.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-it-learner-photos', 'post-it-learner-photos', false, 307200, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Read through signed URLs, add and remove: only one's own folder, and only while the module is granted.
create policy post_it_learner_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'post-it-learner-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('post-it-learner')));
create policy post_it_learner_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'post-it-learner-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('post-it-learner')));
create policy post_it_learner_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-it-learner-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('post-it-learner')));

commit;
