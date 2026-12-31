-- 렌즈: one board workspace per person (projects, cards, presses, clears), a private photo folder for the moments
-- that were cleared, and the daily-dots trigger. The app writes the whole workspace and checks the revision.
begin;

insert into public.app_modules (module_id) values ('lens')
on conflict (module_id) do nothing;

create table public.lens_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object'
    and workspace->'version' = '1'::jsonb
    and jsonb_typeof(workspace->'projects') = 'array'
  )
);

alter table public.lens_workspaces enable row level security;
revoke all on public.lens_workspaces from public, anon, authenticated;
-- No delete: a project is closed inside the workspace, and what was cleared stays.
grant select, insert, update on public.lens_workspaces to authenticated;

create policy own_lens_workspace on public.lens_workspaces for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('lens')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('lens')));

-- Photos of cleared achievements: "<owner_id>/<uuid>.webp|jpg", shrunk to at most 300 KB by the app.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lens-photos', 'lens-photos', false, 307200, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy lens_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'lens-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('lens')));
create policy lens_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'lens-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('lens')));
create policy lens_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'lens-photos' and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.can_access_module('lens')));

commit;

-- Daily dots: a save by the signed-in account marks today for the app (202612220003_app_activity_days.sql).
do $$
begin
  if to_regprocedure('app_private.record_activity()') is not null or exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app_private' and p.proname = 'record_activity'
  ) then
    drop trigger if exists record_activity on public.lens_workspaces;
    create trigger record_activity after insert or update on public.lens_workspaces
      for each statement execute function app_private.record_activity('lens');
  end if;
end;
$$;
