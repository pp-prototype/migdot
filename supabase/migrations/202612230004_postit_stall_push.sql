-- "포스트잇 러너 · 멈춘 보드": one notice per stalled topic (docs/meetings/2026-12-23-post-it-learner-r2-states.md).
-- Adds the kind to the daily notices of 202612130004_today_push.sql. The sender reads the topics with
-- claim_learning_stalls (202612230003_learning_topic_states.sql). Safe to re-run.
begin;

alter table public.execution_push_deliveries drop constraint if exists execution_push_deliveries_kind_check;
alter table public.execution_push_deliveries add constraint execution_push_deliveries_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines', 'postit-stall'));

alter table public.push_preferences drop constraint if exists push_preferences_kind_check;
alter table public.push_preferences add constraint push_preferences_kind_check
  check (kind in ('morning', 'goal-review', 'tasks', 'wallet-evening', 'routines', 'postit-stall'));

-- The app repeats these in src/shell/NotificationsPage.tsx and supabase/functions/_shared/today-push.ts.
create or replace function app_private.push_kinds()
returns table (kind text, module_id text, default_at time) language sql immutable set search_path = '' as $$
  values ('morning', null::text, time '08:00'), ('goal-review', 'goal-keeper', time '12:00'),
    ('tasks', 'execution-tracker', time '17:00'), ('wallet-evening', 'meta-wallet', time '20:00'),
    ('routines', 'execution-tracker', time '21:00'), ('postit-stall', 'post-it-learner', time '19:00')
$$;
revoke all on function app_private.push_kinds() from public, anon, authenticated;

commit;
