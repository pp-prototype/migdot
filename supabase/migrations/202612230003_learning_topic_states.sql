begin;

-- Topic states (service card, item 7): open, stalled (derived, 14 Seoul days without a post-it),
-- success and released. A closed topic can be reopened; closing again binds a new 책거리 board.
alter table public.learning_topics
  add column outcome text check (outcome in ('success', 'released')),
  add column closed_at timestamptz,
  add column reopened_at timestamptz,
  add column closing_note text not null default '' check (char_length(closing_note) <= 200),
  add column stall_reminded_at timestamptz,
  add constraint learning_topics_closed_state check ((outcome is null) = (closed_at is null));

-- The server stamps closing and reopening; the client only names the outcome.
create function public.stamp_learning_topic_state() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.outcome is distinct from old.outcome then
    if new.outcome is null then
      new.closed_at := null;
      new.reopened_at := now();
      new.closing_note := '';
    else
      new.closed_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger learning_topic_state before update of outcome on public.learning_topics
for each row execute function public.stamp_learning_topic_state();

-- Closing and the closing note are edits the other device must see, like a rename.
drop trigger learning_topic_version on public.learning_topics;
create trigger learning_topic_version before update of name, description, thumbnail_jpeg, outcome, closing_note on public.learning_topics
for each row execute function public.bump_learning_version();

grant update (outcome, closing_note) on public.learning_topics to authenticated;

-- For the sender only (service role): open topics whose last activity (created, reopened or last post-it)
-- is 14+ Seoul days before target_day and that were not reminded since that activity. Marks them reminded,
-- so each stall is told once (service card, item 7).
create function public.claim_learning_stalls(owner_ids uuid[], target_day date)
returns table (owner_id uuid, topic_id uuid, name text, last_heading text, last_day date)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
    with activity as (
      select t.id, t.owner_id, t.name,
        greatest(t.created_at, coalesce(t.reopened_at, t.created_at), coalesce(max(n.created_at), t.created_at)) as last_at
      from public.learning_topics t
      left join public.learning_notes n on n.topic_id = t.id and n.owner_id = t.owner_id
      where t.owner_id = any(owner_ids) and t.outcome is null
        and exists (
          select 1 from public.app_members m
          join public.app_modules a on a.module_id = 'post-it-learner' and a.enabled
          where m.user_id = t.owner_id and m.active
            and (m.role = 'owner' or exists (select 1 from public.app_module_grants g
              where g.user_id = m.user_id and g.module_id = a.module_id)))
      group by t.id
    ), due as (
      select a.* from activity a
      join public.learning_topics t on t.id = a.id
      where target_day - (a.last_at at time zone 'Asia/Seoul')::date >= 14
        and (t.stall_reminded_at is null or t.stall_reminded_at < a.last_at)
    ), marked as (
      update public.learning_topics t set stall_reminded_at = now()
      from due where t.id = due.id
      returning t.id
    )
    select due.owner_id, due.id, due.name,
      coalesce((
        select left(coalesce(nullif(btrim(n.title), ''), nullif(btrim(split_part(btrim(n.body), chr(10), 1)), ''),
          '포스트잇 #' || n.registration_number || ' 캡처'), 60)
        from public.learning_notes n where n.topic_id = due.id
        order by n.created_at desc, n.id limit 1
      ), ''),
      (due.last_at at time zone 'Asia/Seoul')::date
    from due join marked on marked.id = due.id;
end;
$$;

revoke all on function public.claim_learning_stalls(uuid[], date) from public, anon, authenticated;
grant execute on function public.claim_learning_stalls(uuid[], date) to service_role;

commit;
