-- Meta Wallet: the nightly spending notice is gone; the trainer calls on the report day and on payday only
-- (docs/meetings/2026-12-24-meta-wallet-r6.md). push_context already hands over the whole workspace.
-- 'wallet-evening' stays allowed in both checks because old rows still hold it.
-- Needs 202612240005_hangjeok_drill_push.sql. Safe to re-run.
begin;

alter table public.execution_push_deliveries drop constraint if exists execution_push_deliveries_kind_check;
alter table public.execution_push_deliveries add constraint execution_push_deliveries_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'wallet-report', 'wallet-payday', 'routines', 'postit-stall', 'drill-evening', 'drill-return'));

alter table public.push_preferences drop constraint if exists push_preferences_kind_check;
alter table public.push_preferences add constraint push_preferences_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'wallet-report', 'wallet-payday', 'routines', 'postit-stall', 'drill-evening', 'drill-return'));

-- The app repeats these in src/shell/NotificationsPage.tsx and supabase/functions/_shared/today-push.ts.
create or replace function app_private.push_kinds()
returns table (kind text, module_id text, default_at time) language sql immutable set search_path = '' as $$
  values ('morning', null::text, time '08:00'), ('goal-review', 'goal-keeper', time '12:00'),
    ('tasks', 'execution-tracker', time '17:00'), ('wallet-report', 'meta-wallet', time '12:30'),
    ('wallet-payday', 'meta-wallet', time '09:00'),
    ('routines', 'execution-tracker', time '21:00'), ('postit-stall', 'post-it-learner', time '19:00'),
    ('drill-evening', 'hangjeok', time '20:00'), ('drill-return', 'hangjeok', time '08:00')
$$;
revoke all on function app_private.push_kinds() from public, anon, authenticated;

commit;
