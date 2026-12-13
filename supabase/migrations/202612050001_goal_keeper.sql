begin;

insert into public.app_modules (module_id) values ('goal-keeper')
on conflict (module_id) do nothing;

create table public.goal_keeper_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  revision uuid not null,
  workspace jsonb not null check (
    jsonb_typeof(workspace) = 'object'
    and workspace->'version' = '1'::jsonb
    and jsonb_typeof(workspace->'settings') = 'object'
    and workspace ?& array['areas', 'goals', 'measures', 'progress', 'projects', 'tasks', 'reviews']
    and jsonb_typeof(workspace->'areas') = 'array'
    and jsonb_typeof(workspace->'goals') = 'array'
    and jsonb_typeof(workspace->'measures') = 'array'
    and jsonb_typeof(workspace->'progress') = 'array'
    and jsonb_typeof(workspace->'projects') = 'array'
    and jsonb_typeof(workspace->'tasks') = 'array'
    and jsonb_typeof(workspace->'reviews') = 'array'
  )
);

alter table public.goal_keeper_workspaces enable row level security;
revoke all on public.goal_keeper_workspaces from public, anon, authenticated;
-- No delete: history is kept, and a mistaken goal is closed as stopped instead.
grant select, insert, update on public.goal_keeper_workspaces to authenticated;

create policy own_goal_keeper_workspace on public.goal_keeper_workspaces for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('goal-keeper')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('goal-keeper')));

commit;
