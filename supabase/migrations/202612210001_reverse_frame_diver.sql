-- 리버스프레임 다이버: one research workspace per person (targets and answers to the question bank),
-- and one private photo folder per person in the reverse-frame-diver-photos bucket ("<owner_id>/<uuid>.webp").
-- The question bank itself lives in the app code; the workspace keeps only question ids and answers.
begin;

insert into public.app_modules (module_id) values ('reverse-frame-diver')
on conflict (module_id) do nothing;

create table public.reverse_frame_diver_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object'
    and workspace->'version' = '1'::jsonb
    and jsonb_typeof(workspace->'targets') = 'array'
    and jsonb_typeof(workspace->'observations') = 'array'
  )
);

alter table public.reverse_frame_diver_workspaces enable row level security;
revoke all on public.reverse_frame_diver_workspaces from public, anon, authenticated;
-- No delete: removing a target is a workspace update; erasing the whole row is decided together with export.
grant select, insert, update on public.reverse_frame_diver_workspaces to authenticated;

create policy own_reverse_frame_diver_workspace on public.reverse_frame_diver_workspaces for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('reverse-frame-diver')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('reverse-frame-diver')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reverse-frame-diver-photos', 'reverse-frame-diver-photos', false, 2097152, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Read through signed URLs, add and remove: only one's own folder, and only while the module is granted.
create policy reverse_frame_diver_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'reverse-frame-diver-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('reverse-frame-diver')));
create policy reverse_frame_diver_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'reverse-frame-diver-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('reverse-frame-diver')));
create policy reverse_frame_diver_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'reverse-frame-diver-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('reverse-frame-diver')));

commit;
