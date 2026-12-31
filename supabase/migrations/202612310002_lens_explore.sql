-- Members can read explicitly published snapshots, never another member's workspace.
begin;
create or replace function public.lens_explore(search_text text default '', skip_rows integer default 0)
returns table (
  alias_name text, subject text, goal text, intro text, tier text,
  completed integer, total integer, highlights text[], upcoming text[], published text
)
language sql stable security definer set search_path = '' as $$
  select left(s->>'alias_name', 24), left(s->>'subject', 120), left(s->>'goal', 180),
    left(s->>'intro', 400), left(s->>'tier', 20),
    case when s->>'completed' ~ '^[0-9]{1,8}$' then (s->>'completed')::integer else 0 end,
    case when s->>'total' ~ '^[0-9]{1,8}$' then (s->>'total')::integer else 0 end,
    array(select left(v #>> '{}', 160) from jsonb_array_elements(
      case when jsonb_typeof(s->'highlights')='array' then s->'highlights' else '[]'::jsonb end
    ) v where jsonb_typeof(v)='string' limit 10),
    array(select left(v #>> '{}', 160) from jsonb_array_elements(
      case when jsonb_typeof(s->'upcoming')='array' then s->'upcoming' else '[]'::jsonb end
    ) v where jsonb_typeof(v)='string' limit 10),
    left(s->>'published', 24)
  from public.lens_workspaces w
  join public.app_members m on m.user_id=w.owner_id and m.active
  cross join lateral jsonb_array_elements(w.workspace->'projects') with ordinality as projects(p, pos)
  cross join lateral (select p->'showcase' as s) card
  where (select public.can_access_module('lens')) and w.owner_id <> (select auth.uid())
    and (m.role='owner' or exists (select 1 from public.app_module_grants g
          where g.user_id=w.owner_id and g.module_id='lens'))
    and s->'visible'='true'::jsonb
    and jsonb_typeof(s->'goal')='string' and jsonb_typeof(s->'subject')='string'
    and strpos(lower(concat_ws(' ',s->>'alias_name',s->>'subject',s->>'goal')),lower(left(coalesce(search_text,''),80)))>0
  order by left(s->>'published',24) desc nulls last, w.owner_id, pos
  limit 13 offset greatest(0,coalesce(skip_rows,0))
$$;
revoke all on function public.lens_explore(text,integer) from public, anon, authenticated;
grant execute on function public.lens_explore(text,integer) to authenticated;
commit;
