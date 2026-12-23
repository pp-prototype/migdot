-- REC-OBS: milestones written by hand (service card, item 9), on the board on air and on each game's board.
-- Milestones: [{ "id": text, "text": text (1-40), "at": ISO time }], oldest first, at most 300.
-- The overlay pops a new one and keeps the latest in a log; the series stays with its game for the collection board
-- and recap later. rec_obs_pull is unchanged: it returns the new column with the rest of the overlay row.
-- Safe to run again: the function is replaced and the columns are added only when missing.
begin;

create or replace function app_private.rec_obs_milestones_valid(value jsonb, max_count integer) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(value) = 'array' and jsonb_array_length(value) <= max_count
    and not exists (
      select 1 from jsonb_array_elements(value) item
      where jsonb_typeof(item) <> 'object'
        or jsonb_typeof(item->'id') <> 'string' or char_length(item->>'id') not between 1 and 64
        or jsonb_typeof(item->'text') <> 'string' or char_length(btrim(item->>'text')) not between 1 and 40
        or jsonb_typeof(item->'at') <> 'string' or char_length(item->>'at') > 40
    )
$$;

alter table public.rec_obs_overlays
  add column if not exists milestones jsonb not null default '[]'::jsonb
  check (app_private.rec_obs_milestones_valid(milestones, 300));

alter table public.rec_obs_games
  add column if not exists milestones jsonb not null default '[]'::jsonb
  check (app_private.rec_obs_milestones_valid(milestones, 300));

commit;
