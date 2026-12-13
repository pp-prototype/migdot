-- 갈피 코스: saved places strung into a day course, visits made when the course is done,
-- and each member's rating and short review for the course and for every stop.
begin;

create table public.galpi_courses (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.galpi_spaces(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  course_date date,
  status text not null default 'planned' check (status in ('planned', 'done', 'cancelled')),
  memo text not null default '' check (char_length(memo) <= 1000),
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A finished course has the day it happened.
  check (status <> 'done' or course_date is not null),
  unique (id, space_id)
);
create index galpi_courses_space_idx on public.galpi_courses(space_id);

create table public.galpi_course_stops (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  course_id uuid not null,
  place_id uuid not null,
  position smallint not null check (position between 1 and 12),
  start_time time,
  memo text not null default '' check (char_length(memo) <= 200),
  unique (course_id, position),
  foreign key (course_id, space_id) references public.galpi_courses(id, space_id) on delete cascade,
  foreign key (place_id, space_id) references public.galpi_places(id, space_id) on delete cascade
);
create index galpi_course_stops_space_idx on public.galpi_course_stops(space_id);
create index galpi_course_stops_place_idx on public.galpi_course_stops(place_id);

create table public.galpi_visits (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  place_id uuid not null,
  visited_on date not null,
  course_id uuid,
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  created_at timestamptz not null default now(),
  unique (course_id, place_id),
  unique (id, space_id),
  foreign key (place_id, space_id) references public.galpi_places(id, space_id) on delete cascade,
  foreign key (course_id, space_id) references public.galpi_courses(id, space_id) on delete set null (course_id)
);
create index galpi_visits_space_idx on public.galpi_visits(space_id);

create table public.galpi_reviews (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  visit_id uuid not null,
  author_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (visit_id, author_id),
  foreign key (visit_id, space_id) references public.galpi_visits(id, space_id) on delete cascade
);
create index galpi_reviews_space_idx on public.galpi_reviews(space_id);

create table public.galpi_course_reviews (
  space_id uuid not null,
  course_id uuid not null,
  author_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (course_id, author_id),
  foreign key (course_id, space_id) references public.galpi_courses(id, space_id) on delete cascade
);
create index galpi_course_reviews_space_idx on public.galpi_course_reviews(space_id);

alter table public.galpi_courses enable row level security;
alter table public.galpi_course_stops enable row level security;
alter table public.galpi_visits enable row level security;
alter table public.galpi_reviews enable row level security;
alter table public.galpi_course_reviews enable row level security;
revoke all on public.galpi_courses, public.galpi_course_stops, public.galpi_visits, public.galpi_reviews, public.galpi_course_reviews
  from public, anon, authenticated;

grant select, insert, delete on public.galpi_courses, public.galpi_course_stops, public.galpi_visits,
  public.galpi_reviews, public.galpi_course_reviews to authenticated;
grant update (title, course_date, status, memo, updated_at) on public.galpi_courses to authenticated;
grant update (visited_on) on public.galpi_visits to authenticated;
grant update (rating, body, updated_at) on public.galpi_reviews, public.galpi_course_reviews to authenticated;

create policy galpi_course_read on public.galpi_courses for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_course_add on public.galpi_courses for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and created_by = (select auth.uid()));
create policy galpi_course_edit on public.galpi_courses for update to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)))
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_course_remove on public.galpi_courses for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

create policy galpi_stop_read on public.galpi_course_stops for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_stop_add on public.galpi_course_stops for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_stop_remove on public.galpi_course_stops for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

create policy galpi_visit_read on public.galpi_visits for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_visit_add on public.galpi_visits for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and created_by = (select auth.uid()));
create policy galpi_visit_edit on public.galpi_visits for update to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)))
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_visit_remove on public.galpi_visits for delete to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));

-- Reviews: every member reads them; only the author writes, changes or removes their own.
create policy galpi_review_read on public.galpi_reviews for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_review_add on public.galpi_reviews for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and author_id = (select auth.uid()));
create policy galpi_review_edit on public.galpi_reviews for update to authenticated
  using ((select public.can_access_module('galpi')) and author_id = (select auth.uid()))
  with check ((select public.can_access_module('galpi')) and author_id = (select auth.uid()));
create policy galpi_review_remove on public.galpi_reviews for delete to authenticated
  using ((select public.can_access_module('galpi')) and author_id = (select auth.uid()));

create policy galpi_course_review_read on public.galpi_course_reviews for select to authenticated
  using ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id)));
create policy galpi_course_review_add on public.galpi_course_reviews for insert to authenticated
  with check ((select public.can_access_module('galpi')) and (select app_private.is_galpi_member(space_id))
    and author_id = (select auth.uid()));
create policy galpi_course_review_edit on public.galpi_course_reviews for update to authenticated
  using ((select public.can_access_module('galpi')) and author_id = (select auth.uid()))
  with check ((select public.can_access_module('galpi')) and author_id = (select auth.uid()));
create policy galpi_course_review_remove on public.galpi_course_reviews for delete to authenticated
  using ((select public.can_access_module('galpi')) and author_id = (select auth.uid()));

-- Replaces a course's stops in one go, so a reorder never leaves half the rows moved.
-- Runs as the caller: the policies above still decide who may do it.
-- stops: [{ "place_id": uuid, "start_time": "HH:MM" | null, "memo": text }], at most 12.
create function public.galpi_save_course_stops(target_course uuid, stops jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare course_space uuid;
begin
  select space_id into course_space from public.galpi_courses where id = target_course;
  if course_space is null then
    raise exception 'galpi:no-course' using errcode = '42501';
  end if;
  if jsonb_typeof(stops) <> 'array' or jsonb_array_length(stops) > 12 then
    raise exception 'galpi:too-many-stops' using errcode = '23514';
  end if;
  delete from public.galpi_course_stops where course_id = target_course;
  insert into public.galpi_course_stops(space_id, course_id, place_id, position, start_time, memo)
    select course_space, target_course, (item->>'place_id')::uuid, ordinality::smallint,
      nullif(item->>'start_time', '')::time, coalesce(item->>'memo', '')
    from jsonb_array_elements(stops) with ordinality as t(item, ordinality);
  update public.galpi_courses set updated_at = now() where id = target_course;
end;
$$;

-- Marks a course done on the given day and records one visit per place in it.
-- Doing it again moves those visits to the new day.
create function public.galpi_finish_course(target_course uuid, visited date)
returns integer language plpgsql security invoker set search_path = '' as $$
declare course_space uuid; made integer;
begin
  update public.galpi_courses set status = 'done', course_date = visited, updated_at = now()
    where id = target_course returning space_id into course_space;
  if course_space is null then
    raise exception 'galpi:no-course' using errcode = '42501';
  end if;
  insert into public.galpi_visits(space_id, place_id, visited_on, course_id)
    select distinct course_space, s.place_id, visited, target_course
    from public.galpi_course_stops s where s.course_id = target_course
  on conflict (course_id, place_id) do update set visited_on = excluded.visited_on;
  get diagnostics made = row_count;
  return made;
end;
$$;

-- Takes a finished course back to planned. Visits it made go too, unless someone already reviewed them.
create function public.galpi_reopen_course(target_course uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.galpi_courses set status = 'planned', updated_at = now() where id = target_course;
  if not found then
    raise exception 'galpi:no-course' using errcode = '42501';
  end if;
  delete from public.galpi_visits v where v.course_id = target_course
    and not exists(select 1 from public.galpi_reviews r where r.visit_id = v.id);
end;
$$;

revoke all on function public.galpi_save_course_stops(uuid, jsonb), public.galpi_finish_course(uuid, date),
  public.galpi_reopen_course(uuid) from public, anon, authenticated;
grant execute on function public.galpi_save_course_stops(uuid, jsonb), public.galpi_finish_course(uuid, date),
  public.galpi_reopen_course(uuid) to authenticated;

do $$ begin
  if exists(select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.galpi_courses, public.galpi_course_stops, public.galpi_visits,
      public.galpi_reviews, public.galpi_course_reviews;
  end if;
end $$;

commit;
