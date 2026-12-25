-- 스틸라 as a pen pal (roadmap R9): postcards written overnight and handed over once.
-- The mail itself stays in stilla_workspaces under `penpal`. Needs 202612260001_ai_gateway.sql. Safe to re-run.
begin;

-- Who gets today's postcard written ahead: they read the last one, within the past week.
-- Also forgets what is left of older days, so no letters linger in the queue.
create or replace function public.stilla_due(target_day date)
returns table (owner_id uuid, workspace jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_queue q set input = '{}', answer = null
    where q.job = 'stilla-postcard' and q.for_day < target_day and q.status in ('done', 'refused', 'failed')
      and (q.input <> '{}' or q.answer is not null);
  return query
    select w.owner_id, w.workspace from public.stilla_workspaces w
    where jsonb_typeof(w.workspace->'penpal'->'friend') = 'object'
      and w.workspace->'penpal'->'mail'->-1->>'day' between (target_day - 7)::text and (target_day - 1)::text
      and w.workspace->'penpal'->'mail'->-1 ? 'readAt'
      and app_private.user_can_access(w.owner_id, 'stilla')
      and not exists (select 1 from public.ai_queue q where q.owner_id = w.owner_id and q.job = 'stilla-postcard' and q.for_day = target_day);
end;
$$;

-- Hands the caller their own prepared postcard, once, and forgets it. Null when there is none.
create or replace function public.take_stilla_postcard(target_day date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare item uuid; written jsonb;
begin
  if not coalesce(public.can_access_module('stilla'), false) then raise exception 'Stilla access required' using errcode = '42501'; end if;
  select q.id, q.answer into item, written from public.ai_queue q
    where q.owner_id = auth.uid() and q.job = 'stilla-postcard' and q.for_day = target_day and q.status = 'done' and q.answer is not null
    for update;
  if item is null then return null; end if;
  update public.ai_queue set input = '{}', answer = null where id = item;
  return written;
end;
$$;

revoke all on function public.stilla_due(date), public.take_stilla_postcard(date) from public, anon, authenticated;
grant execute on function public.stilla_due(date) to service_role;
grant execute on function public.take_stilla_postcard(date) to authenticated;

commit;
