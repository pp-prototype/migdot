-- REC-OBS: the character sprite the broadcaster picked from public/_rec-obs/sprites/catalog.json (null: none).
-- Pixel Journal draws it on the bottom bar. rec_obs_pull sends the whole row, so the local server needs no change.
-- Safe to run again, and also upgrades the first draft of this migration, which made sprite an on/off boolean.
alter table public.rec_obs_overlays add column if not exists sprite text;
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'rec_obs_overlays' and column_name = 'sprite') = 'boolean' then
    alter table public.rec_obs_overlays alter column sprite drop default;
    alter table public.rec_obs_overlays alter column sprite drop not null;
    alter table public.rec_obs_overlays alter column sprite type text using case when sprite then 'pipa-girl' end;
  end if;
end $$;
alter table public.rec_obs_overlays drop constraint if exists rec_obs_overlays_sprite_check;
alter table public.rec_obs_overlays
  add constraint rec_obs_overlays_sprite_check check (sprite is null or sprite ~ '^[a-z0-9-]{1,40}$');
