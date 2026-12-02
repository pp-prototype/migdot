begin;

insert into public.app_modules (module_id) values ('exp-essay')
on conflict (module_id) do nothing;

create table public.exp_essay_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object'
    and workspace ?& array['games', 'docs']
    and jsonb_typeof(workspace->'games') = 'array'
    and jsonb_typeof(workspace->'docs') = 'array'
  )
);

alter table public.exp_essay_workspaces enable row level security;
revoke all on public.exp_essay_workspaces from public, anon, authenticated;
grant select, insert, update on public.exp_essay_workspaces to authenticated;

create policy own_exp_essay_workspace on public.exp_essay_workspaces for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('exp-essay')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('exp-essay')));

commit;
