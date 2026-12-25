-- 1일 1극기 (hangjeok): two notices, only when the day is slipping (docs/meetings/2026-12-24-hangjeok-r5.md).
--   drill-evening: today's floor is still open. drill-return: yesterday was missed or was a planned day.
-- Needs 202612130004_today_push.sql and 202612230004_postit_stall_push.sql. Safe to re-run.
begin;

alter table public.execution_push_deliveries drop constraint if exists execution_push_deliveries_kind_check;
alter table public.execution_push_deliveries add constraint execution_push_deliveries_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines', 'postit-stall', 'drill-evening', 'drill-return'));

alter table public.push_preferences drop constraint if exists push_preferences_kind_check;
alter table public.push_preferences add constraint push_preferences_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines', 'postit-stall', 'drill-evening', 'drill-return'));

-- The app repeats these in src/shell/NotificationsPage.tsx and supabase/functions/_shared/today-push.ts.
create or replace function app_private.push_kinds()
returns table (kind text, module_id text, default_at time) language sql immutable set search_path = '' as $$
  values ('morning', null::text, time '08:00'), ('goal-review', 'goal-keeper', time '12:00'),
    ('tasks', 'execution-tracker', time '17:00'), ('wallet-evening', 'meta-wallet', time '20:00'),
    ('routines', 'execution-tracker', time '21:00'), ('postit-stall', 'post-it-learner', time '19:00'),
    ('drill-evening', 'hangjeok', time '20:00'), ('drill-return', 'hangjeok', time '08:00')
$$;
revoke all on function app_private.push_kinds() from public, anon, authenticated;

-- The training record only: weights and photos of the logbook never leave for a notice.
create or replace function public.drill_context(owner_ids uuid[])
returns table (owner_id uuid, training jsonb) language sql stable security definer set search_path = '' as $$
  select w.owner_id, w.workspace->'training' from public.hangjeok_workspaces w
  where w.owner_id = any(owner_ids) and jsonb_typeof(w.workspace->'training') = 'object'
$$;
revoke all on function public.drill_context(uuid[]) from public, anon, authenticated;
grant execute on function public.drill_context(uuid[]) to service_role;

commit;
