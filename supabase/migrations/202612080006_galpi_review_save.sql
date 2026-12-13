-- Saving a review was refused (permission denied for galpi_reviews): the app's upsert lists every column in
-- DO UPDATE SET, but members may only update rating, body and updated_at. These functions write my review for a
-- visit or a course and, on a second save, change only those three columns. They run as the caller, so the
-- existing policies still decide who may review what.
begin;

create function public.galpi_save_review(target_visit uuid, new_rating smallint, new_body text)
returns void language plpgsql security invoker set search_path = '' as $$
declare visit_space uuid;
begin
  select space_id into visit_space from public.galpi_visits where id = target_visit;
  if visit_space is null then
    raise exception 'galpi:no-visit' using errcode = '42501';
  end if;
  insert into public.galpi_reviews(space_id, visit_id, author_id, rating, body)
    values (visit_space, target_visit, auth.uid(), new_rating, coalesce(new_body, ''))
    on conflict (visit_id, author_id) do update set rating = excluded.rating, body = excluded.body, updated_at = now();
end;
$$;

create function public.galpi_save_course_review(target_course uuid, new_rating smallint, new_body text)
returns void language plpgsql security invoker set search_path = '' as $$
declare course_space uuid;
begin
  select space_id into course_space from public.galpi_courses where id = target_course;
  if course_space is null then
    raise exception 'galpi:no-course' using errcode = '42501';
  end if;
  insert into public.galpi_course_reviews(space_id, course_id, author_id, rating, body)
    values (course_space, target_course, auth.uid(), new_rating, coalesce(new_body, ''))
    on conflict (course_id, author_id) do update set rating = excluded.rating, body = excluded.body, updated_at = now();
end;
$$;

revoke all on function public.galpi_save_review(uuid, smallint, text), public.galpi_save_course_review(uuid, smallint, text)
  from public, anon, authenticated;
grant execute on function public.galpi_save_review(uuid, smallint, text), public.galpi_save_course_review(uuid, smallint, text)
  to authenticated;

commit;
