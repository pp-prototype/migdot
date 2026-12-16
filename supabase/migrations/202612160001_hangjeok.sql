begin;

insert into public.app_modules (module_id) values ('hangjeok')
on conflict (module_id) do nothing;

-- 항적: one health logbook per person. Health and mood records live only here.
create table public.hangjeok_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object'
    and workspace->'version' = '1'::jsonb
    and jsonb_typeof(workspace->'settings') = 'object'
    and jsonb_typeof(workspace->'purpose') = 'object'
    and workspace ?& array['rules', 'logs', 'days', 'measurements', 'ports', 'arrivals', 'returns', 'reviews']
    and jsonb_typeof(workspace->'rules') = 'array'
    and jsonb_typeof(workspace->'logs') = 'array'
    and jsonb_typeof(workspace->'days') = 'array'
    and jsonb_typeof(workspace->'measurements') = 'array'
    and jsonb_typeof(workspace->'ports') = 'array'
    and jsonb_typeof(workspace->'arrivals') = 'array'
    and jsonb_typeof(workspace->'returns') = 'array'
    and jsonb_typeof(workspace->'reviews') = 'array'
  )
);

alter table public.hangjeok_workspaces enable row level security;
revoke all on public.hangjeok_workspaces from public, anon, authenticated;
-- No delete for now: erasing the account's health data is decided together with export (phase 2).
grant select, insert, update on public.hangjeok_workspaces to authenticated;

create policy own_hangjeok_workspace on public.hangjeok_workspaces for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('hangjeok')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('hangjeok')));

commit;
