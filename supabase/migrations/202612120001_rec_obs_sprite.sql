-- REC-OBS: the broadcaster's switch for a style's looping character sprite (Pixel Journal draws it on the bottom bar).
-- rec_obs_pull sends the whole row, so the local server picks the column up without a change.
alter table public.rec_obs_overlays add column sprite boolean not null default false;
