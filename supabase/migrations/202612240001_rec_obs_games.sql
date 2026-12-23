-- REC-OBS: one record board per game (service card, item 3).
-- Switching games restores that game's last board instead of making the player remember it.
-- next_note is the memo for the next broadcast; it stays in MIG DOT and never reaches the overlay.
-- The overlay row (rec_obs_overlays) still holds what is on air now; rec_obs_pull is unchanged.
begin;

create table public.rec_obs_games (
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  game text not null check (char_length(btrim(game)) between 1 and 40),
  goal text not null default '' check (char_length(goal) <= 65),
  run text not null default '' check (char_length(run) <= 12),
  best text not null default '' check (char_length(best) <= 60),
  current integer check (current >= 0),
  total integer check (total >= 0),
  notes text not null default '' check (char_length(notes) <= 100),
  next_note text not null default '' check (char_length(next_note) <= 200),
  updated_at timestamptz not null default now(),
  primary key (owner_id, game)
);

create trigger rec_obs_games_touch before insert or update on public.rec_obs_games
  for each row execute function app_private.rec_obs_touch();

alter table public.rec_obs_games enable row level security;
revoke all on public.rec_obs_games from public, anon, authenticated;
grant select, insert, update, delete on public.rec_obs_games to authenticated;
create policy own_rec_obs_games on public.rec_obs_games for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.can_access_module('rec-obs')))
  with check (owner_id = (select auth.uid()) and (select public.can_access_module('rec-obs')));

-- The game on air today becomes the first saved board.
insert into public.rec_obs_games (owner_id, game, goal, run, best, current, total, notes, updated_at)
  select owner_id, btrim(game), goal, run, best, current, total, notes, updated_at
  from public.rec_obs_overlays where btrim(game) <> ''
on conflict (owner_id, game) do nothing;

commit;
