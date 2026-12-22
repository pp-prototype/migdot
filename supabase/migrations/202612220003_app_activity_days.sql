-- MIG DOT daily dots: one row per account, Korean calendar day and app on which the account saved something.
-- The hub reads it for the streak, rest tokens and the dot picture (supabase/functions/_shared/daily-dots.ts).
-- Rows are written only by statement triggers on each app's tables, as the signed-in account that saved; work done
-- by the server itself (cron, service role: no auth.uid()) never counts, and reading or opening an app never writes.
-- Tables an environment does not have yet are skipped, so this file can run before or after any app migration;
-- run it again after adding an app's tables to attach the trigger there too (it is safe to re-run).
-- Requires 202611170001_common_auth_access.sql. Run as project database owner.
begin;

create table if not exists public.app_activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  module_id text not null check (module_id ~ '^[a-z][a-z0-9-]*$'),
  saves integer not null default 1 check (saves > 0),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (user_id, day, module_id)
);
alter table public.app_activity_days enable row level security;
revoke all on public.app_activity_days from anon, authenticated;
grant select on public.app_activity_days to authenticated;
drop policy if exists read_own_activity_days on public.app_activity_days;
create policy read_own_activity_days on public.app_activity_days for select to authenticated
  using (user_id = (select auth.uid()));

-- The signed-in account's days as one JSON value ([{day, modules}], oldest first), so no row limit cuts years short.
create or replace function public.get_activity_days()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'modules', modules) order by day), '[]'::jsonb)
  from (select day, array_agg(module_id order by module_id) as modules from public.app_activity_days
    where user_id = (select auth.uid()) group by day) d;
$$;
revoke all on function public.get_activity_days() from public, anon;
grant execute on function public.get_activity_days() to authenticated;

create or replace function app_private.record_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then return null; end if;
  insert into public.app_activity_days as a (user_id, day, module_id)
  values (actor, (now() at time zone 'Asia/Seoul')::date, tg_argv[0])
  on conflict (user_id, day, module_id) do update set saves = a.saves + 1, last_at = now();
  return null;
end;
$$;
revoke all on function app_private.record_activity() from public, anon, authenticated;

-- Which table belongs to which app. Habit Ninja shares the executioner's tables but counts as its own app.
do $$
declare
  link record;
begin
  for link in select * from (values
    ('execution_tasks', 'execution-tracker'), ('execution_task_events', 'execution-tracker'), ('execution_days', 'execution-tracker'),
    ('execution_routines', 'habit-ninja'), ('execution_routine_checks', 'habit-ninja'),
    ('learning_topics', 'post-it-learner'), ('learning_notes', 'post-it-learner'),
    ('meta_wallet_workspaces', 'meta-wallet'), ('stilla_workspaces', 'stilla'), ('exp_essay_workspaces', 'exp-essay'),
    ('goal_keeper_workspaces', 'goal-keeper'), ('hangjeok_workspaces', 'hangjeok'), ('wear_and_out_wardrobes', 'wear-and-out'),
    ('rec_obs_overlays', 'rec-obs'),
    ('galpi_places', 'galpi'), ('galpi_courses', 'galpi'), ('galpi_course_stops', 'galpi'), ('galpi_visits', 'galpi'),
    ('galpi_reviews', 'galpi'), ('galpi_course_reviews', 'galpi')
  ) as t(table_name, module_id) loop
    if to_regclass('public.' || link.table_name) is not null then
      execute format('drop trigger if exists record_activity on public.%I', link.table_name);
      execute format('create trigger record_activity after insert or update on public.%I for each statement execute function app_private.record_activity(%L)', link.table_name, link.module_id);
    end if;
  end loop;
end;
$$;

-- Fill in the days before this migration from what the apps already keep. Workspaces without dates inside
-- (exp=essay, Wear & Out) start counting from now.
create or replace function app_private.backfill_activity(module text, source text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  execute format('insert into public.app_activity_days (user_id, day, module_id)
    select distinct s.user_id, s.day, %L from (%s) s
    join auth.users u on u.id = s.user_id
    where s.day is not null and s.day <= (now() at time zone ''Asia/Seoul'')::date
    on conflict do nothing', module, source);
end;
$$;
revoke all on function app_private.backfill_activity(text, text) from public, anon, authenticated;

do $$
declare
  item record;
  seoul constant text := ' at time zone ''Asia/Seoul'')::date';
  iso constant text := '^\d{4}-\d{2}-\d{2}$';
begin
  for item in select * from (values
    ('execution_tasks', 'execution-tracker', 'select owner_id as user_id, (created_at' || seoul || ' as day from public.execution_tasks'),
    ('execution_task_events', 'execution-tracker', 'select owner_id, (happened_at' || seoul || ' from public.execution_task_events'),
    ('execution_days', 'execution-tracker', 'select owner_id, day from public.execution_days'),
    ('execution_routines', 'habit-ninja', 'select owner_id, created_on from public.execution_routines'),
    ('execution_routine_checks', 'habit-ninja', 'select owner_id, day from public.execution_routine_checks'),
    ('learning_topics', 'post-it-learner', 'select owner_id, (created_at' || seoul || ' from public.learning_topics'),
    ('learning_notes', 'post-it-learner', 'select owner_id, (created_at' || seoul || ' from public.learning_notes'),
    ('rec_obs_overlays', 'rec-obs', 'select owner_id, (updated_at' || seoul || ' from public.rec_obs_overlays'),
    ('galpi_places', 'galpi', 'select created_by, (created_at' || seoul || ' from public.galpi_places'),
    ('galpi_courses', 'galpi', 'select created_by, (created_at' || seoul || ' from public.galpi_courses'),
    ('galpi_visits', 'galpi', 'select created_by, (created_at' || seoul || ' from public.galpi_visits'),
    ('galpi_reviews', 'galpi', 'select author_id, (created_at' || seoul || ' from public.galpi_reviews'),
    ('meta_wallet_workspaces', 'meta-wallet', format('select owner_id, d::date from public.meta_wallet_workspaces, jsonb_object_keys(workspace->''journal'') d where d ~ %L', iso)),
    ('hangjeok_workspaces', 'hangjeok', format('select owner_id, e->>''day'' from public.hangjeok_workspaces, jsonb_array_elements(workspace->''logs'' || workspace->''measurements'' || workspace->''days'') e where e->>''day'' ~ %L', iso)),
    ('goal_keeper_workspaces', 'goal-keeper', format('select owner_id, e->>''at'' from public.goal_keeper_workspaces, jsonb_array_elements(workspace->''reviews'' || workspace->''progress'') e where e->>''at'' ~ %L
      union all select owner_id, c #>> ''{}'' from public.goal_keeper_workspaces, jsonb_array_elements(workspace->''projects'') p, jsonb_array_elements(coalesce(p->''checks'', ''[]'')) c where c #>> ''{}'' ~ %L', iso, iso)),
    ('stilla_workspaces', 'stilla', 'select owner_id, (to_timestamp((e->>''at'')::double precision / 1000)' || seoul || ' from public.stilla_workspaces, jsonb_array_elements(workspace->''reviews'') e where jsonb_typeof(e->''at'') = ''number''')
  ) as t(table_name, module_id, source) loop
    if to_regclass('public.' || item.table_name) is not null then
      -- Workspace JSON dates come back as text; the wrapper casts every source to (user_id, day).
      perform app_private.backfill_activity(item.module_id, 'select x.user_id, x.day::date as day from (' || item.source || ') as x(user_id, day)');
    end if;
  end loop;
end;
$$;

commit;
